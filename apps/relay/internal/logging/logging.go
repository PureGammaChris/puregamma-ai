package logging

import (
	"encoding/json"
	"puregamma/relay/internal/store"
)

// Allowlist logger: only fixed fields, never prompt/response/auth.
func Log(s *store.Store, fields map[string]any) {
	allow := map[string]bool{"request_id": true, "user_id_hash": true, "model": true, "channel_id": true, "status_code": true, "ttft_ms": true, "prompt_tokens": true, "cached_tokens": true, "completion_tokens": true, "cost_nano_usd": true, "finish_reason": true, "error_type": true}
	out := map[string]any{}
	for k, v := range fields { if allow[k] { out[k] = v } }
	b, _ := json.Marshal(out)
	s.Mu.Lock(); s.Logs = append(s.Logs, string(b)); s.Mu.Unlock()
}
