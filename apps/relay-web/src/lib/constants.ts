export const MODELS=[
{id:'deepseek-v4.1-flash-1214-uncensored',name:'DeepSeek V4.1 Flash',note:'Uncensored · open weights',availability:'live',context:1048576,input:'93800000',cached:'3000000',output:'375000000',tok_s:812,ttft_ms:420},
{id:'kimi-k3.1-pro-uncensored',name:'Kimi K3.1 Pro',note:'Uncensored · long context',availability:'on_request',context:1048576,input:'1750000000',cached:'175000000',output:'8750000000',tok_s:0,ttft_ms:0},
{id:'glm-5.3-uncensored',name:'GLM-5.3',note:'Uncensored · open weights',availability:'on_request',context:1048576,input:'105000000',cached:'98800000',output:'4500000000',tok_s:0,ttft_ms:0}];
export const SCOPES=['inference:read','inference:write','batch:write','models:read'];
export const fmtCtx=(n:number)=>n>=1048576?'1M':Math.round(n/1024)+'K';
