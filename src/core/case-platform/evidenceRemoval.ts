import 'server-only';
import { createHash, createPublicKey, verify, type JsonWebKey } from 'node:crypto';

type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v && typeof v==='object' && !Array.isArray(v)?v as Row:{};
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v && typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical((v as Row)[k])])):v;
const digest=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
export const REMOVAL_CONTRACT='SFI-CASE-EVIDENCE-REMOVAL-1.0';
export type RemovalDecision='APPROVE'|'DENY';
export type RemovalProjection={evidenceRef:{id:string;version?:string|null;hash?:string|null};removedAt:string;receiptId:string;receiptHash:string;scope:'CASE_OBJECT_ONLY'};

function trustedKey(jwk:unknown){
 const k=row(jwk);
 if(k.kty!=='OKP'||k.crv!=='Ed25519'||typeof k.x!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(k.x)||'d' in k)throw new Error('SFI_REMOVAL_KEY_INVALID');
 return createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:k.x} as JsonWebKey,format:'jwk'});
}
export function publicKeyFingerprint(jwk:unknown){
 return createHash('sha256').update(trustedKey(jwk).export({type:'spki',format:'der'})).digest('hex');
}
export function approvalMaterial(request:Row,approverId:string,decision:RemovalDecision|'REJECT',justification:string,keyId:string){
 return JSON.stringify(canonical({request,approverId,decision,justification,keyId}));
}
/** No caller-provided key or shared machine signer can grant human authority.
 * Trust is supplied only by explicitly provisioned user-bound public keys. */
export function verifyRemovalApproval(input:{request:Row;approverId:string;decision:RemovalDecision;justification:string;signature:string;trust:Record<string,unknown>}){
 const {request,approverId,decision,justification,signature,trust}=input;
 if(request.contract!==REMOVAL_CONTRACT||request.scope!=='CASE_OBJECT_ONLY'||typeof request.requestedBy!=='string')throw new Error('SFI_REMOVAL_REQUEST_INVALID');
 if(request.requestedBy===approverId)throw new Error('SFI_REMOVAL_DISTINCT_APPROVER_REQUIRED');
 if(!['APPROVE','DENY'].includes(decision)||!justification.trim()||justification.length>1000)throw new Error('SFI_REMOVAL_DECISION_INVALID');
 const jwk=Object.prototype.hasOwnProperty.call(trust,approverId)?trust[approverId]:null;
 if(!jwk)throw new Error('SFI_REMOVAL_KEY_REQUIRED');
 const key=trustedKey(jwk),keyId=publicKeyFingerprint(jwk);
 for(const [id,other] of Object.entries(trust)){if(id!==approverId && publicKeyFingerprint(other)===keyId)throw new Error('SFI_REMOVAL_KEY_NOT_INDEPENDENT');}
 const signedBytes=approvalMaterial(request,approverId,decision,justification,keyId);
 if(!/^[A-Za-z0-9_-]{86}$/.test(signature)||!verify(null,Buffer.from(signedBytes,'utf8'),key,Buffer.from(signature,'base64url')))throw new Error('SFI_REMOVAL_SIGNATURE_INVALID');
 return {signedBytes,keyId,publicKey:key.export({format:'jwk'})};
}
export function configuredRemovalTrust():Record<string,unknown>{
 try{return row(JSON.parse(process.env.SFI_EVIDENCE_APPROVER_PUBLIC_KEYS_JSON??'{}'));}catch{throw new Error('SFI_REMOVAL_KEY_CONFIG_INVALID');}
}
/** Verify stored cryptographic bytes against the recorded key. This verifies
 * integrity, not independent timestamping or current identity enrollment. */
