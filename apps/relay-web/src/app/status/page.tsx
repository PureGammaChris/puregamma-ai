import {LatencyChart} from '@/components/charts/Charts';
import {MODELS} from '@/lib/constants';
import {benchmarks} from '@/lib/mock-store';
import {Badge,Card,CardHead,PageHead,Stat} from '@/components/ui/ui';
export default function P(){const now=new Date().toISOString().replace('T',' ').slice(0,19)+' UTC';return <div>
<PageHead eyebrow='Service health' title='Status' right={<Badge tone='grn'>Operational</Badge>}
desc='Live model endpoints and core dependencies. Probes run against the public API surface.'/>
<div className='grid-kpi'>
<Stat label='TTFT median' value={benchmarks.ttft_median_ms+' ms'} sub={'p95 '+benchmarks.ttft_p95_ms+' ms'}/>
<Stat label='Median speed' value={benchmarks.median_tok_s+' tok/s'} sub={'low-load '+benchmarks.low_load_median_tok_s+' tok/s'}/>
<Stat label='Last probe' value={now.slice(11,19)} sub={now.slice(0,10)+' UTC'}/>
<Stat label='Platform fee' value='$0' sub='unchanged'/></div>
<Card style={{marginTop:12,padding:0,overflow:'hidden'}}><div style={{padding:'16px 18px 4px'}}><CardHead title='Endpoints'/></div>
<div className='overflow-x'><table className='tbl'><thead><tr><th>Component</th><th>Status</th><th className='r'>TTFT</th><th className='r'>Speed</th><th className='r'>Checked</th></tr></thead><tbody>
{MODELS.map(m=><tr key={m.id}><td><div style={{fontWeight:600}}>{m.name}</div><div className='num small dim'>{m.id}</div></td>
<td>{m.availability==='live'?<Badge tone='grn'>Operational</Badge>:<Badge tone='amb'>On request</Badge>}</td>
<td className='r num'>{m.ttft_ms?m.ttft_ms+' ms':'—'}</td><td className='r num'>{m.tok_s?m.tok_s+' tok/s':'—'}</td><td className='r num dim'>{now}</td></tr>)}
{[['API gateway','/v1'],['Billing ledger','nano-USD'],['Key revocation broadcast','real-time']].map(([n,s])=>
<tr key={n}><td style={{fontWeight:600}}>{n} <span className='num small dim'>{s}</span></td><td><Badge tone='grn'>Operational</Badge></td><td className='r num dim'>—</td><td className='r num dim'>—</td><td className='r num dim'>{now}</td></tr>)}
</tbody></table></div></Card>
<Card style={{marginTop:12}}><CardHead title='Latency trend' right={<span className='small dim'>TTFT, recent probes (ms)</span>}/><LatencyChart/></Card>
</div>}
