package app

import (
	"bufio"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strings"
	"time"

	"puregamma/relay/internal/billing"
	"puregamma/relay/internal/logging"
	"puregamma/relay/internal/store"
	"puregamma/relay/internal/telemetry"
)

type App struct {
	S      *store.Store
	Client *http.Client
	Secret string // webhook HMAC
}

func New() *App {
	tr := &http.Transport{MaxIdleConnsPerHost: 100}
	return &App{S: store.New(), Client: &http.Client{Transport: tr}, Secret: "dev-webhook-secret"}
}
func hash(s string) string { h := sha256.Sum256([]byte(s)); return hex.EncodeToString(h[:]) }
func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json"); w.WriteHeader(code); json.NewEncoder(w).Encode(v)
}
func (a *App) audit(t, subj string) {
	a.S.Mu.Lock(); a.S.Audits = append(a.S.Audits, store.Audit{Type: t, SubjectHash: hash(subj), TS: time.Now()}); a.S.Mu.Unlock()
}

func (a *App) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/register", a.register)
	mux.HandleFunc("POST /api/keys", a.createKey)
	mux.HandleFunc("POST /api/keys/revoke", a.revokeKey)
	mux.HandleFunc("POST /api/access-requests", a.accessReq)
	mux.HandleFunc("POST /api/admin/access-requests/approve", a.approveAccess)
	mux.HandleFunc("POST /api/admin/channels", a.addChannel)
	mux.HandleFunc("POST /api/admin/topup", a.adminTopup)
	mux.HandleFunc("POST /api/admin/redemption-codes", a.createRedeem)
	mux.HandleFunc("POST /api/redeem", a.redeem)
	mux.HandleFunc("POST /webhooks/payments/{provider}", a.paymentWebhook)
	mux.HandleFunc("GET /v1/models", a.models)
	mux.HandleFunc("POST /v1/chat/completions", func(w http.ResponseWriter, r *http.Request) { a.proxy(w, r, "openai") })
	mux.HandleFunc("POST /v1/messages", func(w http.ResponseWriter, r *http.Request) { a.proxy(w, r, "anthropic") })
	mux.HandleFunc("POST /v1/batches", a.createBatch)
	mux.HandleFunc("GET /v1/batches/{id}", a.getBatch)
	mux.HandleFunc("GET /api/public/benchmarks", a.benchmarks)
	mux.HandleFunc("GET /api/public/leaderboard", a.leaderboard)
	mux.HandleFunc("GET /api/public/status", a.status)
	mux.HandleFunc("GET /api/public/compliance", a.compliance)
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, 200, map[string]any{"status": "ok"}) })
	return mux
}

