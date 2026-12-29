'use client';import Link from 'next/link';import {MaskedInput} from '@/components/security/Masked';import {useState} from 'react';
import {Badge,Card} from '@/components/ui/ui';
export default function P(){const[m,setM]=useState('');
return <div style={{maxWidth:420,margin:'36px auto 0'}}>
<div style={{textAlign:'center',marginBottom:20}}><h1 className='h1'>Create account</h1>
<div style={{display:'flex',gap:6,justifyContent:'center',marginTop:10}}><Badge tone='cyan'>No KYC required</Badge><Badge tone='gry'>inference_only by default</Badge></div></div>
<Card><form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);
const r=await fetch('/api/bff/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:f.get('email'),password:f.get('password'),otp:f.get('otp')})});
setM(r.ok?'Created · inference_only':'Registration failed — check the OTP');if(r.ok)location.href='/app'}}>
<div className='field'><label className='fl'>Email</label><MaskedInput name='email' type='email' required placeholder='you@example.com'/></div>
<div className='field'><label className='fl'>Password</label><MaskedInput name='password' type='password' required placeholder='••••••••'/></div>
<div className='field'><label className='fl'>Email OTP</label><MaskedInput name='otp' placeholder='6-digit code (mock: 123456)'/>
<p className='small dim' style={{marginTop:5}}>Mock mode accepts <span className='num'>123456</span>; live mode emails a real code.</p></div>
<button className='btn btn-pri' style={{width:'100%',justifyContent:'center',padding:'9px 0'}}>Create account</button>
{m&&<p className='small' style={{marginTop:10,color:m.startsWith('Created')?'var(--grn)':'var(--rose)'}}>{m}</p>}</form></Card>
<p className='small mut' style={{textAlign:'center',marginTop:16}}>Already registered? <Link href='/sign-in' style={{color:'var(--cyan)'}}>Sign in</Link></p>
</div>}