export function projectCommittedDecision(audit:Row,requestAudit:Row):{decision:RemovalDecision;removal:RemovalProjection|null}|null{
 try{
  if(audit.action!=='CASE_EVIDENCE_REMOVAL_DECIDED')return null;
  const c=row(audit.context),m=row(JSON.parse(String(c.signedBytes))),request=row(m.request);
  if(requestAudit.action!=='CASE_EVIDENCE_REMOVAL_REQUESTED'||requestAudit.id!==request.requestId||requestAudit.case_id!==audit.case_id||requestAudit.tenant_id!==audit.tenant_id||requestAudit.actor_id!==request.requestedBy||c.requestId!==requestAudit.id||JSON.stringify(canonical(requestAudit.context))!==JSON.stringify(canonical(request)))return null;
  if(request.contract!==REMOVAL_CONTRACT||request.scope!=='CASE_OBJECT_ONLY'||c.scope!=='CASE_OBJECT_ONLY'||c.contract!==REMOVAL_CONTRACT)return null;
  if((m.decision!=='APPROVE'&&m.decision!=='DENY')||c.disposition!==(m.decision==='APPROVE'?'REMOVED_FROM_CASE':'DENIED')||request.caseId!==audit.case_id||request.tenantId!==audit.tenant_id||m.approverId!==audit.actor_id||request.requestedBy===m.approverId)return null;
  if(c.keyId!==m.keyId||publicKeyFingerprint(c.publicKey)!==m.keyId||!verify(null,Buffer.from(String(c.signedBytes),'utf8'),trustedKey(c.publicKey),Buffer.from(String(c.signature),'base64url')))return null;
  const ref=row(request.evidenceRef);
  if(typeof ref.id!=='string'||typeof ref.hash!=='string'||typeof c.receiptHash!=='string'||typeof c.recordedAt!=='string'||typeof audit.id!=='string'||typeof c.receiptId!=='string'||c.receiptId!==audit.id)return null;
  // Receipt hash is bound to signed bytes, signature, id, timestamp and disposition.
  const material=[c.signedBytes,c.signature,c.receiptId,c.recordedAt,c.disposition].join('\n');
  if(digest(material)!==c.receiptHash)return null;
  const removal:RemovalProjection|null=m.decision==='APPROVE'?{evidenceRef:{id:ref.id,version:typeof ref.version==='string'?ref.version:null,hash:ref.hash},removedAt:c.recordedAt,receiptId:c.receiptId,receiptHash:c.receiptHash,scope:'CASE_OBJECT_ONLY'}:null;
  return {decision:m.decision,removal};
 }catch{return null;}
}

export function projectCommittedRemoval(audit:Row,requestAudit:Row):RemovalProjection|null{return projectCommittedDecision(audit,requestAudit)?.removal??null;}

export function verifyCaseActionApproval(input:{request:Row;approverId:string;decision:'APPROVE'|'REJECT';justification:string;signature:string;trust:Record<string,unknown>}){
 const {request,approverId,decision,justification,signature,trust}=input;
 if(request.contract!=='SFI-CASE-ACTION-DECISION-1.0'||request.approverId!==approverId||typeof request.requestedBy!=='string'||request.requestedBy===approverId)throw new Error('SFI_CASE_ACTION_DISTINCT_APPROVER_REQUIRED');
 if(!justification.trim()||justification.length>4000)throw new Error('SFI_CASE_ACTION_RATIONALE_REQUIRED');
 const jwk=Object.prototype.hasOwnProperty.call(trust,approverId)?trust[approverId]:null;
 if(!jwk)throw new Error('SFI_CASE_ACTION_KEY_REQUIRED');
 const key=trustedKey(jwk),keyId=publicKeyFingerprint(jwk);
 for(const [id,other] of Object.entries(trust)){if(id!==approverId && publicKeyFingerprint(other)===keyId)throw new Error('SFI_CASE_ACTION_KEY_NOT_INDEPENDENT');}
 const signedBytes=approvalMaterial(request,approverId,decision,justification,keyId);
 if(!/^[A-Za-z0-9_-]{86}$/.test(signature)||!verify(null,Buffer.from(signedBytes,'utf8'),key,Buffer.from(signature,'base64url')))throw new Error('SFI_CASE_ACTION_SIGNATURE_INVALID');
 return {signedBytes,keyId,publicKey:key.export({format:'jwk'})};
}
export function projectCaseActionReceipt(audit:Row,decision:Row){
 try{
  const c=row(audit.context),m=row(JSON.parse(String(c.signedBytes))),packet=row(m.request);
  if(audit.action!=='CASE_ACTION_DECISION_SIGNED'||c.contract!=='SFI-CASE-ACTION-DECISION-1.0'||audit.id!==decision.id||c.decisionId!==decision.id||audit.case_id!==decision.case_id||audit.tenant_id!==decision.tenant_id||audit.actor_id!==decision.decided_by||packet.proposalId!==decision.proposal_id||packet.caseId!==decision.case_id||packet.tenantId!==decision.tenant_id||packet.requestedBy===decision.decided_by||packet.approverId!==decision.decided_by||packet.authorityRole!==decision.authority_role||m.approverId!==decision.decided_by||m.decision!==decision.decision||m.justification!==decision.rationale||m.keyId!==c.keyId||publicKeyFingerprint(c.publicKey)!==c.keyId||!verify(null,Buffer.from(String(c.signedBytes)),trustedKey(c.publicKey),Buffer.from(String(c.signature),'base64url')))return null;
  if(digest([c.signedBytes,c.signature,c.decisionId,c.recordedAt,m.decision].join('\n'))!==c.receiptHash)return null;
  return {receiptHash:String(c.receiptHash),requesterId:String(packet.requestedBy),approverId:String(packet.approverId),recordedAt:String(c.recordedAt),contextRefs:Array.isArray(packet.contextRefs)?packet.contextRefs:[],signedBytes:String(c.signedBytes),signature:String(c.signature),publicKey:row(c.publicKey),keyId:String(c.keyId)};
 }catch{return null;}
}
