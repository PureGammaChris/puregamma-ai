import Link from 'next/link';import {cookies} from 'next/headers';import {redirect} from 'next/navigation';
import {LayoutDashboard,KeyRound,Wallet,Inbox} from 'lucide-react';
const NAV=[[LayoutDashboard,'Overview','/app'],[KeyRound,'API Keys','/app/api-keys'],[Wallet,'Billing','/app/billing'],[Inbox,'Requests','/app/requests']] as const;
export default async function L({children}:any){const c=await cookies();
if(!c.get('session')&&process.env.NEXT_PUBLIC_API_MODE==='live')redirect('/sign-in');
return <div style={{display:'grid',gridTemplateColumns:'190px 1fr',gap:22,alignItems:'start'}} className='console-grid'>
<style>{`@media(max-width:760px){.console-grid{grid-template-columns:1fr!important}.console-nav{flex-direction:row!important;flex-wrap:wrap}}`}</style>
<nav className='console-nav' style={{display:'flex',flexDirection:'column',gap:3,position:'sticky',top:76}}>
<div className='stat-l' style={{padding:'0 11px 8px'}}>Console</div>
{NAV.map(([Icon,t,h])=><Link key={h} href={h} className='side-link'><Icon size={15}/>{t}</Link>)}
<div className='small dim' style={{padding:'14px 11px 0',lineHeight:1.6}}>Zero prompt retention.<br/>Platform fee $0.</div></nav>
<div style={{minWidth:0}}>{children}</div></div>}
