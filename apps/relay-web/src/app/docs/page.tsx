import {Badge,Card,CardHead,Code,PageHead} from '@/components/ui/ui';
export default function P(){return <div>
<PageHead eyebrow='Developers' title='Docs' desc='Two wire protocols, one base URL. No prompt playground here by design — copy a snippet and run it where your prompts already live.'
right={<span className='num small mut'>https://api.puregamma.ai</span>}/>
<div className='grid-2' style={{alignItems:'start'}}>
<div style={{display:'grid',gap:12}}>
<Card><CardHead title='Claude Code' right={<Badge tone='grn'>Anthropic API</Badge>}/>
<Code>{`export ANTHROPIC_BASE_URL=https://api.puregamma.ai
export ANTHROPIC_API_KEY=$PG_KEY
export ANTHROPIC_MODEL=deepseek-v4.1-flash-1214-uncensored
claude`}</Code></Card>
<Card><CardHead title='Cursor / OpenCode' right={<Badge tone='gry'>OpenAI API</Badge>}/>
<p className='small mut' style={{marginBottom:10}}>Add a custom OpenAI-compatible provider:</p>
<Code title='settings'>{`Base URL : https://api.puregamma.ai/v1
API Key  : $PG_KEY
Model    : deepseek-v4.1-flash-1214-uncensored`}</Code></Card>
<Card><CardHead title='curl — streaming'/>
<Code>{`curl -N https://api.puregamma.ai/v1/chat/completions \\
  -H "Authorization: Bearer $PG_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"deepseek-v4.1-flash-1214-uncensored",
       "messages":[{"role":"user","content":"hi"}],
       "stream":true}'`}</Code></Card>
</div>
<div style={{display:'grid',gap:12}}>
<Card style={{padding:0,overflow:'hidden'}}><div style={{padding:'16px 18px 4px'}}><CardHead title='Endpoints'/></div>
<table className='tbl'><tbody>
{[['POST','/v1/chat/completions','OpenAI chat, streaming + tools'],['POST','/v1/messages','Anthropic messages'],
['GET','/v1/models','models visible to your key'],['POST','/v1/batches','batch jobs (24h TTL)']].map(([m,p,d])=>
<tr key={p}><td><Badge tone={m==='GET'?'gry':'cyan'}>{m}</Badge></td><td className='num'>{p}</td><td className='mut small'>{d}</td></tr>)}
</tbody></table></Card>
<Card style={{padding:0,overflow:'hidden'}}><div style={{padding:'16px 18px 4px'}}><CardHead title='Errors & limits'/></div>
<table className='tbl'><tbody>
{[['401','missing / revoked key'],['402','insufficient balance — top up, then retry'],['403','scope, model or IP not allowed for this key'],
['409','model is on-request for your account'],['429','per-key RPM / TPM / concurrency limit']].map(([c,d])=>
<tr key={c}><td className='num' style={{fontWeight:650}}>{c}</td><td className='mut'>{d}</td></tr>)}
</tbody></table></Card>
<Card><CardHead title='Billing semantics'/>
<ul className='small mut' style={{display:'grid',gap:7,paddingLeft:16,listStyle:'disc'}}>
<li>Balance is reserved before generation and settled on actual usage; unused reserve is released.</li>
<li>All amounts are nano-USD integers (1 USD = 1,000,000,000). No floating-point money anywhere.</li>
<li>Prefix-cache hits bill at the cached-input rate automatically.</li>
<li>Platform fee is $0. You pay the per-token prices on the model table, nothing else.</li></ul></Card>
</div></div></div>}
