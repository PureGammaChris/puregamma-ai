import {json,live,proxy} from '@/lib/bff';import {store} from '@/lib/mock-store';
export async function GET(req:Request){return live()?proxy('/api/keys',req):json({keys:store.keys})}
export async function POST(req:Request){if(live())return proxy('/api/keys',req);const b=await req.json();const id='k'+Date.now();const k={id,name:b.name,key_prefix:'pg-live-'+id,scopes:b.scopes,allowed_models:[],allowed_ips:b.allowed_ips||[],revoked_at:null};store.keys.push(k as any);return json({key:k,plaintext_key:'pg-live-'+id+'-secret-once'})}
