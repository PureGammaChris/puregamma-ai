# PureGamma Relay (Go MVP)

轻资产 LLM API 中转/聚合：双协议网关、Scoped Key、Redis Lua 两阶段计费（本地内存降级）、
前缀黏着路由、首包前重试/首包后禁重试、Batch TTL、公开 Benchmarks/Status/Leaderboard/Compliance。

```mermaid
flowchart LR
  Client[Claude Code/Cursor/OpenCode] --> Relay[cmd/relay]
  Relay --> Mock[mock_upstream x4]
  Relay --> PG[(PostgreSQL ledger)]
  Relay --> Redis[(Redis Lua reserve)]
```

## 启动
```bash
go run ./cmd/mock_upstream &          # PROFILE=fast-cache ADDR=:9001
go run ./cmd/relay                    # :8080
# 或 docker compose -f infra/docker-compose.yml up --build
```

## 快速验证
```bash
curl -XPOST localhost:8080/api/register -d '{"email":"u@test.io","password":"pw"}'
curl -XPOST localhost:8080/api/admin/topup -d '{"email":"u@test.io","amountnano":100000000}'
curl -XPOST localhost:8080/api/keys -d '{"email":"u@test.io","scopes":["inference:write","models:read","batch:write"]}'
curl -XPOST localhost:8080/api/admin/channels -d '{"name":"fast","protocol":"openai_chat","baseurl":"http://localhost:9001","priority":1,"weight":10,"supportscache":true,"keys":["mock"]}'
curl localhost:8080/v1/chat/completions -H "Authorization: Bearer <key>" -d '{"model":"deepseek-v4.1-flash-1214-uncensored","messages":[{"role":"user","content":"hi"}],"stream":true,"max_tokens":100}'
curl "localhost:8080/api/public/benchmarks?format=md"
```

Claude Code/Cursor：Base URL 指向 relay，Anthropic 客户端走 `/v1/messages`（x-api-key），
OpenAI 客户端走 `/v1/chat/completions`（Bearer）。

## 测试
`go test ./...` — 10 项验收集成测试（防透支/零留存/门禁/黏着/重试/卡死/取消/Batch TTL/幂等/Benchmarks）。

## 生产替换清单
- 上游合法授权 Key（渠道 Key AES-GCM 主密钥经环境变量注入，当前内存明文 Mock）
- PostgreSQL（pgx）/Redis（go-redis + internal/billing/reserve.lua）替换内存 Store
- Argon2id 密码哈希、邮箱 OTP/通知、真实 Crypto 支付通道
- TLS/WAF、容器镜像仓、ClickHouse/Prometheus/Grafana 启用
