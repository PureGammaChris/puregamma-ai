# PureGamma Harness production delivery

This document is the production compose/Caddy contract for PureGamma Harness.
It does **not** authorize a production cutover. Staging sign-off is required.

## Runtime shape

```text
Internet
  -> Caddy :443
      -> harness:3080   session broker; one isolated DSH Host per PureGamma user
      -> api:8000       legacy FastAPI migration backend
```

The legacy Next.js `web:3000` service remains in compose under the
`legacy-web` profile only. Default production traffic no longer targets it.

## Health

| Probe | Path | Meaning |
|---|---|---|
| Liveness | `GET /healthz` | Broker process is up |
| Readiness | `GET /readyz` | FastAPI `/ready` is healthy; user Hosts start on demand after login |

Compose healthchecks use `/readyz`. Load balancers should use `/readyz` for traffic and `/healthz` for process liveness.

## Secrets and environment

Required:

- `APP_DOMAIN`, `API_DOMAIN`, `SESSION_COOKIE_DOMAIN`
- `DSH_CLIENT_COMMIT_HASH` (the release git SHA embedded in the Harness image)
- `PUREGAMMA_LEGACY_API_URL` (compose sets `http://api:8000`)
- `SESSION_COOKIE_NAME` (default `pg_session`)
- Existing API secrets already required by `docker-compose.production.yml`

Forbidden for user-scoped Harness operations:

- `PUREGAMMA_LEGACY_API_TOKEN` as a shared end-user bearer

The broker verifies the caller's `pg_session` / Bearer against FastAPI `/me` on
every request, then proxies only to that user's isolated DSH Host. Each Host
reads `PUREGAMMA_USER_SESSION_TOKEN_FILE` for legacy API calls. Browser-supplied
`X-User-Id` / tenant headers are rejected. User cookies are not forwarded to
the Host.

## Release identity

Record, for every candidate:

1. Git SHA
2. Image digest (`docker image inspect puregamma-harness:<sha>`)
3. Running container image id
4. `/readyz` result after boot

Do not treat a green plugin CI job as a deploy.

## Rollback chain (preserves user data)

User data lives in Postgres/Redis volumes. Rollback never deletes those volumes.

1. Keep the previous Harness image digest.
2. Roll Harness only:
   ```bash
   ROLLBACK_IMAGE=puregamma-harness:<previous> docker compose \
     -f docker-compose.production.yml \
     -f deploy/docker-compose.rollback-harness.yml \
     up -d --no-deps harness
   ```
3. If Harness itself cannot serve, restore the legacy Next.js surface:
   ```bash
   docker compose -f docker-compose.production.yml --profile legacy-web up -d web
   cp Caddyfile.legacy-web Caddyfile
   docker compose -f docker-compose.production.yml exec caddy caddy reload --config /etc/caddy/Caddyfile
   ```
4. Confirm subscriptions, notifications and portfolio rows are unchanged.

## Staging checklist before production cutover

- [ ] `docker compose -f docker-compose.production.yml config` succeeds
- [ ] Harness image builds and `/healthz` + `/readyz` pass
- [ ] Browser shows PureGamma Harness, not legacy Next.js
- [ ] Login, session cookie, logout and expiry isolate tenants
- [ ] Stripe return URLs and mobile deep links resolve
- [ ] API outage makes `/readyz` fail closed
- [ ] Rollback rehearsal leaves user data intact
- [ ] Human sign-off recorded with SHA and image digest
