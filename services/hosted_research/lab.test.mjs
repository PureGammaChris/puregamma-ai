import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { createContext, runInContext } from 'node:vm';

const script = readFileSync(new URL('./lab.js', import.meta.url), 'utf8');

function element() {
  return {
    children: [],
    dataset: {},
    setAttribute() {},
    append(...children) { this.children.push(...children); },
    replaceChildren() { this.children = []; },
  };
}

function json(payload) {
  return { ok: true, json: async () => payload };
}

function openLab({ hosted = false } = {}) {
  const elements = new Map();
  const requests = [];
  const timers = new Map();
  let nextTimer = 0;
  function getElementById(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }
  const context = createContext({
    document: { createElement: element, getElementById },
    fetch(path, options = {}) {
      if (path === '/research-lab/status') {
        return Promise.resolve(json({ hosted }));
      }
      return new Promise(resolve => requests.push({ path, method: options.method || 'GET', resolve }));
    },
    setTimeout(callback) {
      const id = ++nextTimer;
      timers.set(id, callback);
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
  });
  runInContext(script, context);
  return {
    getElementById,
    requests,
    timers,
    select(source) {
      return getElementById('choices').children.find(button => button.dataset.key === source).onclick();
    },
    snapshotDigest() { return runInContext('snapshot.digest', context); },
  };
}

function evidence(release, digest) {
  return json({
    repo: 'fixture/releases',
    url: 'https://example.invalid/releases',
    observed: 1797033600,
    digest,
    items: [{ n: 1, release, excerpt: 'Public update' }],
  });
}

const latestDigest = 'a'.repeat(64);

for (const [outcome, response] of [
  ['success', evidence('old release', 'b'.repeat(64))],
  ['failure', { ok: false, status: 503 }],
]) {
  test(`returning to Spot ignores an earlier Spot ${outcome}`, async () => {
    const lab = openLab();
    const switched = lab.select('ccxt');
    const reopened = lab.select('spot');
    assert.deepEqual(lab.requests.map(request => request.path), [
      '/research-lab/evidence/spot',
      '/research-lab/evidence/ccxt',
      '/research-lab/evidence/spot',
    ]);

    const [firstSpot, ccxt, latestSpot] = lab.requests;
    ccxt.resolve(evidence('CCXT release', 'c'.repeat(64)));
    latestSpot.resolve(evidence('new release', latestDigest));
    await Promise.all([switched, reopened]);
    const latestMetadata = lab.getElementById('meta').textContent;
    assert.match(latestMetadata, /aaaaaaaaaa/);

    firstSpot.resolve(response);
    await setImmediate();
    const rendered = lab.getElementById('feed').children;
    assert.deepEqual(rendered.map(row => row.children[0].textContent), ['[1]　new release']);
    assert.equal(lab.getElementById('meta').textContent, latestMetadata);
    assert.equal(lab.snapshotDigest(), latestDigest);
  });
}

const queuedJob = {
  id: 'fixture-job', status: 'queued', created: 1797033600, frozen: { repo: 'fixture/releases' },
  report: null, remote: 0, closed: 0,
};

test('a failed history read can be retried without submitting a job', async () => {
  const lab = openLab({ hosted: true });
  await setImmediate();
  const [spot, history] = lab.requests;
  spot.resolve(evidence('Public release', latestDigest));
  history.resolve({ ok: false, status: 503 });
  await setImmediate();

  const retry = lab.getElementById('retry-history');
  const send = lab.getElementById('send');
  assert.equal(retry.hidden, false);
  assert.equal(send.disabled, true);
  assert.equal(lab.timers.size, 0);
  const recovering = retry.onclick();
  assert.equal(retry.disabled, true);
  const request = lab.requests.at(-1);
  assert.equal(request.path, '/research-lab/jobs');
  assert.equal(request.method, 'GET');
  request.resolve(json([queuedJob]));
  await recovering;

  assert.equal(retry.hidden, true);
  assert.equal(lab.getElementById('history-error').textContent, '');
  assert.equal(send.disabled, false);
  assert.equal(lab.getElementById('jobs').children[0].children[1].textContent, '排队中');
  assert.equal(lab.timers.size, 1);
  assert.equal(lab.requests.length, 3);
});

for (const [outcome, response] of [
  ['success', json([queuedJob])],
  ['failure', { ok: false, status: 503 }],
]) {
  test(`canceling a job preserves its terminal state after an earlier poll ${outcome}`, async () => {
    const lab = openLab({ hosted: true });
    await setImmediate();
    const [spot, initialHistory] = lab.requests;
    spot.resolve(evidence('Public release', latestDigest));
    initialHistory.resolve(json([queuedJob]));
    await setImmediate();

    assert.equal(lab.timers.size, 1);
    const [[timer, refreshHistory]] = lab.timers;
    lab.timers.delete(timer);
    const pendingPoll = refreshHistory();
    const pollRequest = lab.requests.at(-1);
    assert.equal(pollRequest.path, '/research-lab/jobs');

    const rows = lab.getElementById('jobs');
    const cancel = rows.children[0].children.find(button => button.textContent === '取消任务');
    const pendingCancel = cancel.onclick();
    const cancelRequest = lab.requests.at(-1);
    assert.equal(cancelRequest.path, '/research-lab/jobs/fixture-job/cancel');
    cancelRequest.resolve(json({ status: 'canceled' }));
    await setImmediate();

    const refreshedHistory = lab.requests.at(-1);
    assert.notEqual(refreshedHistory, pollRequest);
    assert.equal(refreshedHistory.path, '/research-lab/jobs');
    refreshedHistory.resolve(json([{ ...queuedJob, status: 'canceled' }]));
    await pendingCancel;
    assert.equal(rows.children[0].children[1].textContent, '已取消');

    pollRequest.resolve(response);
    await pendingPoll;
    assert.deepEqual(rows.children.map(row => row.children.slice(1).map(child => child.textContent)), [['已取消']]);
    assert.equal(lab.getElementById('history').hidden, false);
    assert.equal(lab.getElementById('send').disabled, false);
    assert.equal(lab.timers.size, 0);
  });
}
