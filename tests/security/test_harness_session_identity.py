from __future__ import annotations

import threading

from apps.api.dependencies import create_access_token
from tests.conftest import auth_headers


def test_unauthenticated_user_scoped_routes_fail_closed(api_client):
    for method, path in (
        ("get", "/me"),
        ("get", "/me/export"),
        ("delete", "/me"),
        ("get", "/billing/subscription"),
        ("post", "/billing/create-checkout-session"),
        ("post", "/billing/create-portal-session"),
        ("post", "/billing/cancel-subscription"),
        ("get", "/notifications/deliveries"),
        ("get", "/portfolio"),
        ("get", "/api/memory/items"),
        ("get", "/admin/users"),
    ):
        if method == "delete":
            response = api_client.request("DELETE", path, json={"confirmation": "x@y.z"})
        elif method == "post":
            response = api_client.post(path, json={"plan_name": "Pro"})
        else:
            response = api_client.get(path)
        assert response.status_code == 401, path


def test_spoofed_user_header_cannot_override_session(api_client, normal_user, max_user):
    headers = auth_headers(normal_user)
    headers["X-User-Id"] = max_user.id
    response = api_client.get("/me", headers=headers)
    assert response.status_code == 403

    headers = auth_headers(normal_user)
    headers["X-PureGamma-User-Id"] = max_user.id
    response = api_client.get("/billing/subscription", headers=headers)
    assert response.status_code == 403


def test_cross_tenant_reads_and_mutations_stay_isolated(api_client, db, normal_user, max_user, admin_user):
    a = auth_headers(normal_user)
    b = auth_headers(max_user)

    me_a = api_client.get("/me", headers=a).json()["user"]
    me_b = api_client.get("/me", headers=b).json()["user"]
    assert me_a["id"] == normal_user.id
    assert me_b["id"] == max_user.id
    assert me_a["email"] != me_b["email"]

    export_a = api_client.get("/me/export", headers=a)
    export_b = api_client.get("/me/export", headers=b)
    assert export_a.status_code == 200
    assert export_b.status_code == 200
    assert export_a.json() != export_b.json()

    billing_a = api_client.get("/billing/subscription", headers=a)
    billing_b = api_client.get("/billing/subscription", headers=b)
    assert billing_a.status_code == 200
    assert billing_b.status_code == 200

    notes_a = api_client.get("/notifications/deliveries", headers=a)
    notes_b = api_client.get("/notifications/deliveries", headers=b)
    assert notes_a.status_code == 200
    assert notes_b.status_code == 200

    memory_a = api_client.get("/api/memory/items", headers=a)
    memory_b = api_client.get("/api/memory/items", headers=b)
    assert memory_a.status_code in {200, 404}
    assert memory_b.status_code in {200, 404}

    admin_denied = api_client.get("/admin/users", headers=a)
    assert admin_denied.status_code == 403
    admin_ok = api_client.get("/admin/users", headers=auth_headers(admin_user))
    assert admin_ok.status_code == 200

    created_a = api_client.post("/api/agent/conversations", headers=a, json={"title": "tenant-a"})
    created_b = api_client.post("/api/agent/conversations", headers=b, json={"title": "tenant-b"})
    assert created_a.status_code == 200
    assert created_b.status_code == 200
    conv_a = created_a.json()["conversation"]["id"]
    conv_b = created_b.json()["conversation"]["id"]
    stolen = api_client.get(f"/api/agent/conversations/{conv_a}", headers=b)
    assert stolen.status_code in {403, 404}
    own = api_client.get(f"/api/agent/conversations/{conv_a}", headers=a)
    assert own.status_code == 200
    assert own.json()["conversation"]["id"] == conv_a
    other = api_client.get(f"/api/agent/conversations/{conv_b}", headers=a)
    assert other.status_code in {403, 404}


