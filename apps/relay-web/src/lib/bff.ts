import {NextResponse} from 'next/server';
export const live=()=>process.env.NEXT_PUBLIC_API_MODE==='live';
export async function proxy(path:string,req:Request){const r=await fetch((process.env.GO_RELAY_INTERNAL_URL||'http://localhost:8080')+path,{method:req.method,headers:{'content-type':'application/json'},body:req.method==='GET'?undefined:await req.text()});return new NextResponse(await r.text(),{status:r.status,headers:{'content-type':r.headers.get('content-type')||'application/json'}})}
export const json=(d:any,s=200)=>NextResponse.json(d,{status:s});
