import 'server-only';
import { createHash } from 'node:crypto';
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
export type SourceVerification={receiptId:string;sourceRef:{id:string;version:string|null;hash:string};auditorId:string;checkedAt:string;observedHash:string;byteCount:number;result:'MATCH'|'MISMATCH';receiptHash:string};
export const sourceVerificationHash=(r:Omit<SourceVerification,'receiptHash'>)=>createHash('sha256').update([r.receiptId,r.sourceRef.id,r.sourceRef.version??'',r.sourceRef.hash,r.auditorId,r.checkedAt,r.observedHash,r.byteCount,r.result].join('\n')).digest('hex');
export function projectSourceVerification(a:Row):SourceVerification|null{
 const c=row(a.context),ref=row(c.sourceRef);
 if(a.action!=='CASE_SOURCE_BYTES_VERIFIED'||c.contract!=='SFI-CASE-SOURCE-VERIFICATION-1.0'||c.receiptId!==a.id||c.auditorId!==a.actor_id||typeof ref.id!=='string'||typeof ref.hash!=='string'||!/^[a-f0-9]{64}$/.test(ref.hash)||typeof c.observedHash!=='string'||!/^[a-f0-9]{64}$/.test(c.observedHash)||typeof c.checkedAt!=='string'||typeof c.byteCount!=='number'||!Number.isSafeInteger(c.byteCount)||c.byteCount<1||c.result!==(ref.hash===c.observedHash?'MATCH':'MISMATCH')||typeof c.receiptHash!=='string')return null;
 const v={receiptId:String(a.id),sourceRef:{id:ref.id,version:typeof ref.version==='string'?ref.version:null,hash:ref.hash},auditorId:String(a.actor_id),checkedAt:c.checkedAt,observedHash:c.observedHash,byteCount:c.byteCount,result:c.result as SourceVerification['result']};
 return sourceVerificationHash(v)===c.receiptHash?{...v,receiptHash:c.receiptHash}:null;
}
