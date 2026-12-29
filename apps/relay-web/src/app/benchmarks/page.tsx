import {SpeedChart} from '@/components/charts/Charts';
import {benchmarks,benchMd} from '@/lib/mock-store';
import {Badge,Card,CardHead,PageHead,Stat,CopyBtn} from '@/components/ui/ui';
import {Download} from 'lucide-react';
export default function P(){const b=benchmarks;return <div>
<PageHead eyebrow='Live measurements' title='Benchmarks' desc='Measured on production traffic, not synthetic prompts. Speed counts output tokens only; low-load is the subset served while fewer than 2 requests were in flight.'
right={<div style={{display:'flex',gap:8}}><CopyBtn value={benchMd()} label='Copy Markdown'/><a className='btn btn-sm' href='/api/bff/public/benchmarks?format=md'><Download size={13}/>Export .md</a></div>}/>
<div className='grid-kpi'>
<Stat label='Median' value={b.median_tok_s+' tok/s'} sub={'window '+b.window+' · '+b.samples+' samples'}/>
<Stat label='Low-load median' value={b.low_load_median_tok_s+' tok/s'} sub='<2 concurrent requests'/>
<Stat label='TTFT median / p95' value={b.ttft_median_ms+' / '+b.ttft_p95_ms+' ms'} sub='time to first token'/>
<Stat label='Peak' value={b.peak_tok_s+' tok/s'} sub={'busiest 5m '+b.busiest_5m_tok_s+' tok/s'}/></div>
<div className='grid-2' style={{marginTop:12,alignItems:'start'}}>
<Card><CardHead title='Speed distribution' right={<span className='num small dim'>{b.model}</span>}/><SpeedChart/>
<div className='small dim' style={{marginTop:8}}>Only completions with ≥128 output tokens and ≥50 ms duration are counted; speed = (output − 1) / duration.</div></Card>
<Card style={{padding:0,overflow:'hidden'}}><div style={{padding:'16px 18px 4px'}}><CardHead title='Detail' right={<Badge tone='grn'>Live</Badge>}/></div>
<table className='tbl'><tbody>
{[['Sustained 1s median',b.sustained_1s_median_tok_s+' tok/s'],['≥700 tok/s share',b.ge700_pct+'%'],['≥1000 tok/s share',b.ge1000_pct+'%'],
['Output length p10 / p50 / p90',`${b.output_len.p10} / ${b.output_len.p50} / ${b.output_len.p90} tok`],['Samples (window)',b.samples+' ('+b.window+')']].map(([k,v])=>
<tr key={k}><td className='mut'>{k}</td><td className='r num' style={{fontWeight:600}}>{v}</td></tr>)}
</tbody></table></Card></div>
<Card style={{marginTop:12}}><CardHead title='Markdown export' right={<span className='small dim'>same payload as the .md endpoint</span>}/>
<pre className='num small mut' style={{whiteSpace:'pre-wrap'}}>{benchMd()}</pre></Card>
</div>}
