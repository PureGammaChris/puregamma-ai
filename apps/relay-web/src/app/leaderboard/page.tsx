import Link from 'next/link';
import {MODELS,fmtCtx} from '@/lib/constants';
import {formatUSD4,realCostNano} from '@/lib/money';
import {Badge,Card,PageHead} from '@/components/ui/ui';
const usd=(s:string)=>formatUSD4(BigInt(s));
export default function P(){const rows=[...MODELS].map(m=>({...m,real:realCostNano(BigInt(m.input),BigInt(m.cached),BigInt(m.output))})).sort((a,b)=>a.real<b.real?-1:1);
const max=rows[rows.length-1].real;return <div>
<PageHead eyebrow='Price comparison' title='Leaderboard — Real Cost' desc='Sticker prices mislead: agentic workloads are mostly cached input. Real Cost blends input / cached / output at 4.1% / 95.2% / 0.72% per 1M tokens, platform fee $0 included.'/>
<Card style={{padding:0,overflow:'hidden'}}><div className='overflow-x'><table className='tbl'><thead><tr>
<th>#</th><th>Model</th><th>Status</th><th className='r'>Context</th><th className='r'>Input</th><th className='r'>Cached</th><th className='r'>Output</th><th style={{minWidth:180}}>Real Cost / 1M</th><th></th></tr></thead><tbody>
{rows.map((m,i)=><tr key={m.id}><td className='num dim'>{i+1}</td>
<td><div style={{fontWeight:600}}>{m.name}</div><div className='num small dim'>{m.id}</div></td>
<td>{m.availability==='live'?<Badge tone='grn'>Live</Badge>:<Badge tone='amb'>On request</Badge>}</td>
<td className='r num'>{fmtCtx(m.context)}</td><td className='r num'>{usd(m.input)}</td><td className='r num mut'>{usd(m.cached)}</td><td className='r num'>{usd(m.output)}</td>
<td><div className='num' style={{fontWeight:700}}>{usd(m.real.toString())}</div><div className='bar' style={{marginTop:5}}><i style={{width:Math.max(4,Number(m.real*100n/max))+'%'}}/></div></td>
<td className='r'>{m.availability==='live'?<Link href='/app/api-keys' className='btn btn-sm'>Get key</Link>:<Link href='/app/requests' className='btn btn-sm'>Request</Link>}</td></tr>)}
</tbody></table></div></Card>
<p className='small dim' style={{marginTop:12}}>All amounts computed in nano-USD with integer arithmetic. Cached-input pricing applies to prefix-cache hits; see <Link href='/docs' style={{color:'var(--cyan)'}}>Docs</Link> for cache behaviour.</p>
</div>}
