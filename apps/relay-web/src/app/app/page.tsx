import Link from 'next/link';
import {store,benchmarks} from '@/lib/mock-store';import {formatUSD} from '@/lib/money';
import {Badge,Card,CardHead,PageHead,Stat} from '@/components/ui/ui';
import {KeyRound,Wallet,Inbox,ArrowRight} from 'lucide-react';
export default function P(){return <div>
<PageHead eyebrow='Console' title='Overview' right={<Badge tone='gry'>{store.tier}</Badge>}
desc='Balance, tier and the three things you will actually do here.'/>
<div className='grid-kpi'>
<Stat label='Available balance' value={formatUSD(store.balance)} sub='spendable now'/>
<Stat label='Reserved' value={formatUSD(store.reserved)} sub='streaming pre-freeze'/>
<Stat label='Platform fee' value='$0' sub='per-token only'/>
<Stat label='Median speed' value={benchmarks.median_tok_s+' tok/s'} sub={'TTFT p95 '+benchmarks.ttft_p95_ms+' ms'}/></div>
<div className='grid-3' style={{marginTop:12}}>
{([[KeyRound,'API Keys','Scoped keys with model/IP allowlists and spend caps.','/app/api-keys'],
[Wallet,'Billing','Top up, redeem codes, immutable nano-USD ledger.','/app/billing'],
[Inbox,'Requests','Unlock on-request models or ask about Spot GPU.','/app/requests']] as any).map(([Icon,t,d,h]:any)=>
<Link key={h} href={h}><Card style={{height:'100%'}}><Icon size={18} color='var(--cyan)'/>
<div style={{fontWeight:650,margin:'10px 0 4px',display:'flex',alignItems:'center',gap:6}}>{t}<ArrowRight size={14} className='dim'/></div>
<p className='small mut'>{d}</p></Card></Link>)}</div>
<Card style={{marginTop:12,padding:0,overflow:'hidden'}}><div style={{padding:'16px 18px 4px'}}><CardHead title='Recent ledger' right={<Link href='/app/billing' className='small' style={{color:'var(--cyan)'}}>Full ledger</Link>}/></div>
<table className='tbl'><thead><tr><th>Time</th><th>Type</th><th className='r'>Amount</th><th className='r'>Balance after</th></tr></thead><tbody>
{store.ledger.map(l=><tr key={l.id}><td className='num dim'>{l.created_at.slice(0,19).replace('T',' ')}</td>
<td><Badge tone='gry'>{l.entry_type}</Badge></td>
<td className='r num' style={{color:BigInt(l.amount_nano_usd)>=0n?'var(--grn)':'var(--mut)'}}>{formatUSD(l.amount_nano_usd)}</td>
<td className='r num'>{formatUSD(l.balance_after_nano_usd)}</td></tr>)}</tbody></table></Card>
</div>}
