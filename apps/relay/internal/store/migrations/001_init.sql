CREATE TABLE users(id UUID PRIMARY KEY,email TEXT UNIQUE,password_hash TEXT,email_verified_at TIMESTAMPTZ,account_tier TEXT DEFAULT 'inference_only',group_id TEXT,referred_by TEXT,last_login_ip_prefix TEXT,status TEXT,created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE user_groups(id TEXT PRIMARY KEY,multiplier NUMERIC DEFAULT 1.0);
CREATE TABLE api_keys(id UUID PRIMARY KEY,user_id UUID,key_prefix TEXT,key_sha256 TEXT,name TEXT,scopes TEXT[],allowed_models TEXT[],allowed_ips TEXT[],rpm_limit INT,tpm_limit INT,max_concurrency INT,quota_nano_usd BIGINT,used_nano_usd BIGINT DEFAULT 0,expires_at TIMESTAMPTZ,revoked_at TIMESTAMPTZ);
CREATE TABLE models(id TEXT PRIMARY KEY,display_name TEXT,availability TEXT,context_window INT,max_output_tokens INT,param_meta JSONB,precision_meta JSONB,traffic_mix_new_input NUMERIC,traffic_mix_cached NUMERIC,traffic_mix_output NUMERIC,input_rate_nano BIGINT,cached_input_rate_nano BIGINT,cache_write_rate_nano BIGINT,output_rate_nano BIGINT,peak_schedule JSONB,platform_fee_nano BIGINT DEFAULT 0);
CREATE TABLE channels(id UUID PRIMARY KEY,name TEXT,protocol TEXT,base_url TEXT,region TEXT,priority INT,weight INT,supports_prompt_cache BOOL,supports_stream_usage BOOL,model_mapping JSONB,timeout_ttft_ms INT,timeout_idle_ms INT,max_inflight INT,allow_fallback_model BOOL DEFAULT false,status TEXT,extra_headers JSONB);
CREATE TABLE channel_keys(id UUID PRIMARY KEY,channel_id UUID,secret_ciphertext BYTEA,weight INT,rpm_limit INT,cooldown_until TIMESTAMPTZ,status TEXT);
CREATE TABLE channel_model_costs(channel_id UUID,model TEXT,input_cost_nano BIGINT,cached_input_cost_nano BIGINT,cache_write_cost_nano BIGINT,output_cost_nano BIGINT,currency TEXT,fx_rate NUMERIC,peak_schedule JSONB,updated_at TIMESTAMPTZ,PRIMARY KEY(channel_id,model));
CREATE TABLE access_requests(id UUID PRIMARY KEY,user_id UUID,kind TEXT,model TEXT,requested_gpu_hours INT,status TEXT DEFAULT 'pending');
CREATE TABLE ledger_entries(id BIGSERIAL PRIMARY KEY,request_id TEXT,user_id UUID,api_key_id UUID,entry_type TEXT,amount_nano_usd BIGINT,balance_after_nano_usd BIGINT,idempotency_key TEXT UNIQUE);
CREATE TABLE payment_orders(id UUID PRIMARY KEY,external_tx_id TEXT UNIQUE,user_id UUID,amount_nano_usd BIGINT,status TEXT);
CREATE TABLE redemption_codes(code TEXT PRIMARY KEY,amount_nano_usd BIGINT);
CREATE TABLE redemption_uses(code TEXT PRIMARY KEY,user_id UUID,used_at TIMESTAMPTZ);
CREATE TABLE batch_jobs(id UUID PRIMARY KEY,user_id UUID,status TEXT,expires_at TIMESTAMPTZ,payload_ref TEXT);
CREATE TABLE request_meta(request_id TEXT PRIMARY KEY,ts TIMESTAMPTZ,user_id UUID,api_key_id UUID,surface TEXT,client_protocol TEXT,upstream_protocol TEXT,channel_id UUID,channel_key_id UUID,model TEXT,upstream_model TEXT,routing_load_estimate DOUBLE PRECISION,cache_sticky_hit BOOL,attempts INT,status_code INT,ttft_ms INT,gen_duration_ms INT,output_tok_per_sec DOUBLE PRECISION,prompt_tokens INT,cached_tokens INT,cache_write_tokens INT,completion_tokens INT,usage_source TEXT,sell_nano_usd BIGINT,cost_nano_usd BIGINT,margin_nano_usd BIGINT,finish_reason TEXT,error_code TEXT,aborted_by_client BOOL);
CREATE TABLE security_audit_events(id BIGSERIAL PRIMARY KEY,event_type TEXT,subject_hash TEXT,ip_prefix TEXT,ts TIMESTAMPTZ,result TEXT);
INSERT INTO models(id,availability,context_window,max_output_tokens,traffic_mix_new_input,traffic_mix_cached,traffic_mix_output,input_rate_nano,cached_input_rate_nano,output_rate_nano) VALUES
('deepseek-v4.1-flash-1214-uncensored','live',1048576,393216,0.041,0.952,0.0072,93800000,3000000,375000000),
('kimi-k3.1-pro-uncensored','on_request',1048576,131072,0,0,0,1750000000,175000000,8750000000),
('glm-5.3-uncensored','on_request',1048576,131072,0,0,0,105000000,98800000,4500000000);
