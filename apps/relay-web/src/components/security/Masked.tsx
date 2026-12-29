'use client';import {useState} from 'react';import {Eye,EyeOff,Copy,Check} from 'lucide-react';
const mask={'data-mask':'true','data-sensitive':'true','data-rr-block':'true','data-ph-no-capture':'true',autoComplete:'off',spellCheck:false} as const;
export function MaskedInput(p:any){return <input {...mask} {...p}/>}
export function MaskedTextarea(p:any){return <textarea {...mask} {...p}/>}
export function SensitiveValue({value}:{value:string}){const[show,setShow]=useState(false);const[ok,setOk]=useState(false);
return <span style={{display:'inline-flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
<code className='num' data-mask='true' data-sensitive='true' data-rr-block='true' data-ph-no-capture='true'
style={{background:'var(--panel2)',border:'1px solid var(--line)',borderRadius:6,padding:'4px 9px',fontSize:12.5,wordBreak:'break-all'}}>{show?value:'••••••••••••'}</code>
<button type='button' className='btn btn-sm' onClick={()=>setShow(!show)}>{show?<EyeOff size={13}/>:<Eye size={13}/>}{show?'Hide':'Show'}</button>
<button type='button' className='btn btn-sm' onClick={()=>{navigator.clipboard.writeText(value);setOk(true);setTimeout(()=>setOk(false),1500)}}>{ok?<Check size={13}/>:<Copy size={13}/>}{ok?'Copied':'Copy'}</button></span>}
