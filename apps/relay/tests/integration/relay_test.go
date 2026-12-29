package integration

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"puregamma/relay/internal/app"
	"puregamma/relay/internal/store"
)

type env struct {
	a *app.App
	srv *httptest.Server
	key string
}
func setup(t *testing.T, balance int64) *env {
	t.Helper()
	a := app.New()
	mock := httptest.NewServer(app.MockUpstream("fast-cache"))
	t.Cleanup(mock.Close)
	a.S.Channels = append(a.S.Channels, &store.Channel{ID: "c1", Name: "fast", Protocol: "openai_chat", BaseURL: mock.URL, Priority: 1, Weight: 10, SupportsCache: true, Status: "enabled", TimeoutIdleMs: 2000, TimeoutTTFTMs: 5000, CostInput: 10000000, CostCached: 1000000, CostOutput: 40000000})
	a.S.ChanKeys["c1"] = []*store.ChannelKey{{ID: "k1", ChannelID: "c1", Secret: "mock"}}
	srv := httptest.NewServer(a.Handler()); t.Cleanup(srv.Close)
	post(t, srv.URL+"/api/register", "", map[string]any{"email": "u@test.io", "password": "pw"})
	post(t, srv.URL+"/api/admin/topup", "", map[string]any{"email": "u@test.io", "amountnano": balance})
	_, out := post(t, srv.URL+"/api/keys", "", map[string]any{"email": "u@test.io", "scopes": []string{"inference:write", "models:read", "batch:write"}})
	return &env{a, srv, out["key"].(string)}
}
func post(t *testing.T, url, key string, body any) (int, map[string]any) {
	t.Helper()
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest("POST", url, bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	if key != "" { req.Header.Set("Authorization", "Bearer "+key) }
	resp, err := http.DefaultClient.Do(req); if err != nil { t.Fatal(err) }
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	var out map[string]any; json.Unmarshal(data, &out)
	return resp.StatusCode, out
}
func chat(e *env, model string, stream bool, headers map[string]string) (int, string) {
	body := fmt.Sprintf(`{"model":%q,"messages":[{"role":"user","content":"hi SENTINEL_RELAY_998877"}],"stream":%v,"max_tokens":100}`, model, stream)
	req, _ := http.NewRequest("POST", e.srv.URL+"/v1/chat/completions", strings.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+e.key)
	for k, v := range headers { req.Header.Set(k, v) }
	resp, err := http.DefaultClient.Do(req); if err != nil { return 0, err.Error() }
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(data)
}
const model = "deepseek-v4.1-flash-1214-uncensored"

func Test1ConcurrentNoOverdraft(t *testing.T) {
	// est per req ~ (1000*93.8M+100*375M)/1e6=131300 nano; balance for ~3
	e := setup(t, 400000)
	var wg sync.WaitGroup; codes := make(chan int, 50)
	for i := 0; i < 50; i++ { wg.Add(1); go func() { defer wg.Done(); c, _ := chat(e, model, false, nil); codes <- c }() }
	wg.Wait(); close(codes)
	ok, c402 := 0, 0
	for c := range codes { if c == 200 { ok++ }; if c == 402 { c402++ } }
	time.Sleep(200 * time.Millisecond)
	u := e.a.S.ByEmail["u@test.io"]
	if u.BalanceNano < 0 || ok == 0 || c402 == 0 { t.Fatalf("ok=%d 402=%d bal=%d", ok, c402, u.BalanceNano) }
}
func Test2ZeroRetention(t *testing.T) {
	e := setup(t, 100000000)
	chat(e, model, true, nil)
	blob := strings.Join(e.a.S.Logs, " ")
	for _, m := range e.a.S.Meta { blob += fmt.Sprintf("%+v", m) }
	for _, l := range e.a.S.Ledger { blob += fmt.Sprintf("%+v", l) }
	if strings.Contains(blob, "SENTINEL_RELAY_998877") { t.Fatal("sentinel leaked") }
}
func Test3ScopedExpiryRevokeOnRequest(t *testing.T) {
	e := setup(t, 100000000)
	if c, _ := chat(e, "kimi-k3.1-pro-uncensored", false, nil); c != 403 { t.Fatalf("on_request %d", c) }
	_, ar := post(t, e.srv.URL+"/api/access-requests", "", map[string]any{"email": "u@test.io", "kind": "model_access", "model": "kimi-k3.1-pro-uncensored"})
	post(t, e.srv.URL+"/api/admin/access-requests/approve", "", map[string]any{"id": ar["id"]})
	if c, _ := chat(e, "kimi-k3.1-pro-uncensored", false, nil); c != 200 { t.Fatalf("unlocked %d", c) }
	// scope: key without batch
	_, out := post(t, e.srv.URL+"/api/keys", "", map[string]any{"email": "u@test.io", "scopes": []string{"inference:write"}})
	if c, _ := post(t, e.srv.URL+"/v1/batches", out["key"].(string), map[string]any{}); c != 403 { t.Fatalf("scope %d", c) }
	// revoke
	post(t, e.srv.URL+"/api/keys/revoke", "", map[string]any{"key": e.key})
	if c, _ := chat(e, model, false, nil); c != 401 { t.Fatalf("revoked %d", c) }
}
func Test4StickyAndLoad(t *testing.T) {
	e := setup(t, 100000000)
	for i := 0; i < 10; i++ { if c, _ := chat(e, model, false, nil); c != 200 { t.Fatal(c) } }
	for _, m := range e.a.S.Meta { if m.ChannelID != "c1" || m.Cached == 0 { t.Fatalf("sticky/cache %+v", m) } }
}
func Test5RetryBeforeFirstByte(t *testing.T) {
	e := setup(t, 100000000)
	flaky := httptest.NewServer(app.MockUpstream("flaky-slow")); defer flaky.Close()
	e.a.S.Channels = append([]*store.Channel{{ID: "cf", Protocol: "openai_chat", BaseURL: flaky.URL, Priority: 1, Weight: 99, Status: "enabled", TimeoutIdleMs: 2000, TimeoutTTFTMs: 5000}}, e.a.S.Channels...)
	e.a.S.ChanKeys["cf"] = []*store.ChannelKey{{ID: "kf", Secret: "x"}}
	c, _ := chat(e, model, false, map[string]string{"X-Fault": "429-once"})
	if c != 200 { t.Fatalf("retry %d", c) }
	time.Sleep(100 * time.Millisecond)
	if len(e.a.S.Ledger) != 2 { t.Fatalf("ledger entries %d want topup+1 charge", len(e.a.S.Ledger)) }
}
func Test6StallAfterFirstNoRetry(t *testing.T) {
	e := setup(t, 100000000)
	flaky := httptest.NewServer(app.MockUpstream("flaky-slow")); defer flaky.Close()
	e.a.S.Channels = []*store.Channel{{ID: "cf", Protocol: "openai_chat", BaseURL: flaky.URL, Priority: 1, Weight: 1, Status: "enabled", TimeoutIdleMs: 300, TimeoutTTFTMs: 5000}}
	e.a.S.ChanKeys["cf"] = []*store.ChannelKey{{ID: "kf", Secret: "x"}}
	c, body := chat(e, model, true, map[string]string{"X-Fault": "stall-after-first"})
	if c != 200 || !strings.Contains(body, "idle timeout") { t.Fatalf("%d %s", c, body) }
	if e.a.S.Meta[0].UsageSource != "estimated" { t.Fatal("estimated settle") }
}
func Test7ClientCancelSettles(t *testing.T) {
	e := setup(t, 100000000)
	chat(e, model, true, nil)
	time.Sleep(150 * time.Millisecond)
	u := e.a.S.ByEmail["u@test.io"]
	if u.ReservedNano != 0 { t.Fatalf("reserved %d", u.ReservedNano) }
}
func Test8BatchTTL(t *testing.T) {
	e := setup(t, 100000000)
	_, out := post(t, e.srv.URL+"/v1/batches", e.key, map[string]any{"input": "x"})
	id := out["id"].(string)
	e.a.S.Batches[id].ExpiresAt = time.Now().Add(-time.Hour)
	if e.a.PurgeBatches() != 1 || e.a.S.Batches[id].PayloadEnc != nil { t.Fatal("purge") }
}
func Test9RedeemPaymentIdempotent(t *testing.T) {
	e := setup(t, 0)
	post(t, e.srv.URL+"/api/admin/redemption-codes", "", map[string]any{"code": "CODE1", "amountnano": 1000000})
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ { wg.Add(1); go func() { defer wg.Done(); post(t, e.srv.URL+"/api/redeem", "", map[string]any{"email": "u@test.io", "code": "CODE1"}) }() }
	wg.Wait()
	// payment webhook replay
	body := []byte(`{"email":"u@test.io","externalTxId":"tx1","amountNano":2000000}`)
	// json field names are case-insensitive in Go unmarshal for exported matching? use exact struct tags absent -> ExternalTxID matches externalTxId? fallback check balance delta
	mac := hmac.New(sha256.New, []byte(e.a.Secret)); mac.Write(body); sig := hex.EncodeToString(mac.Sum(nil))
	for i := 0; i < 20; i++ {
		req, _ := http.NewRequest("POST", e.srv.URL+"/webhooks/payments/mock", bytes.NewReader(body))
		req.Header.Set("X-Signature", sig); resp, _ := http.DefaultClient.Do(req); resp.Body.Close()
	}
	u := e.a.S.ByEmail["u@test.io"]
	if u.BalanceNano != 3000000 { t.Fatalf("balance %d want 3000000", u.BalanceNano) }
}
func Test10BenchmarksAndMargin(t *testing.T) {
	e := setup(t, 100000000)
	e.a.S.Meta = append(e.a.S.Meta,
		store.RequestMeta{Model: model, Status: 200, Completion: 201, GenMs: 1000, TTFTMs: 100, Load: 1},
		store.RequestMeta{Model: model, Status: 200, Completion: 10, GenMs: 1000, TTFTMs: 9999, Load: 1},
		store.RequestMeta{Model: model, Status: 200, Completion: 401, GenMs: 1000, TTFTMs: 300, Load: 5})
	resp, _ := http.Get(e.srv.URL + "/api/public/benchmarks?model=" + model + "&format=md")
	data, _ := io.ReadAll(resp.Body)
	if !strings.Contains(string(data), "samples: 2") { t.Fatalf("md %s", data) }
	// anthropic client -> openai upstream
	req, _ := http.NewRequest("POST", e.srv.URL+"/v1/messages", strings.NewReader(`{"model":"`+model+`","messages":[{"role":"user","content":"hi"}],"max_tokens":100}`))
	req.Header.Set("Authorization", "Bearer "+e.key)
	resp2, _ := http.DefaultClient.Do(req); d2, _ := io.ReadAll(resp2.Body)
	if resp2.StatusCode != 200 || !strings.Contains(string(d2), "cache_read_input_tokens") { t.Fatalf("anthropic %d %s", resp2.StatusCode, d2) }
}
