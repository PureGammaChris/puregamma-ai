import {MODELS} from './constants';
export const store={balance:'25000000000',reserved:'1200000000',tier:'inference_only',keys:[{id:'k1',name:'default',key_prefix:'pg-live-abc',scopes:['inference:write','models:read'],allowed_models:[MODELS[0].id],allowed_ips:[],rpm_limit:600,tpm_limit:2000000,max_concurrency:32,quota_nano_usd:'100000000000',used_nano_usd:'4200000000',expires_at:null,revoked_at:null}],
ledger:[{id:'l1',entry_type:'topup',amount_nano_usd:'25000000000',balance_after_nano_usd:'25000000000',request_id:'mock-topup-1',created_at:new Date().toISOString()}],
requests:[] as any[],orders:[] as any[],redeemed:new Set<string>(),tx:new Set<string>()};
export const benchmarks={model:MODELS[0].id,window:'1h',samples:128,median_tok_s:812,ttft_median_ms:420,ttft_p95_ms:980,low_load_median_tok_s:940,busiest_5m_tok_s:690,peak_tok_s:1210,sustained_1s_median_tok_s:780,ge700_pct:68,ge1000_pct:21,output_len:{p10:180,p50:640,p90:2100}};
export function benchMd(){return `# Benchmarks ${benchmarks.model}\n\n- Median: ${benchmarks.median_tok_s} tok/s\n- TTFT p95: ${benchmarks.ttft_p95_ms} ms\n- Low-load median: ${benchmarks.low_load_median_tok_s} tok/s\n`}
