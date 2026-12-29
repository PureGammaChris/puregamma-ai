'use client';import Link from 'next/link';import {MaskedInput} from '@/components/security/Masked';import {useState} from 'react';
import {Badge,Card} from '@/components/ui/ui';import {ShieldAlert} from 'lucide-react';
export default function P(){const[m,setM]=useState('');
return <div style={{maxWidth:420,margin:'36px auto 0'}}>
<div style={{textAlign:'center',marginBottom:20}}><h1 className='h1'>Sign in</h1><p className='mut small' style={{marginTop:6}}>Session is stored in an HttpOnly cookie — never in browser storage.</p></div>
<div className='card' style={{display:'flex',gap:9,alignItems:'flex-start',marginBottom:12,padding:'12px 14px'}}>
<ShieldAlert size={16} color='var(--amb)' style={{flexShrink:0,marginTop:1}}/>
<p className='small mut'>New-device sign-ins trigger a security alert showing only IP prefix, region and time.</p></div>
<Card><form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);
const r=await fetch('/api/bff/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:f.get('email'),password:f.get('password')})});
setM(r.ok?'Signed in':'Sign-in failed — check email and password');if(r.ok)location.href='/app'}}>
<div className='field'><label className='fl'>Email</label><MaskedInput name='email' type='email' required placeholder='you@example.com'/></div>
<div className='field'><label className='fl'>Password</label><MaskedInput name='password' type='password' required placeholder='••••••••'/></div>
<button className='btn btn-pri' style={{width:'100%',justifyContent:'center',padding:'9px 0'}}>Sign in</button>
{m&&<p className='small' style={{marginTop:10,color:m==='Signed in'?'var(--grn)':'var(--rose)'}}>{m}</p>}</form></Card>
<p className='small mut' style={{textAlign:'center',marginTop:16}}>No account yet? <Link href='/create-account' style={{color:'var(--cyan)'}}>Create one</Link> — no KYC required.</p>
</div>}
