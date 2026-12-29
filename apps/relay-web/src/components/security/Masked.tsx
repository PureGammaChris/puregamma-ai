'use client';import {useState} from 'react';
const mask={'data-mask':'true','data-sensitive':'true','data-rr-block':'true','data-ph-no-capture':'true',autoComplete:'off',spellCheck:false} as const;
export function MaskedInput(p:any){return <input {...mask} {...p}/>}
export function MaskedTextarea(p:any){return <textarea {...mask} {...p}/>}
export function SensitiveValue({value}:{value:string}){const[show,setShow]=useState(false);return <span className='num' data-mask='true' data-sensitive='true'>{show?value:'••••••••'} <button type='button' onClick={()=>setShow(!show)}>{show?'Hide':'Show'}</button> <button type='button' onClick={()=>navigator.clipboard.writeText(value)}>Copy</button></span>}
