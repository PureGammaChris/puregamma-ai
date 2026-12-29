'use client';
import {useState} from 'react';
import {Check,Copy} from 'lucide-react';
export function Badge({children,tone='grn'}:any){return <span className={`badge b-${tone}`}><i/>{children}</span>}
export function Card({children,className='',style}:any){return <div className={`card ${className}`} style={style}>{children}</div>}
export function CardHead({title,right}:any){return <div className='card-h'><span className='card-t'>{title}</span>{right}</div>}
export function Stat({label,value,sub}:any){return <div className='card'><div className='stat-l'>{label}</div><div className='stat-v num' style={{marginTop:4}}>{value}</div>{sub&&<div className='small mut' style={{marginTop:2}}>{sub}</div>}</div>}
export function PageHead({eyebrow,title,desc,right}:any){return <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',gap:16,flexWrap:'wrap',marginBottom:20}}><div>{eyebrow&&<div className='eyebrow'>{eyebrow}</div>}<h1 className='h1' style={{marginTop:4}}>{title}</h1>{desc&&<p className='mut' style={{marginTop:6,maxWidth:640}}>{desc}</p>}</div>{right}</div>}
export function Code({children,title='bash'}:any){const[ok,setOk]=useState(false);return <div className='codeblock'><div className='codehead'><span className='num'>{title}</span><button className='btn btn-sm' style={{background:'transparent',borderColor:'#1E293B',color:'#94A3B8'}} onClick={()=>{navigator.clipboard.writeText(String(children));setOk(true);setTimeout(()=>setOk(false),1500)}}>{ok?<Check size={13}/>:<Copy size={13}/>}{ok?'Copied':'Copy'}</button></div><pre className='num'>{children}</pre></div>}
export function CopyBtn({value,label='Copy'}:any){const[ok,setOk]=useState(false);return <button type='button' className='btn btn-sm' onClick={()=>{navigator.clipboard.writeText(value);setOk(true);setTimeout(()=>setOk(false),1500)}}>{ok?<Check size={13}/>:<Copy size={13}/>}{ok?'Copied':label}</button>}
