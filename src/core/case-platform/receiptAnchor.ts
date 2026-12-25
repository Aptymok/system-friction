import 'server-only';
import {createHash} from 'node:crypto';
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
export const ANCHOR_FILE='sfi-receipt-sha256.txt';
export type ReceiptAnchor={receiptId:string;receiptHash:string;recordId:string;doi:string;recordCreatedAt:string;fileSha256:string;verifiedAt:string;actorId:string;anchorId:string;anchorHash:string};
export function parsePublicCommitment(record:unknown,recordId:string,bytes:Uint8Array,expectedHash:string){
 const r=row(record),m=row(r.metadata);
 if(String(r.id)!==recordId||r.status!=='published'||m.access_right!=='open'||typeof r.doi!=='string'||!/^10\.5281\/zenodo\.\d+$/.test(r.doi)||typeof r.created!=='string'||!Number.isFinite(Date.parse(r.created)))throw new Error('SFI_ANCHOR_PUBLIC_RECORD_INVALID');
 const files=Array.isArray(r.files)?r.files.map(row):[];
 const f=files.find(x=>x.key===ANCHOR_FILE);
 if(!f||typeof f.checksum!=='string'||f.checksum!=='md5:'+createHash('md5').update(bytes).digest('hex')||f.size!==bytes.length||bytes.length>1000||!/^[a-f0-9]{64}$/.test(expectedHash)||Buffer.from(bytes).toString('utf8').trim()!==expectedHash)throw new Error('SFI_ANCHOR_COMMITMENT_MISMATCH');
 return {recordId,doi:r.doi,recordCreatedAt:r.created,fileSha256:createHash('sha256').update(bytes).digest('hex')};
}
async function readBounded(response:Response,max:number){
 if(!response.ok||!response.body)throw new Error('SFI_ANCHOR_RETRIEVAL_FAILED');
 const reader=response.body.getReader();let total=0;const chunks:Uint8Array[]=[];
 try{while(true){const next=await reader.read();if(next.done)break;total+=next.value.length;if(total>max){await reader.cancel();throw new Error('SFI_ANCHOR_RESPONSE_TOO_LARGE');}chunks.push(next.value);}}
 finally{reader.releaseLock();}
 return Buffer.concat(chunks);
}
export async function observeZenodoCommitment(recordId:string,expectedHash:string){
 if(!/^\d{1,18}$/.test(recordId))throw new Error('SFI_ANCHOR_RECORD_ID_INVALID');
 // Only the user-specified public record ID goes to a fixed provider;
 // no tenant data, secret, hash or arbitrary URL is sent.
 const base='https://zenodo.org/api/records/'+recordId;
 const options={redirect:'error' as const,cache:'no-store' as const,signal:AbortSignal.timeout(10000)};
 const metadata=JSON.parse((await readBounded(await fetch(base,options),500000)).toString('utf8'));
 const file=await readBounded(await fetch(base+'/files/'+ANCHOR_FILE+'/content',options),1000);
 return parsePublicCommitment(metadata,recordId,file,expectedHash);
}
export function projectReceiptAnchor(a:Row):ReceiptAnchor|null{
 const c=row(a.context);
 if(a.action!=='CASE_RECEIPT_ANCHOR_OBSERVED'||c.anchorId!==a.id||c.actorId!==a.actor_id||c.contract!=='SFI-CASE-RECEIPT-ANCHOR-1.0')return null;
 const fields=['receiptId','receiptHash','recordId','doi','recordCreatedAt','fileSha256','verifiedAt','actorId','anchorId'] as const;
 if(fields.some(k=>typeof c[k]!=='string'))return null;
 const hash=createHash('sha256').update(fields.map(k=>c[k]).join('\n')).digest('hex');
 return c.anchorHash===hash?c as unknown as ReceiptAnchor:null;
}
