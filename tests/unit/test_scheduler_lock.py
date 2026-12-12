"""The scheduler's single-instance lock: renewal, and recovering from its own death.

Why this exists: after a promote the scheduler restart-looped for fifteen minutes
and then for longer, printing only "another scheduler instance holds
pg:lock:scheduler". The lock names a container that no longer exists, and nothing
in the code could tell that apart from a genuinely live sibling — so a crashed
scheduler could not start again until the holder TTL ran out, twice over.

These tests drive `main()` against an in-memory Redis stand-in so the takeover
decision is exercised rather than described.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from threading import Event

import pytest
from apscheduler.executors.pool import ThreadPoolExecutor
from apscheduler.schedulers.background import BackgroundScheduler

from packages.workers import redis_lock, scheduler as scheduler_module


class FakeRedis:
    """Enough of the Redis API for the lock: SET NX EX, GET, DEL, EVAL(PEXPIRE)."""

    def __init__(self) -> None:
        self.store: dict[str, str] = {}
        self.ttl_ms: dict[str, int] = {}
        self.evals: list[tuple] = []

    def set(self, key, value, nx=False, ex=None):
        if nx and key in self.store:
            return None
        self.store[key] = value
        if ex is not None:
            self.ttl_ms[key] = int(ex) * 1000
        return True

    def get(self, key):
        return self.store.get(key)

    def delete(self, key):
        self.ttl_ms.pop(key, None)
        return 1 if self.store.pop(key, None) is not None else 0

    def eval(self, script, numkeys, key, *args):
        # Only RENEW_SCRIPT and RELEASE_SCRIPT are used, and both begin with GET.
        current = self.store.get(key)
        self.evals.append((script.strip().splitlines()[1].strip(), key, args))
        if current is None:
            return 0
        if current != args[0]:
            return 1
        if "PEXPIRE" in script:
            self.ttl_ms[key] = int(args[1])
            return 2
        self.delete(key)
        return 2

    def ttl(self, key):
        return -2 if key not in self.store else self.ttl_ms.get(key, 0) // 1000


@pytest.fixture()
def fake_redis(monkeypatch):
    client = FakeRedis()
    # redis_lock imports get_redis lazily inside each call, so patching the
    # module attribute is enough.
    import apps.api.redis_client as redis_client

    monkeypatch.setattr(redis_client, "get_redis", lambda: client)
    return client


def test_renewal_extends_the_ttl_the_ttl_key_is_actually_set(fake_redis):
    """The renewal job is the only thing keeping the lock alive; prove it moves."""
    key = redis_lock.lock_key("scheduler")
    assert redis_lock.acquire_redis_lock("scheduler", ttl_seconds=900, token="me:1") == (True, "me:1")
    assert fake_redis.ttl_ms[key] == 900_000

    # Simulate most of the TTL having elapsed, then renew.
    fake_redis.ttl_ms[key] = 60_000
    assert redis_lock.renew_redis_lock("scheduler", "me:1", ttl_seconds=900) is True
    assert fake_redis.ttl_ms[key] == 900_000, "renewal must extend the stored TTL"

    # A different owner must not be able to extend or steal it.
    assert redis_lock.renew_redis_lock("scheduler", "someone-else:1", ttl_seconds=900) is False
    assert redis_lock.release_redis_lock("scheduler", "someone-else:1") is False
    assert fake_redis.get(key) == "me:1"
    assert redis_lock.release_redis_lock("scheduler", "me:1") is True
    assert fake_redis.get(key) is None


def test_a_dead_holder_can_be_replaced_by_the_container_that_reuses_its_name(fake_redis, monkeypatch):
    """The recovery path this release adds.

    A crashed scheduler leaves the lock naming "<container-id>:1". When the same
    container restarts, its hostname is unchanged, so the stale holder is provably
    itself and it may take the lock back instead of waiting out the TTL.
    """
    monkeypatch.setattr(redis_lock, "instance_identity", lambda: "schedulerhost:1")
    key = redis_lock.lock_key("scheduler")
    fake_redis.set(key, "schedulerhost:1", nx=True, ex=900)  # left behind by the dead run

    started: list[bool] = []
    warnings: list[str] = []
    monkeypatch.setattr(scheduler_module, "build_scheduler", lambda _publish_job: _StubScheduler(started))
    monkeypatch.setattr(
        scheduler_module.logger,
        "warning",
        lambda message, *args, **kwargs: warnings.append(message % args if args else message),
    )

    scheduler_module.main()
    assert started == [True], "the scheduler should have started on its own lock"
    assert any("reclaimed" in message for message in warnings), warnings
    assert fake_redis.get(key) is None, "the lock must be released when the scheduler exits"


@pytest.mark.parametrize("holder", ["differenthost:7", "schedulerhost:7"])
def test_a_live_sibling_still_wins(fake_redis, monkeypatch, holder):
    """The invariant the lock exists for: no second scheduler while one runs."""
    monkeypatch.setattr(redis_lock, "instance_identity", lambda: "schedulerhost:1")
    key = redis_lock.lock_key("scheduler")
    fake_redis.set(key, holder, nx=True, ex=900)

    monkeypatch.setattr(scheduler_module, "build_scheduler", lambda _publish_job: pytest.fail("must not build a second scheduler"))
    with pytest.raises(SystemExit) as exit_info:
        scheduler_module.main()
    assert "refusing to start a duplicate" in str(exit_info.value)
    assert fake_redis.get(key) == holder, "another instance's lock must be left alone"


def test_failed_renewal_job_registration_releases_the_lock(fake_redis, monkeypatch):
    scheduler = _StubScheduler([])

    def reject_job(*args, **kwargs):
        raise RuntimeError("cannot register renewal")

    monkeypatch.setattr(scheduler, "add_job", reject_job)
    monkeypatch.setattr(scheduler_module, "build_scheduler", lambda _publish_job: scheduler)

    with pytest.raises(RuntimeError, match="cannot register renewal"):
        scheduler_module.main()
    assert fake_redis.get(redis_lock.lock_key("scheduler")) is None


@pytest.mark.parametrize("successor", [None, "successor:42"])
def test_scheduler_stops_when_redis_confirms_lease_loss(fake_redis, monkeypatch, successor):
    key = redis_lock.lock_key("scheduler")

    def lose_lease():
        fake_redis.delete(key)
        if successor is not None:
            fake_redis.set(key, successor, nx=True, ex=900)

    scheduler = _StubScheduler([], before_renewal=lose_lease)
    monkeypatch.setattr(scheduler_module, "build_scheduler", lambda _publish_job: scheduler)

    with pytest.raises(SystemExit, match="scheduler lease lost"):
        scheduler_module.main()

    assert scheduler.shutdown_waits == [False]
    assert fake_redis.get(key) == successor, "the old process must not delete the successor's lease"


def test_queued_job_does_not_publish_after_confirmed_lease_loss(fake_redis, monkeypatch):
    published = []
    monkeypatch.setattr(scheduler_module.celery_app, "send_task", lambda name, args: published.append((name, args)))

    def run_jobs(scheduler):
        dispatch = scheduler.get_job("send_daily_reports")
        renew = scheduler.get_job("scheduler_lock_renew")
        dispatch.func(*dispatch.args)
        fake_redis.delete(redis_lock.lock_key("scheduler"))
        renew.func(*renew.args)
        # An executor can still start a job it accepted before shutdown.
        dispatch.func(*dispatch.args)

    monkeypatch.setattr(scheduler_module.BlockingScheduler, "start", run_jobs)
    monkeypatch.setattr(scheduler_module.BlockingScheduler, "shutdown", lambda self, wait: None)

    with pytest.raises(SystemExit, match="scheduler lease lost"):
        scheduler_module.main()

    assert published == [("puregamma.dispatch_due_daily_briefs", [])]


def test_scheduler_does_not_stop_on_a_transient_redis_error(fake_redis, monkeypatch):
    original_eval = fake_redis.eval

    def fail_renewal(script, *args):
        if script == redis_lock.RENEW_SCRIPT:
            raise ConnectionError("temporarily unavailable")
        return original_eval(script, *args)

    monkeypatch.setattr(fake_redis, "eval", fail_renewal)
    scheduler = _StubScheduler([], before_renewal=lambda: None)
    monkeypatch.setattr(scheduler_module, "build_scheduler", lambda _publish_job: scheduler)

    scheduler_module.main()

    assert scheduler.shutdown_waits == []
    assert fake_redis.get(redis_lock.lock_key("scheduler")) is None


def test_scheduler_renewal_job_extends_the_existing_lease(fake_redis, monkeypatch):
    key = redis_lock.lock_key("scheduler")

    def use_lease_time():
        fake_redis.ttl_ms[key] = 60_000

    scheduler = _StubScheduler([], before_renewal=use_lease_time)
    monkeypatch.setattr(scheduler_module, "build_scheduler", lambda _publish_job: scheduler)
    monkeypatch.setattr(redis_lock, "release_redis_lock", lambda *args: False)

    scheduler_module.main()

    assert scheduler.shutdown_waits == []
    assert fake_redis.ttl_ms[key] == redis_lock.LOCK_HOLDER_TTL_SECONDS * 1000


@pytest.mark.parametrize("late_by_seconds", [0, 2])
def test_scheduler_renews_lease_while_publish_pool_is_busy(fake_redis, monkeypatch, late_by_seconds):
    key = redis_lock.lock_key("scheduler")
    publish_started = Event()
    publish_released = Event()
    lease_renewed = Event()
    scheduler = BackgroundScheduler(timezone="UTC", executors={"default": ThreadPoolExecutor(max_workers=1)})

    def block_publish(_task_name, args):
        publish_started.set()
        publish_released.wait(timeout=10)

    original_eval = fake_redis.eval

    def observe_renewal(script, *args):
        result = original_eval(script, *args)
        if script == redis_lock.RENEW_SCRIPT and result == 2:
            lease_renewed.set()
        return result

    def build(publish_job):
        scheduler.add_job(publish_job, "date", args=["example.task"], misfire_grace_time=None)
        return scheduler

    start = scheduler.start

    def exercise_renewal():
        start()
        try:
            assert publish_started.wait(timeout=5), "expected the only publisher to be occupied"
            fake_redis.ttl_ms[key] = 60_000
            due_at = datetime.now(timezone.utc) - timedelta(seconds=late_by_seconds)
            scheduler.modify_job("scheduler_lock_renew", next_run_time=due_at)
            assert lease_renewed.wait(timeout=2), "lease renewal waited for the blocked publisher"
            assert fake_redis.ttl_ms[key] == redis_lock.LOCK_HOLDER_TTL_SECONDS * 1000
        finally:
            publish_released.set()
            scheduler.shutdown()

    monkeypatch.setattr(scheduler_module.celery_app, "send_task", block_publish)
    monkeypatch.setattr(fake_redis, "eval", observe_renewal)
    monkeypatch.setattr(scheduler_module, "build_scheduler", build)
    monkeypatch.setattr(scheduler, "start", exercise_renewal)

    scheduler_module.main()

    assert fake_redis.get(key) is None


class _StubScheduler:
    """Stands in for BlockingScheduler: records that start() was reached."""

    def __init__(self, started: list[bool], *, before_renewal=None) -> None:
        self.started = started
        self.before_renewal = before_renewal
        self.renew = None
        self.shutdown_waits: list[bool] = []

    def add_executor(self, *_args, **_kwargs) -> None:
        return None

    def add_job(self, callback, trigger, *, args=(), kwargs=None, **options) -> None:
        assert options["id"] == "scheduler_lock_renew"
        self.renew = lambda: callback(*args, **(kwargs or {}))

    def start(self) -> None:
        self.started.append(True)
        if self.before_renewal is not None:
            self.before_renewal()
            self.renew()

    def shutdown(self, *, wait: bool) -> None:
        self.shutdown_waits.append(wait)