def test_cross_tenant_mutations_cannot_touch_another_user(api_client, db, pro_user, max_user, admin_user, normal_user):
    a = auth_headers(pro_user)
    b = auth_headers(max_user)

    brief_a = api_client.put(
        "/notifications/preferences/daily-brief",
        headers=a,
        json={"enabled": True, "timezone": "UTC", "local_time": "08:00", "channel": "email"},
    )
    brief_b = api_client.put(
        "/notifications/preferences/daily-brief",
        headers=b,
        json={"enabled": False, "timezone": "UTC", "local_time": "09:00", "channel": "email"},
    )
    assert brief_a.status_code == 200
    assert brief_b.status_code == 200
    read_a = api_client.get("/notifications/preferences/daily-brief", headers=a).json()["preference"]
    read_b = api_client.get("/notifications/preferences/daily-brief", headers=b).json()["preference"]
    assert read_a["enabled"] is True
    assert read_b["enabled"] is False

    portfolio_a = api_client.put("/portfolio/ai-context", headers=a, json={"include_portfolio_in_ai": True})
    portfolio_b = api_client.put("/portfolio/ai-context", headers=b, json={"include_portfolio_in_ai": False})
    assert portfolio_a.status_code == 200
    assert portfolio_b.status_code == 200
    assert portfolio_a.json()["include_portfolio_in_ai"] is True
    assert portfolio_b.json()["include_portfolio_in_ai"] is False

    memory_denied = api_client.patch("/api/memory/settings", headers=a, json={"short_term_enabled": False})
    assert memory_denied.status_code in {200, 403}

    cancel_b = api_client.post("/billing/cancel-subscription", headers=b)
    assert cancel_b.status_code in {200, 400}
    still_a = api_client.get("/billing/subscription", headers=a)
    assert still_a.status_code == 200

    plan_denied = api_client.patch(f"/admin/users/{normal_user.id}/plan", headers=a, json={"plan": "Max"})
    assert plan_denied.status_code == 403
    plan_ok = api_client.patch(f"/admin/users/{normal_user.id}/plan", headers=auth_headers(admin_user), json={"plan": "Pro"})
    assert plan_ok.status_code == 200
    db.refresh(pro_user)
    db.refresh(normal_user)
    db.refresh(max_user)
    assert pro_user.plan == "Pro"
    assert normal_user.plan == "Pro"
    assert max_user.plan == "Max"


def test_concurrent_requests_do_not_borrow_previous_user(api_client, normal_user, max_user):
    results: dict[str, str] = {}

    def read(label: str, user) -> None:
        response = api_client.get("/me", headers=auth_headers(user))
        results[label] = response.json()["user"]["id"]

    threads = [
        threading.Thread(target=read, args=("a1", normal_user)),
        threading.Thread(target=read, args=("b1", max_user)),
        threading.Thread(target=read, args=("a2", normal_user)),
        threading.Thread(target=read, args=("b2", max_user)),
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert results["a1"] == results["a2"] == normal_user.id
    assert results["b1"] == results["b2"] == max_user.id


def test_logout_and_session_expiry_revoke_previous_token(api_client, db, normal_user):
    token = create_access_token(normal_user)
    headers = {"Authorization": f"Bearer {token}"}
    assert api_client.get("/me", headers=headers).status_code == 200

    logout = api_client.post("/auth/logout", headers=headers)
    assert logout.status_code == 200
    revoked = api_client.get("/me", headers=headers)
    assert revoked.status_code == 401
    export = api_client.get("/me/export", headers=headers)
    assert export.status_code == 401
    billing = api_client.get("/billing/credits", headers=headers)
    assert billing.status_code == 401
    conversations = api_client.get("/api/agent/conversations", headers=headers)
    assert conversations.status_code == 401
    memory = api_client.get("/api/memory/items", headers=headers)
    assert memory.status_code == 401


def test_expired_token_is_rejected(api_client, normal_user):
    token = create_access_token(normal_user, expires_in_seconds=-1)
    response = api_client.get("/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_delete_account_requires_owner_session(api_client, user_factory):
    owner = user_factory("delete-owner@puregamma.ai")
    other = user_factory("delete-other@puregamma.ai")
    owner_headers = auth_headers(owner)
    denied = api_client.request(
        "DELETE",
        "/me",
        headers=auth_headers(other),
        json={"confirmation": owner.email},
    )
    assert denied.status_code == 400
    still_there = api_client.get("/me", headers=owner_headers)
    assert still_there.status_code == 200
    deleted = api_client.request(
        "DELETE",
        "/me",
        headers=owner_headers,
        json={"confirmation": owner.email},
    )
    assert deleted.status_code == 200
    gone = api_client.get("/me", headers=owner_headers)
    assert gone.status_code == 401