func decode(r *http.Request, v any) { json.NewDecoder(r.Body).Decode(v) }
func (a *App) register(w http.ResponseWriter, r *http.Request) {
	var in struct{ Email, Password, Referral string }
	decode(r, &in)
	a.S.Mu.Lock(); defer a.S.Mu.Unlock()
	if a.S.ByEmail[in.Email] != nil { writeJSON(w, 409, map[string]any{"error": "exists"}); return }
	u := &store.User{ID: store.ID(), Email: in.Email, PasswordHash: hash("argon2id-placeholder:" + in.Password), Tier: "inference_only", Group: "default", ReferredBy: in.Referral}
	a.S.Users[u.ID] = u; a.S.ByEmail[in.Email] = u
	writeJSON(w, 201, map[string]any{"id": u.ID, "tier": u.Tier})
}
func (a *App) userByEmail(email string) *store.User { a.S.Mu.Lock(); defer a.S.Mu.Unlock(); return a.S.ByEmail[email] }
func (a *App) createKey(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email  string
		Scopes []string
		TTLSeconds int
	}
	decode(r, &in)
	u := a.userByEmail(in.Email)
	if u == nil { writeJSON(w, 404, map[string]any{"error": "no user"}); return }
	raw := "sk-pg-" + store.ID() + store.ID()
	k := &store.APIKey{ID: store.ID(), UserID: u.ID, Prefix: raw[:10], Hash: hash(raw), Scopes: in.Scopes}
	if len(k.Scopes) == 0 { k.Scopes = []string{"inference:write", "models:read"} }
	if in.TTLSeconds != 0 { k.ExpiresAt = time.Now().Add(time.Duration(in.TTLSeconds) * time.Second) }
	a.S.Mu.Lock(); a.S.Keys[k.Hash] = k; a.S.Mu.Unlock()
	writeJSON(w, 201, map[string]any{"id": k.ID, "key": raw, "prefix": k.Prefix})
}
func (a *App) revokeKey(w http.ResponseWriter, r *http.Request) {
	var in struct{ Key string }
	decode(r, &in)
	a.S.Mu.Lock(); if k := a.S.Keys[hash(in.Key)]; k != nil { k.Revoked = true }; a.S.Mu.Unlock()
	a.audit("key_revoked", in.Key)
	writeJSON(w, 200, map[string]any{"ok": true})
}
func (a *App) authKey(w http.ResponseWriter, r *http.Request, scope string) *store.APIKey {
	raw := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	if raw == "" { raw = r.Header.Get("x-api-key") }
	a.S.Mu.Lock(); k := a.S.Keys[hash(raw)]; a.S.Mu.Unlock()
	if k == nil || k.Revoked || (!k.ExpiresAt.IsZero() && time.Now().After(k.ExpiresAt)) {
		a.audit("expired_key_rejected", raw); writeJSON(w, 401, map[string]any{"error": "invalid key"}); return nil
	}
	for _, s := range k.Scopes { if s == scope { return k } }
	a.audit("key_scope_denied", raw); writeJSON(w, 403, map[string]any{"error": "missing scope " + scope}); return nil
}
func (a *App) accessReq(w http.ResponseWriter, r *http.Request) {
	var in struct{ Email, Kind, Model string; GPUHours int }
	decode(r, &in)
	if in.Kind == "spot_gpu_inquiry" && in.GPUHours < 500 { writeJSON(w, 400, map[string]any{"error": "requested_gpu_hours >= 500"}); return }
	u := a.userByEmail(in.Email); if u == nil { writeJSON(w, 404, map[string]any{"error": "no user"}); return }
	ar := &store.AccessReq{ID: store.ID(), UserID: u.ID, Kind: in.Kind, Model: in.Model, Status: "pending", GPUHours: in.GPUHours}
	a.S.Mu.Lock(); a.S.Access[ar.ID] = ar; a.S.Mu.Unlock()
	writeJSON(w, 201, map[string]any{"id": ar.ID, "status": "pending"})
}
func (a *App) approveAccess(w http.ResponseWriter, r *http.Request) {
	var in struct{ ID string }
	decode(r, &in)
	a.S.Mu.Lock(); ar := a.S.Access[in.ID]
	if ar != nil { ar.Status = "approved"; a.S.Unlocked[ar.UserID+"|"+ar.Model] = true }
	a.S.Mu.Unlock()
	writeJSON(w, 200, map[string]any{"ok": ar != nil})
}
func (a *App) addChannel(w http.ResponseWriter, r *http.Request) {
	var c store.Channel
	var in struct {
		store.Channel
		Keys []string
	}
	decode(r, &in); c = in.Channel
	if c.ID == "" { c.ID = store.ID() }
	if c.Status == "" { c.Status = "enabled" }
	if c.TimeoutIdleMs == 0 { c.TimeoutIdleMs = 30000 }
	if c.TimeoutTTFTMs == 0 { c.TimeoutTTFTMs = 30000 }
	a.S.Mu.Lock(); a.S.Channels = append(a.S.Channels, &c)
	for _, k := range in.Keys { a.S.ChanKeys[c.ID] = append(a.S.ChanKeys[c.ID], &store.ChannelKey{ID: store.ID(), ChannelID: c.ID, Secret: k}) }
	if len(in.Keys) == 0 { a.S.ChanKeys[c.ID] = append(a.S.ChanKeys[c.ID], &store.ChannelKey{ID: store.ID(), ChannelID: c.ID, Secret: "mock"}) }
	a.S.Mu.Unlock()
	writeJSON(w, 201, map[string]any{"id": c.ID})
}
func (a *App) adminTopup(w http.ResponseWriter, r *http.Request) {
	var in struct{ Email string; AmountNano int64 }
	decode(r, &in); u := a.userByEmail(in.Email)
	if u == nil { writeJSON(w, 404, map[string]any{"error": "no user"}); return }
	billing.Topup(a.S, u.ID, in.AmountNano, "admin:"+store.ID(), "admin_adjust")
	writeJSON(w, 200, map[string]any{"ok": true})
}
func (a *App) createRedeem(w http.ResponseWriter, r *http.Request) {
	var in struct{ Code string; AmountNano int64 }
	decode(r, &in)
	a.S.Mu.Lock(); a.S.Redeem[in.Code] = in.AmountNano; a.S.Mu.Unlock()
	writeJSON(w, 201, map[string]any{"ok": true})
}
func (a *App) redeem(w http.ResponseWriter, r *http.Request) {
	var in struct{ Email, Code string }
	decode(r, &in); u := a.userByEmail(in.Email)
	a.S.Mu.Lock()
	amt, ok := a.S.Redeem[in.Code]
	if !ok || a.S.RedeemUsed[in.Code] || u == nil { a.S.Mu.Unlock(); writeJSON(w, 400, map[string]any{"error": "invalid code"}); return }
	a.S.RedeemUsed[in.Code] = true; a.S.Mu.Unlock()
	billing.Topup(a.S, u.ID, amt, "redeem:"+in.Code, "redeem")
	writeJSON(w, 200, map[string]any{"ok": true})
}
func (a *App) paymentWebhook(w http.ResponseWriter, r *http.Request) {
	body, _ := io.ReadAll(r.Body)
	mac := hmac.New(sha256.New, []byte(a.Secret)); mac.Write(body)
	if r.Header.Get("X-Signature") != hex.EncodeToString(mac.Sum(nil)) { writeJSON(w, 401, map[string]any{"error": "bad signature"}); return }
	var in struct{ Email, ExternalTxID string; AmountNano int64 }
	json.Unmarshal(body, &in); u := a.userByEmail(in.Email)
	if u == nil { writeJSON(w, 404, map[string]any{"error": "no user"}); return }
	ok := billing.Topup(a.S, u.ID, in.AmountNano, "pay:"+in.ExternalTxID, "topup")
	writeJSON(w, 200, map[string]any{"ok": ok})
}
func (a *App) models(w http.ResponseWriter, r *http.Request) {
	if a.authKey(w, r, "models:read") == nil { return }
	var out []any
	for _, m := range a.S.Models {
		out = append(out, map[string]any{"id": m.ID, "availability": m.Availability, "context_window": m.ContextWindow, "real_cost_nano_per_1m": m.RealCostNano()})
	}
	writeJSON(w, 200, map[string]any{"data": out})
}

