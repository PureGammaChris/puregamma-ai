export const NANO=1000000000n;
export function parseNano(v:string|bigint|number):bigint{return typeof v==='bigint'?v:BigInt(v)}
export function formatUSD(v:string|bigint):string{const n=parseNano(v);const neg=n<0n;const a=neg?-n:n;const d=a/NANO;const c=(a%NANO)/10000000n;return `${neg?'-':''}$${d}.${c.toString().padStart(2,'0')}`}
export function usdToNano(s:string):bigint{const m=/^(-?)(\d+)(?:\.(\d{1,9}))?$/.exec(s.trim());if(!m)throw new Error('invalid amount');const v=BigInt(m[2])*NANO+BigInt((m[3]||'').padEnd(9,'0'));return m[1]?-v:v}
export function realCostNano(input:bigint,cached:bigint,output:bigint):bigint{return (input*41n+cached*952n+output*72n)/10000n}
export function formatUSD4(v:string|bigint):string{const n=parseNano(v);const neg=n<0n;const a=neg?-n:n;const d=a/NANO;const f=((a%NANO)/100000n).toString().padStart(4,'0');return `${neg?'-':''}$${d}.${f}`}
