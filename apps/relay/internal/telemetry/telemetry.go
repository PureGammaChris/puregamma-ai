package telemetry

import (
	"fmt"
	"sort"

	"puregamma/relay/internal/store"
)

func Median(xs []float64) float64 {
	if len(xs) == 0 { return 0 }
	s := append([]float64{}, xs...); sort.Float64s(s)
	return s[len(s)/2]
}
func Pct(xs []float64, p float64) float64 {
	if len(xs) == 0 { return 0 }
	s := append([]float64{}, xs...); sort.Float64s(s)
	i := int(p * float64(len(s)-1)); return s[i]
}
func Benchmarks(s *store.Store, model string) map[string]any {
	var speeds, ttfts, lowSpeeds, outLens []float64
	for _, m := range s.Meta {
		if model != "" && m.Model != model { continue }
		if m.Completion < 128 || m.GenMs < 50 || m.Status != 200 { continue }
		sp := float64(m.Completion-1) / (float64(m.GenMs) / 1000)
		speeds = append(speeds, sp); ttfts = append(ttfts, float64(m.TTFTMs)); outLens = append(outLens, float64(m.Completion))
		if m.Load < 2 { lowSpeeds = append(lowSpeeds, sp) }
	}
	return map[string]any{"model": model, "samples": len(speeds), "median_tok_per_sec": Median(speeds),
		"ttft_median_ms": Median(ttfts), "ttft_p95_ms": Pct(ttfts, .95),
		"output_p10": Pct(outLens, .1), "output_p50": Pct(outLens, .5), "output_p90": Pct(outLens, .9),
		"low_load_median_tok_per_sec": Median(lowSpeeds), "low_load_samples": len(lowSpeeds)}
}
func BenchmarksMD(s *store.Store, model string) string {
	b := Benchmarks(s, model)
	return fmt.Sprintf("# Benchmarks %s\n\n- samples: %v\n- median tok/s: %.1f\n- TTFT median/p95 ms: %.0f/%.0f\n- low-load (<2) median tok/s: %.1f (%v samples)\n",
		model, b["samples"], b["median_tok_per_sec"], b["ttft_median_ms"], b["ttft_p95_ms"], b["low_load_median_tok_per_sec"], b["low_load_samples"])
}