// pick channels: sticky first if healthy & load<2, then tier/weight, margin guard
func (a *App) candidates(keyID, model string, m *store.Model) []*store.Channel {
	a.S.Mu.Lock(); defer a.S.Mu.Unlock()
	var cs []*store.Channel
	for _, c := range a.S.Channels {
		if c.Status != "enabled" { continue }
		cs = append(cs, c)
	}
	sort.SliceStable(cs, func(i, j int) bool {
		if cs[i].Priority != cs[j].Priority { return cs[i].Priority < cs[j].Priority }
		return cs[i].Weight > cs[j].Weight
	})
	sticky := a.S.Sticky[hash(keyID+"|"+model)]
	if sticky != "" {
		for i, c := range cs {
			if c.ID == sticky && c.Load < 2 {
				cs = append([]*store.Channel{c}, append(cs[:i], cs[i+1:]...)...); break
			}
		}
	}
	return cs
}

func (a *App) proxy(w http.ResponseWriter, r *http.Request, proto string) {
	k := a.authKey(w, r, "inference:write"); if k == nil { return }
	body, _ := io.ReadAll(r.Body)
	var req map[string]any
	json.Unmarshal(body, &req)
	model, _ := req["model"].(string)
	m := a.S.Models[model]
	if m == nil { writeJSON(w, 404, map[string]any{"error": "unknown model"}); return }
	if mt, ok := req["max_tokens"].(float64); ok && int(mt) > m.MaxOutput {
		writeJSON(w, 400, map[string]any{"error": "max_tokens exceeds limit"}); return
	}
	if m.Availability == "on_request" {
		a.S.Mu.Lock(); unlocked := a.S.Unlocked[k.UserID+"|"+model]; a.S.Mu.Unlock()
		if !unlocked {
			writeJSON(w, 403, map[string]any{"error": "on_request model", "apply": "/api/access-requests"}); return
		}
	}
	stream, _ := req["stream"].(bool)
	maxOut := 4096
	if mt, ok := req["max_tokens"].(float64); ok { maxOut = int(mt) }
	est := billing.Cost(1000, 0, maxOut, m.InputNano, m.CachedNano, m.OutputNano)
	reqID := store.ID()
	if err := billing.Reserve(a.S, reqID, k.UserID, k.ID, est); err != nil {
		writeJSON(w, 402, map[string]any{"error": "insufficient balance"}); return
	}
	start := time.Now()
	var lastErr string
	attempts := 0
	for _, c := range a.candidates(k.ID, model, m) {
		if attempts >= 3 { break }
		// margin guard: skip negative margin unless fallback tier
		costEst := billing.Cost(1000, 0, maxOut, c.CostInput, c.CostCached, c.CostOutput)
		if c.CostInput > 0 && costEst > est && c.Priority < 3 { continue }
		attempts++
		ok, usage, ttft, genMs, firstSent := a.tryChannel(w, r, c, proto, body, stream, req)
		if ok {
			charge := billing.Cost(usage[0], usage[1], usage[2], m.InputNano, m.CachedNano, m.OutputNano)
			cost := billing.Cost(usage[0], usage[1], usage[2], c.CostInput, c.CostCached, c.CostOutput)
			go billing.Settle(a.S, reqID, charge)
			a.S.Mu.Lock()
			a.S.Sticky[hash(k.ID+"|"+model)] = c.ID
			a.S.Meta = append(a.S.Meta, store.RequestMeta{RequestID: reqID, UserID: k.UserID, KeyID: k.ID, Model: model, ChannelID: c.ID, Load: c.Load, Attempts: attempts, Status: 200, TTFTMs: ttft, GenMs: genMs, Prompt: usage[0], Cached: usage[1], Completion: usage[2], Sell: charge, Cost: cost, Margin: charge - cost, UsageSource: "upstream", TS: time.Now()})
			a.S.Mu.Unlock()
			logging.Log(a.S, map[string]any{"request_id": reqID, "model": model, "channel_id": c.ID, "status_code": 200, "ttft_ms": ttft, "prompt_tokens": usage[0], "cached_tokens": usage[1], "completion_tokens": usage[2], "cost_nano_usd": charge})
			_ = start
			return
		}
		lastErr = "upstream failed"
		if firstSent {
			// never retry after first byte; estimated settle
			charge := billing.Cost(100, 0, 10, m.InputNano, m.CachedNano, m.OutputNano)
			billing.Settle(a.S, reqID, charge)
			a.S.Mu.Lock(); a.S.Meta = append(a.S.Meta, store.RequestMeta{RequestID: reqID, Model: model, ChannelID: c.ID, Attempts: attempts, Status: 502, Prompt: 100, Completion: 10, Sell: charge, UsageSource: "estimated", TS: time.Now()}); a.S.Mu.Unlock()
			return
		}
	}
	billing.Settle(a.S, reqID, 0)
	writeJSON(w, 502, map[string]any{"error": lastErr})
}

