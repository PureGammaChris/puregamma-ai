package app

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync/atomic"
	"time"
)

// MockUpstream profiles: fast-cache, anthropic-native, flaky-slow, fallback-expensive
func MockUpstream(profile string) http.Handler {
	var calls atomic.Int64
	mux := http.NewServeMux()
	h := func(w http.ResponseWriter, r *http.Request) {
		n := calls.Add(1)
		var body map[string]any
		json.NewDecoder(r.Body).Decode(&body)
		stream, _ := body["stream"].(bool)
		if profile == "flaky-slow" {
			if r.Header.Get("X-Fault") == "429-once" && n == 1 {
				w.Header().Set("Retry-After", "1"); w.WriteHeader(429); fmt.Fprint(w, `{"error":"rate"}`); return
			}
			if r.Header.Get("X-Fault") == "slow-ttft" { time.Sleep(300 * time.Millisecond) }
			if r.Header.Get("X-Fault") == "stall-after-first" && stream {
				w.Header().Set("Content-Type", "text/event-stream")
				fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"hi\"}}]}\n\n")
				if f, ok := w.(http.Flusher); ok { f.Flush() }
				time.Sleep(2 * time.Second); return
			}
		}
		cached := 0
		if strings.Contains(profile, "cache") || profile == "anthropic-native" { cached = 90 }
		if r.URL.Path == "/v1/messages" {
			if stream {
				w.Header().Set("Content-Type", "text/event-stream")
				fmt.Fprintf(w, "event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":100,\"cache_read_input_tokens\":%d,\"cache_creation_input_tokens\":0}}}\n\n", cached)
				fmt.Fprint(w, "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"delta\":{\"type\":\"thinking_delta\",\"thinking\":\"think\"}}\n\n")
				fmt.Fprint(w, "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"hello\"}}\n\n")
				fmt.Fprint(w, "event: message_delta\ndata: {\"type\":\"message_delta\",\"usage\":{\"output_tokens\":150}}\n\n")
				fmt.Fprint(w, "event: message_stop\ndata: {\"type\":\"message_stop\"}\n\n")
				return
			}
			json.NewEncoder(w).Encode(map[string]any{"id": "msg_1", "type": "message", "content": []any{map[string]any{"type": "thinking", "thinking": "think"}, map[string]any{"type": "text", "text": "hello"}},
				"usage": map[string]any{"input_tokens": 100, "cache_read_input_tokens": cached, "cache_creation_input_tokens": 0, "output_tokens": 150}})
			return
		}
		if stream {
			w.Header().Set("Content-Type", "text/event-stream")
			fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"think\",\"content\":\"hello\"}}]}\n\n")
			fmt.Fprintf(w, "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":100,\"completion_tokens\":150,\"prompt_tokens_details\":{\"cached_tokens\":%d}}}\n\n", cached)
			fmt.Fprint(w, "data: [DONE]\n\n")
			return
		}
		json.NewEncoder(w).Encode(map[string]any{"id": "chatcmpl-1", "choices": []any{map[string]any{"message": map[string]any{"role": "assistant", "content": "hello", "reasoning_content": "think"}, "finish_reason": "stop"}},
			"usage": map[string]any{"prompt_tokens": 100, "completion_tokens": 150, "prompt_tokens_details": map[string]any{"cached_tokens": cached}}})
	}
	mux.HandleFunc("/v1/chat/completions", h)
	mux.HandleFunc("/v1/messages", h)
	return mux
}
