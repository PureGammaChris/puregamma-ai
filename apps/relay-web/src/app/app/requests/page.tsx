'use client';import {MaskedTextarea,MaskedInput} from '@/components/security/Masked';import {useState} from 'react';
import {MODELS} from '@/lib/constants';import {formatUSD4,realCostNano} from '@/lib/money';
import {Badge,Card,CardHead,PageHead} from '@/components/ui/ui';
export default function P(){const[m,setM]=useState('');const[tab,setTab]=useState('model');
const submit=async(e:any,type:string)=>{e.preventDefault();const f=new FormData(e.currentTarget);
const r=await fetch('/api/bff/requests',{method:'POST',headers:{'content-type':'application/json'},
body:JSON.stringify({type,model:f.get('model'),gpu_hours:Number(f.get('gpu_hours')||0),gpu_type:f.get('gpu_type'),region:f.get('region'),purpose:f.get('purpose')})});
setM(r.ok?'Submitted — we review and unlock per account.':'Rejected: check the form (Spot GPU needs ≥500 GPU-hr).')};
const onReq=MODELS.filter(x=>x.availability==='on_request');
return <div>
<PageHead eyebrow='Console' title='Requests' desc='Unlock on-request models, or inquire about reserved Spot GPU capacity.'/>
<div className='tabs' style={{marginBottom:14}}>
<button className={'tab'+(tab==='model'?' on':'')} onClick={()=>setTab('model')}>Model Access</button>
<button className={'tab'+(tab==='gpu'?' on':'')} onClick={()=>setTab('gpu')}>Spot GPU Inquiry</button></div>
{m&&<div className='card small' style={{marginBottom:12,padding:'11px 14px',color:m.startsWith('Submitted')?'var(--grn)':'var(--rose)'}}>{m}</div>}
{tab==='model'?<Card><CardHead title='Request model access' right={<Badge tone='amb'>On request</Badge>}/>
<div className='grid-2' style={{marginBottom:14}}>{onReq.map(x=>
<div key={x.id} className='card' style={{background:'var(--panel2)'}}><div style={{fontWeight:650}}>{x.name}</div>
<div className='num small dim'>{x.id}</div>
<div className='num small' style={{marginTop:6}}>Real Cost {formatUSD4(realCostNano(BigInt(x.input),BigInt(x.cached),BigInt(x.output)))} / 1M</div></div>)}</div>
<form onSubmit={e=>submit(e,'model_access')}>
<div className='field'><label className='fl'>Model</label>
<select name='model'>{onReq.map(x=><option key={x.id} value={x.id}>{x.id}</option>)}</select></div>
<div className='field'><label className='fl'>Expected monthly usage & purpose</label>
<MaskedTextarea name='purpose' rows={4} placeholder='e.g. ~200M tokens/mo, coding agent evals'/></div>
<button className='btn btn-pri'>Submit request</button></form></Card>
:<Card><CardHead title='Spot GPU inquiry' right={<Badge tone='gry'>≥500 GPU-hr</Badge>}/>
<p className='small mut' style={{marginBottom:14}}>Reserved capacity for sustained workloads. Minimum commitment 500 GPU-hours; pricing follows spot availability in the chosen region.</p>
<form onSubmit={e=>submit(e,'spot_gpu_inquiry')}>
<div className='grid-3'>
<div className='field'><label className='fl'>GPU type</label><select name='gpu_type'><option>H100 SXM 80GB</option><option>H200</option></select></div>
<div className='field'><label className='fl'>GPU-hours (≥500)</label><MaskedInput name='gpu_hours' type='number' min='500' defaultValue='500'/></div>
<div className='field'><label className='fl'>Region</label><MaskedInput name='region' defaultValue='us'/></div></div>
<div className='field'><label className='fl'>Workload description</label>
<MaskedTextarea name='purpose' rows={4} placeholder='model, precision, throughput target, start window'/></div>
<button className='btn btn-pri'>Submit inquiry</button></form></Card>}
</div>}