// returns ok, usage[prompt,cached,completion], ttftMs, genMs, firstByteSent
func (a *App) tryChannel(w http.ResponseWriter, r *http.Request, c *store.Channel, proto string, body []byte, stream bool, req map[string]any) (bool, [3]int, int, int, bool) {
	// pick non-cooldown key
	a.S.Mu.Lock()
	var ck *store.ChannelKey
	for _, x := range a.S.ChanKeys[c.ID] { if time.Now().After(x.CooldownUntil) { ck = x; break } }
	c.Inflight++; c.Load = float64(c.Inflight)
	a.S.Mu.Unlock()
	defer func() { a.S.Mu.Lock(); c.Inflight--; c.Load = float64(c.Inflight); a.S.Mu.Unlock() }()
	if ck == nil { return false, [3]int{}, 0, 0, false }
	path := "/v1/chat/completions"
	if proto == "anthropic" { path = "/v1/messages" }
	// cross-protocol: if channel protocol differs, still call its native path with translated minimal body
	upBody := body
	if (proto == "anthropic" && c.Protocol == "openai_chat") || (proto == "openai" && c.Protocol == "anthropic_messages") {
		if c.Protocol == "openai_chat" { path = "/v1/chat/completions" } else { path = "/v1/messages" }
		upBody = translateBody(body, proto)
	}
	ctx, cancel := context.WithTimeout(r.Context(), time.Duration(c.TimeoutTTFTMs+c.TimeoutIdleMs)*time.Millisecond+5*time.Second)
	defer cancel()
	ureq, _ := http.NewRequestWithContext(ctx, "POST", strings.TrimRight(c.BaseURL, "/")+path, strings.NewReader(string(upBody)))
	ureq.Header.Set("Content-Type", "application/json")
	ureq.Header.Set("Authorization", "Bearer "+ck.Secret)
	if f := r.Header.Get("X-Fault"); f != "" { ureq.Header.Set("X-Fault", f) }
	t0 := time.Now()
	resp, err := a.Client.Do(ureq)
	if err != nil { return false, [3]int{}, 0, 0, false }
	defer resp.Body.Close()
	if resp.StatusCode == 429 {
		a.S.Mu.Lock(); ck.CooldownUntil = time.Now().Add(time.Second); a.S.Mu.Unlock()
		io.Copy(io.Discard, resp.Body); return false, [3]int{}, 0, 0, false
	}
	if resp.StatusCode >= 500 { io.Copy(io.Discard, resp.Body); return false, [3]int{}, 0, 0, false }
	ttft := int(time.Since(t0).Milliseconds())
	if !stream {
		data, _ := io.ReadAll(resp.Body)
		usage := parseUsage(data)
		// translate anthropic->openai if needed
		if proto == "openai" && c.Protocol == "anthropic_messages" { data = anthropicToOpenAI(data) }
		if proto == "anthropic" && c.Protocol == "openai_chat" { data = openAIToAnthropic(data) }
		w.Header().Set("Content-Type", "application/json"); w.WriteHeader(200); w.Write(data)
		return true, usage, ttft, int(time.Since(t0).Milliseconds()), true
	}
	// streaming: relay lines with idle timeout via goroutine
	w.Header().Set("Content-Type", "text/event-stream"); w.WriteHeader(200)
	fl, _ := w.(http.Flusher)
	reader := bufio.NewReader(resp.Body)
	var all strings.Builder
	first := false
	for {
		type res struct{ line string; err error }
		ch := make(chan res, 1)
		go func() { l, e := reader.ReadString('\n'); ch <- res{l, e} }()
		select {
		case <-time.After(time.Duration(c.TimeoutIdleMs) * time.Millisecond):
			fmt.Fprint(w, "data: {\"error\":\"idle timeout\"}\n\n"); if fl != nil { fl.Flush() }
			return false, parseUsage([]byte(all.String())), ttft, int(time.Since(t0).Milliseconds()), first
		case rr := <-ch:
			if rr.line != "" {
				first = true; all.WriteString(rr.line)
				out := rr.line
				if proto == "anthropic" && c.Protocol == "openai_chat" { out = translateSSELine(rr.line) }
				fmt.Fprint(w, out); if fl != nil { fl.Flush() }
			}
			if rr.err != nil {
				return true, parseUsage([]byte(all.String())), ttft, int(time.Since(t0).Milliseconds()), first
			}
		}
	}
}
func parseUsage(data []byte) [3]int {
	s := string(data)
	get := func(key string) int {
		var v int
		idx := strings.LastIndex(s, `"`+key+`"`)
		if idx < 0 { return 0 }
		fmt.Sscanf(s[idx:], `"`+key+`":%d`, &v)
		if v == 0 { fmt.Sscanf(s[idx:], `"`+key+`": %d`, &v) }
		return v
	}
	prompt := get("prompt_tokens"); if prompt == 0 { prompt = get("input_tokens") }
	cached := get("cached_tokens"); if cached == 0 { cached = get("cache_read_input_tokens") }
	comp := get("completion_tokens"); if comp == 0 { comp = get("output_tokens") }
	if prompt == 0 { prompt = 100 }
	if comp == 0 { comp = 10 }
	return [3]int{prompt, cached, comp}
}
func translateBody(body []byte, from string) []byte {
	var req map[string]any; json.Unmarshal(body, &req)
	if from == "anthropic" {
		msgs := []any{}
		if sys, ok := req["system"].(string); ok { msgs = append(msgs, map[string]any{"role": "system", "content": sys}) }
		if ms, ok := req["messages"].([]any); ok { msgs = append(msgs, ms...) }
		out, _ := json.Marshal(map[string]any{"model": req["model"], "messages": msgs, "stream": req["stream"], "max_tokens": req["max_tokens"]})
		return out
	}
	out, _ := json.Marshal(map[string]any{"model": req["model"], "messages": req["messages"], "stream": req["stream"], "max_tokens": 4096})
	return out
}
func anthropicToOpenAI(data []byte) []byte {
	var in map[string]any; json.Unmarshal(data, &in)
	text, think := "", ""
	if cs, ok := in["content"].([]any); ok {
		for _, c := range cs { if m, ok := c.(map[string]any); ok {
			if m["type"] == "text" { text += fmt.Sprint(m["text"]) }
			if m["type"] == "thinking" { think += fmt.Sprint(m["thinking"]) }
			if m["type"] == "tool_use" { text += fmt.Sprint(m["name"]) }
		} }
	}
	u := parseUsage(data)
	out, _ := json.Marshal(map[string]any{"choices": []any{map[string]any{"message": map[string]any{"role": "assistant", "content": text, "reasoning_content": think}}},
		"usage": map[string]any{"prompt_tokens": u[0], "completion_tokens": u[2], "prompt_tokens_details": map[string]any{"cached_tokens": u[1]}}})
	return out
}
func openAIToAnthropic(data []byte) []byte {
	var in map[string]any; json.Unmarshal(data, &in)
	text := ""
	if cs, ok := in["choices"].([]any); ok && len(cs) > 0 {
		if m, ok := cs[0].(map[string]any); ok { if msg, ok := m["message"].(map[string]any); ok { text = fmt.Sprint(msg["content"]) } }
	}
	u := parseUsage(data)
	out, _ := json.Marshal(map[string]any{"type": "message", "content": []any{map[string]any{"type": "text", "text": text}},
		"usage": map[string]any{"input_tokens": u[0], "cache_read_input_tokens": u[1], "output_tokens": u[2]}})
	return out
}
func translateSSELine(line string) string {
	if strings.Contains(line, "[DONE]") { return "event: message_stop\ndata: {\"type\":\"message_stop\"}\n\n" }
	return line
}
func (a *App) createBatch(w http.ResponseWriter, r *http.Request) {
	k := a.authKey(w, r, "batch:write"); if k == nil { return }
	body, _ := io.ReadAll(r.Body)
	b := &store.Batch{ID: store.ID(), UserID: k.UserID, Status: "completed", PayloadEnc: body, ExpiresAt: time.Now().Add(24 * time.Hour), Result: `{"ok":true}`}
	a.S.Mu.Lock(); a.S.Batches[b.ID] = b; a.S.Mu.Unlock()
	writeJSON(w, 201, map[string]any{"id": b.ID, "status": b.Status})
}
func (a *App) getBatch(w http.ResponseWriter, r *http.Request) {
	a.S.Mu.Lock(); b := a.S.Batches[r.PathValue("id")]; a.S.Mu.Unlock()
	if b == nil { writeJSON(w, 404, map[string]any{"error": "not found"}); return }
	writeJSON(w, 200, map[string]any{"id": b.ID, "status": b.Status, "result": b.Result})
}
func (a *App) PurgeBatches() int {
	a.S.Mu.Lock(); defer a.S.Mu.Unlock(); n := 0
	for _, b := range a.S.Batches {
		if time.Now().After(b.ExpiresAt) && b.PayloadEnc != nil { b.PayloadEnc = nil; b.Result = ""; b.Status = "purged"; n++ }
	}
	return n
}
func (a *App) benchmarks(w http.ResponseWriter, r *http.Request) {
	model := r.URL.Query().Get("model")
	if r.URL.Query().Get("format") == "md" {
		w.Header().Set("Content-Type", "text/markdown"); fmt.Fprint(w, telemetry.BenchmarksMD(a.S, model)); return
	}
	writeJSON(w, 200, telemetry.Benchmarks(a.S, model))
}
func (a *App) leaderboard(w http.ResponseWriter, r *http.Request) {
	var out []any
	for _, m := range a.S.Models { out = append(out, map[string]any{"model": m.ID, "real_cost_nano_per_1m": m.RealCostNano()}) }
	writeJSON(w, 200, map[string]any{"data": out, "checked": "2026-12-29"})
}
func (a *App) status(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{"status": "operational", "models": len(a.S.Models), "channels": len(a.S.Channels)})
}
func (a *App) compliance(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{"zero_retention_interactive": true, "batch_ttl_hours": 24, "scoped_keys": true, "platform_fee_nano": 0})
}
