'use client';import Link from 'next/link';import {useEffect,useState} from 'react';
import {MaskedInput,SensitiveValue} from '@/components/security/Masked';
import {SCOPES,MODELS} from '@/lib/constants';import {formatUSD} from '@/lib/money';
import {Badge,Card,CardHead,PageHead} from '@/components/ui/ui';
import {Plus,ShieldAlert,X} from 'lucide-react';
export default function P(){const[keys,setKeys]=useState<any[]>([]);const[plain,setPlain]=useState('');const[msg,setMsg]=useState('');
const load=()=>fetch('/api/bff/keys').then(r=>r.json()).then(d=>setKeys(d.keys||[]));
useEffect(()=>{load()},[]);
const revoke=async(id:string)=>{if(!confirm('Revoke this key? It stops working immediately.'))return;
await fetch('/api/bff/keys/'+id,{method:'DELETE'});setMsg('Key revoked — broadcast invalidation sent.');load()};
return <div>
<PageHead eyebrow='Console' title='API Keys' desc='Scoped, capped, revocable. Only a hash is stored — plaintext is shown once at creation.'/>
{msg&&<div className='card small' style={{marginBottom:12,padding:'11px 14px',color:'var(--grn)'}}>{msg}</div>}
<Card style={{padding:0,overflow:'hidden',marginBottom:12}}>
<div style={{padding:'16px 18px 4px'}}><CardHead title={'Your keys ('+keys.length+')'}/></div>
<div className='overflow-x'><table className='tbl'><thead><tr><th>Name</th><th>Prefix</th><th>Scopes</th><th>Limits</th><th style={{minWidth:150}}>Quota used</th><th>Status</th><th></th></tr></thead><tbody>
{keys.map(k=>{const dead=!!k.revoked_at;const pct=k.quota_nano_usd?Number(BigInt(k.used_nano_usd||'0')*100n/BigInt(k.quota_nano_usd)):0;
return <tr key={k.id} style={dead?{opacity:.45}:undefined}>
<td style={{fontWeight:600}}>{k.name}{k.allowed_ips?.length>0&&<div className='num small dim'>{k.allowed_ips.join(', ')}</div>}</td>
<td className='num'>{k.key_prefix}…</td>
<td><div style={{display:'flex',gap:4,flexWrap:'wrap'}}>{(k.scopes||[]).map((s:string)=><Badge key={s} tone='gry'>{s}</Badge>)}</div></td>
<td className='num small mut'>{k.rpm_limit?k.rpm_limit+' rpm':'—'}{k.max_concurrency?' · '+k.max_concurrency+' conc':''}</td>
<td><div className='num small'>{formatUSD(k.used_nano_usd||'0')} / {k.quota_nano_usd?formatUSD(k.quota_nano_usd):'∞'}</div>
<div className='bar' style={{marginTop:5}}><i style={{width:Math.min(100,pct)+'%'}}/></div></td>
<td>{dead?<Badge tone='rose'>Revoked</Badge>:<Badge tone='grn'>Active</Badge>}</td>
<td className='r'>{!dead&&<button className='btn btn-sm btn-danger' onClick={()=>revoke(k.id)}>Revoke</button>}</td></tr>})}
{keys.length===0&&<tr><td colSpan={7} className='mut' style={{textAlign:'center',padding:22}}>No keys yet — create your first below.</td></tr>}
</tbody></table></div></Card>
<Card><CardHead title='Create key' right={<span className='small dim'>all fields masked in recordings</span>}/>
<form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);
const r=await fetch('/api/bff/keys',{method:'POST',headers:{'content-type':'application/json'},
body:JSON.stringify({name:f.get('name'),scopes:f.getAll('scopes'),allowed_ips:String(f.get('ips')||'').split(',').map(s=>s.trim()).filter(Boolean)})});
const d=await r.json();setPlain(d.plaintext_key||'');load()}}>
<div className='grid-2'>
<div className='field'><label className='fl'>Name</label><MaskedInput name='name' required placeholder='e.g. claude-code-laptop'/></div>
<div className='field'><label className='fl'>Allowed IPs / CIDR (comma-separated, optional)</label><MaskedInput name='ips' placeholder='203.0.113.0/24, 198.51.100.7'/></div></div>
<label className='fl'>Scopes</label>
<div style={{display:'flex',gap:14,flexWrap:'wrap',marginBottom:12}}>{SCOPES.map(s=>
<label key={s} className='small' style={{display:'flex',gap:6,alignItems:'center'}}><input type='checkbox' name='scopes' value={s} defaultChecked={s==='inference:write'}/><span className='num'>{s}</span></label>)}</div>
<p className='small dim' style={{marginBottom:14}}>Models: {MODELS.filter(m=>m.availability==='live').map(m=>m.id).join(', ')} live · on-request models need an approved <Link href='/app/requests' style={{color:'var(--cyan)'}}>request</Link> first.</p>
<button className='btn btn-pri'><Plus size={14}/>Create key</button></form></Card>
{plain&&<div style={{position:'fixed',inset:0,background:'rgba(2,6,16,.72)',display:'grid',placeItems:'center',zIndex:80,padding:16}}>
<Card style={{maxWidth:520,width:'100%'}}>
<div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><span className='h2'>Your new API key</span>
<button className='btn btn-sm' onClick={()=>setPlain('')} aria-label='Close'><X size={14}/></button></div>
<div style={{display:'flex',gap:9,margin:'14px 0',alignItems:'flex-start'}}><ShieldAlert size={16} color='var(--amb)' style={{flexShrink:0,marginTop:1}}/>
<p className='small mut'>Copy it now. <b style={{color:'var(--tx)'}}>Closing this dialog hides it forever</b> — only a hash is stored server-side.</p></div>
<SensitiveValue value={plain}/>
<div style={{marginTop:18,textAlign:'right'}}><button className='btn btn-pri' onClick={()=>setPlain('')}>Done, close</button></div>
</Card></div>}
</div>}
