'use client';
import Link from 'next/link';import {usePathname} from 'next/navigation';import {useEffect,useState} from 'react';
import {Zap,Menu,X,Sun,Moon,ShieldCheck} from 'lucide-react';
const NAV=[['Models','/#models'],['Benchmarks','/benchmarks'],['Leaderboard','/leaderboard'],['Status','/status'],['Compliance','/compliance'],['Docs','/docs']];
export function TopNav(){const p=usePathname();const[open,setOpen]=useState(false);const[light,setLight]=useState(false);
useEffect(()=>{const t=localStorage.getItem('pg-theme');if(t==='light'){document.documentElement.classList.add('light');setLight(true)}},[]);
const toggle=()=>{const n=!light;setLight(n);document.documentElement.classList.toggle('light',n);localStorage.setItem('pg-theme',n?'light':'dark')};
return <header style={{position:'sticky',top:0,zIndex:50,background:'color-mix(in srgb,var(--bg) 88%,transparent)',backdropFilter:'blur(10px)',borderBottom:'1px solid var(--line)'}}>
<div className='wrap' style={{display:'flex',alignItems:'center',gap:8,height:56}}>
<Link href='/' style={{display:'flex',alignItems:'center',gap:9,fontWeight:700,letterSpacing:'-.01em',marginRight:14}}>
<span style={{width:26,height:26,borderRadius:7,background:'linear-gradient(135deg,#06B6D4,#10B981)',display:'grid',placeItems:'center',color:'#04121A'}}><Zap size={15} strokeWidth={2.6}/></span>
PureGamma <span className='mut' style={{fontWeight:550}}>Relay</span></Link>
<nav className='hide-m' style={{display:'flex',gap:2}}>{NAV.map(([t,h])=><Link key={h} href={h} className={'navlink'+(p===h?' on':'')}>{t}</Link>)}</nav>
<span style={{flex:1}}/>
<span className='hide-m badge b-grn'><i/>All systems operational</span>
<button className='btn btn-sm' onClick={toggle} aria-label='Toggle theme' style={{padding:'6px 8px'}}>{light?<Moon size={14}/>:<Sun size={14}/>}</button>
<Link href='/sign-in' className='navlink hide-m' style={{whiteSpace:'nowrap'}}>Sign in</Link>
<Link href='/create-account' className='btn btn-sm hide-m'>Create account</Link>
<Link href='/app' className='btn btn-sm btn-pri'>Console</Link>
<button className='btn btn-sm' style={{padding:'6px 8px'}} onClick={()=>setOpen(!open)} aria-label='Menu'>{open?<X size={15}/>:<Menu size={15}/>}</button>
</div>
{open&&<nav className='wrap' style={{paddingBottom:14,display:'grid',gap:2}}>{[...NAV,['Sign in','/sign-in'],['Create account','/create-account']].map(([t,h])=><Link key={h} href={h} className='side-link' onClick={()=>setOpen(false)}>{t}</Link>)}</nav>}
</header>}
export function Footer(){return <footer style={{borderTop:'1px solid var(--line)',marginTop:64}}>
<div className='wrap' style={{padding:'36px 20px 28px',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:28}}>
<div><div style={{fontWeight:700,marginBottom:8}}>PureGamma Relay</div><p className='small mut' style={{maxWidth:260}}>Open-weight LLM inference over OpenAI- and Anthropic-compatible APIs. Zero prompt retention.</p>
<div style={{display:'flex',gap:6,marginTop:12,flexWrap:'wrap'}}><span className='badge b-cyan'><ShieldCheck size={11}/>Zero Retention</span><span className='badge b-gry'>Platform fee $0</span></div></div>
{([['Product',[['Models','/#models'],['Benchmarks','/benchmarks'],['Leaderboard','/leaderboard'],['Status','/status']]],
['Trust',[['Compliance','/compliance'],['Zero retention','/compliance'],['Scoped keys','/app/api-keys'],['Batch TTL','/compliance']]],
['Developers',[['Docs','/docs'],['Console','/app'],['API Keys','/app/api-keys'],['Billing','/app/billing']]]] as any).map(([h,ls]:any)=>
<div key={h}><div className='stat-l' style={{marginBottom:10}}>{h}</div><div style={{display:'grid',gap:7}}>{ls.map(([t,href]:any)=><Link key={t} href={href} className='small mut'>{t}</Link>)}</div></div>)}
</div>
<div style={{borderTop:'1px solid var(--line)'}}><div className='wrap small dim' style={{padding:'14px 20px',display:'flex',justifyContent:'space-between',flexWrap:'wrap',gap:8}}>
<span className='num'>api.puregamma.ai</span><span>Interactive requests are not stored. Form inputs masked in session recordings.</span></div></div>
</footer>}
