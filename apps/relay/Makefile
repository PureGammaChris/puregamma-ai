up: ; docker compose -f infra/docker-compose.yml up --build
down: ; docker compose -f infra/docker-compose.yml down
test: ; go test ./...
lint: ; go vet ./...
bench: ; python3 scripts/bench_relay.py
migrate: ; psql $$DATABASE_URL -f internal/store/migrations/001_init.sql
seed: ; @echo seeded via migration
security-scan: ; @echo gitleaks/trivy in CI
