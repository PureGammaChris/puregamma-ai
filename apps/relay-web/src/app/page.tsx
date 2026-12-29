import Link from 'next/link';
import {MODELS,fmtCtx} from '@/lib/constants';
import {Badge,Card,CardHead,Code,Stat} from '@/components/ui/ui';
import {formatUSD4,realCostNano} from '@/lib/money';
import {benchmarks} from '@/lib/mock-store';
import {ArrowRight,KeyRound,Wallet,Terminal,ShieldCheck,Gauge,Lock} from 'lucide-react';
const usd=(s:string)=>formatUSD4(BigInt(s));
export default function Page(){const b=benchmarks;return <div>
<section className='hero-bg' style={{margin:'-32px -20px 0',padding:'56px 20px 40px',textAlign:'center'}}>
<div style={{display:'flex',gap:6,justifyContent:'center',flexWrap:'wrap',marginBottom:18}}>
<Badge tone='cyan'>Zero Retention</Badge><Badge tone='grn'>Live now</Badge><Badge tone='gry'>No KYC</Badge><Badge tone='gry'>Platform fee $0</Badge></div>
<h1 style={{fontSize:'clamp(30px,5vw,46px)',fontWeight:750,letterSpacing:'-.03em',lineHeight:1.08}}>Open-weight LLM inference,<br/>at spot-compute prices.</h1>
<p className='mut' style={{maxWidth:620,margin:'16px auto 0',fontSize:15}}>Drop-in OpenAI and Anthropic compatible endpoints for uncensored open-weight models. Prompts are never stored, keys are scoped, and you pay per token — nothing else.</p>
<div style={{display:'flex',gap:10,justifyContent:'center',marginTop:24,flexWrap:'wrap'}}>
<Link href='/create-account' className='btn btn-pri' style={{padding:'10px 20px'}}>Create account <ArrowRight size={15}/></Link>
<Link href='/docs' className='btn' style={{padding:'10px 20px'}}><Terminal size={15}/> Read the docs</Link></div>
<p className='small dim num' style={{marginTop:14}}>https://api.puregamma.ai/v1</p></section>
<div className='grid-kpi' style={{marginTop:8}}>
<Stat label='Median speed' value={b.median_tok_s+' tok/s'} sub={'low-load '+b.low_load_median_tok_s+' tok/s'}/>
<Stat label='TTFT p95' value={b.ttft_p95_ms+' ms'} sub={'median '+b.ttft_median_ms+' ms'}/>
<Stat label='Real cost / 1M' value={usd(realCostNano(BigInt(MODELS[0].input),BigInt(MODELS[0].cached),BigInt(MODELS[0].output)).toString())} sub='4.1% in · 95.2% cached · 0.72% out'/>
<Stat label='Platform fee' value='$0' sub='pay per token only'/></div>
<Card style={{marginTop:12,padding:0,overflow:'hidden'}}>
<div id='models' style={{padding:'16px 18px 4px'}}><CardHead title='Models' right={<span className='small dim'>Prices per 1M tokens · USD</span>}/></div>
<div className='overflow-x'><table className='tbl'><thead><tr><th>Model</th><th>Status</th><th className='r'>Context</th><th className='r'>Input</th><th className='r'>Cached</th><th className='r'>Output</th><th className='r'>Real Cost</th><th className='r'>Speed</th><th></th></tr></thead><tbody>
{MODELS.map(m=><tr key={m.id}>
<td><div style={{fontWeight:600}}>{m.name}</div><div className='num small dim'>{m.id}</div><div className='small mut'>{m.note}</div></td>
<td>{m.availability==='live'?<Badge tone='grn'>Live</Badge>:<Badge tone='amb'>On request</Badge>}</td>
<td className='r num'>{fmtCtx(m.context)}</td><td className='r num'>{usd(m.input)}</td><td className='r num mut'>{usd(m.cached)}</td><td className='r num'>{usd(m.output)}</td>
<td className='r num' style={{fontWeight:650}}>{usd(realCostNano(BigInt(m.input),BigInt(m.cached),BigInt(m.output)).toString())}</td>
<td className='r num'>{m.tok_s?m.tok_s+' tok/s':'—'}</td>
<td className='r'>{m.availability==='live'?<Link href='/app/api-keys' className='btn btn-sm'>Get key</Link>:<Link href='/app/requests' className='btn btn-sm'>Request</Link>}</td></tr>)}
</tbody></table></div>
<div className='small dim' style={{padding:'10px 18px 14px'}}>Real Cost blends input / cached / output at 4.1% / 95.2% / 0.72% — a typical agentic workload mix. On-request models unlock per account after review.</div></Card>
<div className='grid-3' style={{marginTop:12}}>
{([[KeyRound,'1 · Create a scoped key','No KYC. Pick scopes, allowed models, IP allowlist and a per-key spend cap. The plaintext is shown exactly once.'],
[Wallet,'2 · Top up','Crypto top-up or redemption code. Balance is tracked in nano-USD on an immutable ledger — every reserve and settle is auditable.'],
[Terminal,'3 · Point your client here','Claude Code, Cursor, OpenCode or plain curl. Change the base URL, keep your SDK.']] as any).map(([Icon,t,d]:any)=>
<Card key={t}><Icon size={18} color='var(--cyan)'/><div style={{fontWeight:650,margin:'10px 0 4px'}}>{t}</div><p className='small mut'>{d}</p></Card>)}</div>
<div className='grid-2' style={{marginTop:12,alignItems:'start'}}>
<div><div className='h2' style={{marginBottom:4}}>OpenAI-compatible</div><p className='small mut' style={{marginBottom:10}}>Chat completions, streaming, tool calls.</p>
<Code>{`curl https://api.puregamma.ai/v1/chat/completions \\
  -H "Authorization: Bearer $PG_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"deepseek-v4.1-flash-1214-uncensored",
       "messages":[{"role":"user","content":"hi"}],
       "stream":true}'`}</Code></div>
<div><div className='h2' style={{marginBottom:4}}>Anthropic-compatible</div><p className='small mut' style={{marginBottom:10}}>Messages API — Claude Code works out of the box.</p>
<Code>{`export ANTHROPIC_BASE_URL=https://api.puregamma.ai
export ANTHROPIC_API_KEY=$PG_KEY
export ANTHROPIC_MODEL=deepseek-v4.1-flash-1214-uncensored
claude`}</Code></div></div>
<div className='grid-3' style={{marginTop:12}}>
{([[ShieldCheck,'Zero prompt retention','Interactive request and response bodies are never written to disk or logs. Only token counts and timings are kept for billing.'],
[Lock,'Scoped, capped keys','Per-key scopes, model and IP allowlists, RPM/TPM limits and nano-USD quotas. Revocation propagates immediately.'],
[Gauge,'Measured, not marketed','Live benchmarks publish median and low-load speed, TTFT percentiles and sample counts — exportable as Markdown.']] as any).map(([Icon,t,d]:any)=>
<Card key={t}><Icon size={18} color='var(--grn)'/><div style={{fontWeight:650,margin:'10px 0 4px'}}>{t}</div><p className='small mut'>{d}</p></Card>)}</div>
</div>}
