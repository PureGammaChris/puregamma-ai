import {Badge,Card,PageHead} from '@/components/ui/ui';
import {ShieldCheck,Trash2,KeyRound,EyeOff,Clock,FileCheck} from 'lucide-react';
const ITEMS=[
[ShieldCheck,'Zero retention — interactive','Chat and Messages request/response bodies are processed in memory and never written to disk, logs or analytics. Billing keeps only token counts, model, timing and cost.'],
[Clock,'Batch TTL — 24 hours','Batch inputs are the one exception: they are encrypted at rest, isolated per account, and hard-deleted within 24 hours of completion.'],
[KeyRound,'Scoped API keys','Keys carry scopes, model and IP allowlists, rate limits and spend caps. Only a hash is stored; the plaintext is shown once at creation. Revocation takes effect immediately.'],
[EyeOff,'Masked form inputs','Passwords, emails, OTPs, keys, redemption codes and application notes carry data-mask attributes so session-recording tools never capture them. Secrets never enter localStorage, URLs or console logs.'],
[Trash2,'No training on your data','Your prompts and completions are not used to train, fine-tune or evaluate models.'],
[FileCheck,'Auditable ledger','Every reserve, settle, top-up and adjustment is an immutable nano-USD ledger entry with an idempotency key. Balances can be reconciled to the entry.']];
export default function P(){return <div>
<PageHead eyebrow='Trust center' title='Compliance' desc='The security contract behind the relay, in plain language. If a claim here ever stops being true, this page changes first.'
right={<Badge tone='cyan'>Zero Retention</Badge>}/>
<div className='grid-2'>{ITEMS.map(([Icon,t,d]:any)=>
<Card key={t}><Icon size={18} color='var(--cyan)'/><div style={{fontWeight:650,margin:'10px 0 4px'}}>{t}</div><p className='small mut'>{d}</p></Card>)}</div>
<Card style={{marginTop:12}}><div className='card-t' style={{marginBottom:8}}>What we store, exactly</div>
<div className='overflow-x'><table className='tbl'><thead><tr><th>Data</th><th>Stored?</th><th>Retention</th></tr></thead><tbody>
{[['Prompt / completion bodies (interactive)','No','—'],['Token counts, model, latency, cost','Yes','account lifetime'],['Batch input files','Encrypted','≤24h after completion'],
['API key plaintext','No — hash only','—'],['Email + password hash (Argon2id)','Yes','until account deletion'],['Ledger entries','Yes, immutable','account lifetime']].map(([a,b,c])=>
<tr key={a}><td>{a}</td><td>{b.startsWith('No')?<Badge tone='cyan'>{b}</Badge>:<Badge tone='gry'>{b}</Badge>}</td><td className='mut'>{c}</td></tr>)}
</tbody></table></div></Card>
</div>}
