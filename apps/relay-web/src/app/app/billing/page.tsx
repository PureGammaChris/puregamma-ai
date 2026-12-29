'use client';import {useEffect,useState} from 'react';
import {MaskedInput,SensitiveValue} from '@/components/security/Masked';
import {formatUSD} from '@/lib/money';
import {Badge,Card,CardHead,PageHead,Stat} from '@/components/ui/ui';
import {Gift,RefreshCw} from 'lucide-react';
export default function P(){const[d,setD]=useState<any>(null);const[type,setType]=useState('all');const[msg,setMsg]=useState('');
const load=()=>fetch('/api/bff/billing').then(r=>r.json()).then(setD);
useEffect(()=>{load()},[]);
if(!d)return <p className='mut'>Loading billing…</p>;
const total=(BigInt(d.balance)+BigInt(d.reserved)).toString();
const rows=d.ledger.filter((l:any)=>type==='all'||l.entry_type===type);
const topup=async(amount:string,tx:string)=>{await fetch('/api/bff/billing/topup-mock',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({amount_usd:amount,tx})});setMsg('Webhook confirmed — ledger updated (replaying the same tx id will not double-credit).');load()};
return <div>
<PageHead eyebrow='Console' title='Billing' desc='Nano-USD integer accounting on an immutable ledger. Zero platform fee.'
right={<Badge tone='cyan'>Zero platform fee</Badge>}/>
<div className='grid-kpi' style={{gridTemplateColumns:'repeat(3,1fr)'}}>
<Stat label='Available balance' value={formatUSD(d.balance)} sub='spendable now'/>
<Stat label='Reserved' value={formatUSD(d.reserved)} sub='streaming pre-freeze'/>
<Stat label='Total balance' value={formatUSD(total)} sub='available + reserved'/></div>
{msg&&<div className='card small' style={{marginTop:12,padding:'11px 14px',color:'var(--grn)'}}>{msg}</div>}
<div className='grid-2' style={{marginTop:12,alignItems:'start'}}>
<Card><CardHead title='Crypto top-up' right={<Badge tone='amb'>MOCK / SANDBOX</Badge>}/>
<p className='small mut' style={{marginBottom:12}}>Sandbox only — no real chain payment is taken. The button simulates an HMAC-signed webhook confirming the order; replaying the same transaction id is idempotent.</p>
<div style={{display:'flex',gap:8,marginBottom:12}}>{['5','25','100'].map(a=>
<button key={a} className='btn' onClick={()=>topup(a,'mock-tx-'+Date.now())}>${a}</button>)}</div>
<form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);topup(String(f.get('amount')),String(f.get('tx')))}}>
<div className='grid-2'>
<div className='field'><label className='fl'>Custom amount (USD)</label><MaskedInput name='amount' defaultValue='25'/></div>
<div className='field'><label className='fl'>Mock tx id</label><MaskedInput name='tx' defaultValue='mock-tx-1'/></div></div>
<div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
<button className='btn btn-pri'>Simulate Webhook Confirm</button>
<button type='button' className='btn' onClick={()=>topup('25','mock-tx-1')}><RefreshCw size={13}/>Replay same tx id</button></div></form></Card>
<div style={{display:'grid',gap:12}}>
<Card><CardHead title='Redeem code'/>
<form style={{display:'flex',gap:8}} onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);
await fetch('/api/bff/billing/redeem',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:f.get('code')})});setMsg('Redemption processed — check the ledger.');load()}}>
<MaskedInput name='code' placeholder='PG-XXXX-XXXX'/><button className='btn btn-pri'>Redeem</button></form></Card>
<Card><CardHead title='Referral' right={<Gift size={15} color='var(--cyan)'/>}/>
<p className='small mut' style={{marginBottom:10}}>Friends who top up with your code credit both accounts (<span className='num'>referral_bonus</span>).</p>
<SensitiveValue value='PG-REF-MOCK'/></Card></div></div>
<Card style={{marginTop:12,padding:0,overflow:'hidden'}}>
<div style={{padding:'16px 18px 4px'}}><CardHead title='Ledger (immutable)' right={
<select value={type} onChange={e=>setType(e.target.value)} style={{width:'auto',padding:'5px 9px'}}>
<option value='all'>all types</option>{['topup','usage_charge','reserve_adjust','batch_charge','redeem','referral_bonus','admin_adjust'].map(t=><option key={t}>{t}</option>)}</select>}/></div>
<div className='overflow-x'><table className='tbl'><thead><tr><th>Time</th><th>Type</th><th className='r'>Amount</th><th className='r'>Balance after</th><th>Request / idempotency</th></tr></thead><tbody>
{rows.map((l:any)=><tr key={l.id}><td className='num dim'>{String(l.created_at).slice(0,19).replace('T',' ')}</td>
<td><Badge tone='gry'>{l.entry_type}</Badge></td>
<td className='r num' style={{fontWeight:600,color:BigInt(l.amount_nano_usd)>=0n?'var(--grn)':'var(--mut)'}}>{formatUSD(l.amount_nano_usd)}</td>
<td className='r num'>{formatUSD(l.balance_after_nano_usd)}</td>
<td className='num dim'>{String(l.request_id||'').slice(0,18)}</td></tr>)}
{rows.length===0&&<tr><td colSpan={5} className='mut' style={{textAlign:'center',padding:20}}>No entries of this type yet.</td></tr>}
</tbody></table></div></Card>
</div>}
