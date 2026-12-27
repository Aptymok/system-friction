import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { hasVerifiedEmail } from '@/root/system/access/founderAuthority';
import { caseSourceStoragePrefix, normalizeCaseSourceContentType,
  normalizeCaseSourceType, normalizeOptionalContentHash, safeCaseSourceFilename, SFI_CASE_SOURCE_BUCKET } from './directUpload';
import { objectFromRow, readOperationalCase, type OperationalCaseObject } from './repository';
import { recordCanonicalCaseObjectAtomic } from './canonicalCaseObjectWriter';
import { readCaseAuthorityRole } from './integrity';
import { normalizeTemporalFact } from './temporalProvenance';
import type { SfiCanonicalRef } from '@/core/contracts/sfi';
import { projectSourceVerification, type SourceVerification } from './sourceVerification';

const MAX_BYTES=2_000_000; // Existing receipt RPC bound, not a new storage limit.
const text=(x:unknown)=>typeof x==='string'?x.trim():'';
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');

export function prepareEpisodeSource(body:Record<string,unknown>){
  const encoded=body.contentBase64;
  if(typeof encoded!=='string'||!encoded||encoded.length>4*Math.ceil(MAX_BYTES/3)||
     !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded))
    throw new Error('SFI_EPISODE_SOURCE_BYTES_INVALID');
  const bytes=Buffer.from(encoded,'base64');
  if(!bytes.length||bytes.length>MAX_BYTES||bytes.toString('base64')!==encoded)throw new Error('SFI_EPISODE_SOURCE_BYTES_INVALID');
  const hash=digest(bytes),declared=normalizeOptionalContentHash(body.contentHash);
  if(declared&&hash!==declared)throw new Error('SFI_EPISODE_SOURCE_HASH_MISMATCH');
  const originRef=text(body.originRef), sourceType=text(body.sourceType), filename=text(body.filename);
  if(!originRef||originRef.length>2000||!sourceType||!filename)throw new Error('SFI_EPISODE_SOURCE_PROVENANCE_REQUIRED');
  if(body.relatedGapCodes!==undefined&&!Array.isArray(body.relatedGapCodes))throw new Error('SFI_EPISODE_SOURCE_GAP_REFS_INVALID');
  const relatedGapCodes=Array.isArray(body.relatedGapCodes)?body.relatedGapCodes:[];
  if(relatedGapCodes.length>30||relatedGapCodes.some(v=>typeof v!=='string'||!v.trim()||v.length>500))
    throw new Error('SFI_EPISODE_SOURCE_GAP_REFS_INVALID');
  const claimedEventAt=normalizeTemporalFact(body.claimedEventAt);
  if(body.claimedEventAt!==undefined&&body.claimedEventAt!==null&&!claimedEventAt)throw new Error('SFI_EPISODE_SOURCE_EVENT_TIME_INVALID');
  const contentType=normalizeCaseSourceContentType(body.contentType);
  if(!/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(contentType))throw new Error('SFI_EPISODE_SOURCE_CONTENT_TYPE_INVALID');
  return {bytes,hash,filename:safeCaseSourceFilename(filename),sourceType:normalizeCaseSourceType(sourceType),
    contentType,originRef,relatedGapCodes:[...new Set(relatedGapCodes.map(v=>v.trim()))].sort(),claimedEventAt};
}

export function assertEpisodeStoredBytes(input:{bytes:Buffer;hash:string},stored:Buffer){
  if(stored.length!==input.bytes.length||digest(stored)!==input.hash)throw new Error('SFI_EPISODE_SOURCE_STORAGE_HASH_MISMATCH');
}

type Prepared = ReturnType<typeof prepareEpisodeSource>;
type Identity = Pick<OperationalCaseObject,'id'|'canonicalRef'>;
type DB = ReturnType<typeof createServiceSupabaseClient>;
const CONTRACT='SFI-CASE-EPISODE-SOURCE-CUSTODY-1.0';
const ACTION='CASE_EPISODE_SOURCE_CUSTODY_RECORDED';
const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)])):v;
const hashOf=(v:unknown)=>digest(Buffer.from(JSON.stringify(stable(v))));
const same=(a:unknown,b:unknown)=>hashOf(a)===hashOf(b);
const refId=(prefix:string,hash:string)=>prefix+hash;
const ref=(id:string,hash:string):SfiCanonicalRef=>({id,version:'1.0',hash});
const identity=(o:Identity)=>({id:o.id,canonicalRef:o.canonicalRef});
const row=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const path=(tenant:string,caseId:string,hash:string)=>caseSourceStoragePrefix(tenant,caseId)+hash+'/material.bin';
const metadata=(p:Prepared)=>({filename:p.filename,sourceType:p.sourceType,contentType:p.contentType,originRef:p.originRef,relatedGapCodes:p.relatedGapCodes,claimedEventAt:p.claimedEventAt});

export function episodeCustodyCommitment(tenantId:string,caseId:string,p:Prepared,original:Identity,copy:Identity,seal:SourceVerification){
 const payload={contract:CONTRACT,tenantId,caseId,original:identity(original),copy:identity(copy),storagePath:path(tenantId,caseId,p.hash),
   sha256:p.hash,byteCount:p.bytes.length,metadata:metadata(p),sealReceiptId:seal.receiptId,sealReceiptHash:seal.receiptHash,actorId:seal.auditorId};
 return {payload,hash:hashOf(payload)};
}
export const episodeRetainedSourcePayload=(p:Prepared,tenantId:string,caseId:string,original:Identity)=>({
 contract:'SFI-CASE-SOURCE-INTAKE-1.0',sourceType:p.sourceType,label:p.filename,
 externalRef:'storage://'+SFI_CASE_SOURCE_BUCKET+'/'+path(tenantId,caseId,p.hash),
 rawContentPersisted:true,metadata:{...metadata(p),size:p.bytes.length,intakeMode:'MCP_EPISODE_DEPOSIT',retainedCopyOf:original.canonicalRef.id,
 storagePath:path(tenantId,caseId,p.hash),visibility:'private',contentHashBasis:'SERVER_COMPUTED_AND_STORAGE_READBACK_SHA256',sourceNotEvidence:true}
});

async function verifyActor(db:DB,caseId:string,userId:string,write:boolean){
 const a=await readCaseAuthorityRole(caseId,userId);
 if(!(write?['OWNER','ADMIN']:['OWNER','ADMIN','AUDITOR']).includes(a.role))throw new Error('SFI_EPISODE_SOURCE_ROLE_FORBIDDEN');
 if(write&&['CLOSED','REJECTED'].includes(a.status))throw new Error('SFI_EPISODE_SOURCE_CASE_WRITE_FORBIDDEN');
 const actor=await db.auth.admin.getUserById(userId);
 if(actor.error||!actor.data.user||!hasVerifiedEmail(actor.data.user))throw new Error('SFI_EPISODE_SOURCE_ACTOR_FORBIDDEN');
 return a;
}
async function privateBucket(db:DB){
 const b=await db.storage.getBucket(SFI_CASE_SOURCE_BUCKET);
 if(b.error||b.data?.public!==false)throw new Error('SFI_EPISODE_SOURCE_PRIVATE_STORAGE_UNVERIFIED');
 return db.storage.from(SFI_CASE_SOURCE_BUCKET);
}
function find(objects:OperationalCaseObject[],kind:string,id:string){
 const matches=objects.filter(o=>o.kind===kind&&o.canonicalRef.id===id);
 if(matches.length>1)throw new Error('SFI_EPISODE_SOURCE_ID_CONFLICT');
 return matches[0];
}
async function writeObject(db:DB,actorId:string,object:Parameters<typeof recordCanonicalCaseObjectAtomic>[0]['object'],auditAction?:string,auditContext?:Record<string,unknown>){
 await recordCanonicalCaseObjectAtomic({service:db,actorId,object,auditAction,auditContext});
 const r=await db.from('sfi_case_objects').select('*').eq('case_id',object.caseId).eq('object_kind',object.kind).contains('canonical_ref',{id:object.canonicalRef.id}).maybeSingle();
 if(r.error||!r.data)throw new Error('SFI_EPISODE_SOURCE_RECORD_READBACK_FAILED');
 const result=objectFromRow(r.data);
 if(!same(result.canonicalRef,object.canonicalRef)||!same(result.payload,object.payload??{})||!same(result.sourceRefs,object.sourceRefs??[]))throw new Error('SFI_EPISODE_SOURCE_RECORD_CONFLICT');
 return result;
}
async function readSeal(db:DB,caseId:string,tenantId:string,id:string){
 const r=await db.from('sfi_case_audit_events').select('*').eq('id',id).eq('case_id',caseId).eq('tenant_id',tenantId).maybeSingle();
 const seal=r.data&&!r.error?projectSourceVerification(r.data):null;
 if(!seal||seal.result!=='MATCH')throw new Error('SFI_EPISODE_SOURCE_RETAINED_SEAL_NOT_VERIFIED');
 return seal;
}
async function readBytes(db:DB,tenantId:string,caseId:string,hash:string,count:number){
 const b=await privateBucket(db);
 const r=await b.download(path(tenantId,caseId,hash));
 if(r.error||!r.data||r.data.size!==count||count<1||count>MAX_BYTES)throw new Error('SFI_EPISODE_SOURCE_STORAGE_READBACK_FAILED');
 const bytes=Buffer.from(await r.data.arrayBuffer());
 if(bytes.length!==count||digest(bytes)!==hash)throw new Error('SFI_EPISODE_SOURCE_STORAGE_HASH_MISMATCH');
 return bytes;
}
function checkSource(o:OperationalCaseObject|undefined,hash:string,tenantId:string,caseId:string):asserts o is OperationalCaseObject {
 if(!o||o.kind!=='SOURCE'||o.epistemicRole!=='SOURCE'||o.caseId!==caseId||o.tenantId!==tenantId||o.canonicalRef.hash!==hash)throw new Error('SFI_EPISODE_SOURCE_REFERENCE_CONFLICT');
}
export async function readEpisodeCustody(db:DB,tenantId:string,caseId:string,objects:OperationalCaseObject[],hash:string){
 if(!/^[a-f0-9]{64}$/.test(hash))throw new Error('SFI_EPISODE_SOURCE_HASH_INVALID');
 const original=find(objects,'SOURCE',refId('case-source:local-sha256:',hash));
 const copy=find(objects,'SOURCE',refId('case-source:episode-copy:',hash));
 checkSource(original,hash,tenantId,caseId);checkSource(copy,hash,tenantId,caseId);
 const custody=find(objects,'RECORD',refId('episode-custody:',hash));
 if(!custody||custody.epistemicRole!=='RECORD'||custody.caseId!==caseId||custody.tenantId!==tenantId||custody.observedAt!==null||custody.payload.contract!==CONTRACT)throw new Error('SFI_EPISODE_SOURCE_CUSTODY_MISSING');
 const p=custody.payload;
 if(typeof p.byteCount!=='number'||!Number.isSafeInteger(p.byteCount)||typeof p.sealReceiptId!=='string')throw new Error('SFI_EPISODE_SOURCE_CUSTODY_INVALID');
 const a=await db.from('sfi_case_audit_events').select('*').eq('case_id',caseId).eq('tenant_id',tenantId).eq('action',ACTION).contains('after_state',{objectId:custody.id}).maybeSingle();
 const event=row(a.data),ctx=row(event.context),after=row(event.after_state);
 if(a.error||!a.data||ctx.contract!==CONTRACT||ctx.custodyHash!==custody.canonicalRef.hash||ctx.atomic!==true||ctx.writer!=='sfi_record_case_object_atomic_v1'||event.actor_id!==p.actorId||
   after.kind!=='RECORD'||after.epistemicRole!=='RECORD'||!same(after.canonicalRef,custody.canonicalRef))throw new Error('SFI_EPISODE_SOURCE_CUSTODY_AUDIT_MISSING');
 const seal=await readSeal(db,caseId,tenantId,p.sealReceiptId);
 if(!same(seal.sourceRef,original.canonicalRef)||seal.observedHash!==hash||seal.byteCount!==p.byteCount||seal.auditorId!==p.actorId)throw new Error('SFI_EPISODE_SOURCE_SEAL_CONFLICT');
 const bytes=await readBytes(db,tenantId,caseId,hash,p.byteCount);
 const prepared=prepareEpisodeSource({...row(p.metadata),contentBase64:bytes.toString('base64'),contentHash:hash});
 const expected=episodeCustodyCommitment(tenantId,caseId,prepared,original,copy,seal);
 if(!same(p,expected.payload)||custody.canonicalRef.hash!==expected.hash||!same(custody.sourceRefs,[original.canonicalRef,copy.canonicalRef])||
   !same(copy.payload,episodeRetainedSourcePayload(prepared,tenantId,caseId,original))||copy.observedAt!==null)throw new Error('SFI_EPISODE_SOURCE_CUSTODY_CONFLICT');
 return {bytes,prepared,sourceRef:original.canonicalRef,retainedSourceRef:copy.canonicalRef,custodyRef:custody.canonicalRef,seal,depositedAt:custody.createdAt};
}
export async function depositEpisodeSource(caseId:string,userId:string,body:Record<string,unknown>){
 const db=createServiceSupabaseClient(), access=await verifyActor(db,caseId,userId,true);
 const p=prepareEpisodeSource(body), tenantId=access.tenantId;
 const before=await readOperationalCase(caseId,userId);
 const originalId=refId('case-source:local-sha256:',p.hash),copyId=refId('case-source:episode-copy:',p.hash),custodyId=refId('episode-custody:',p.hash);
 if(before.caseRecord.tenantId!==tenantId)throw new Error('SFI_EPISODE_SOURCE_CASE_CONFLICT');
 let material;
 if(find(before.objects,'RECORD',custodyId)){
   material=await readEpisodeCustody(db,tenantId,caseId,before.objects,p.hash);
   if(!same(metadata(p),metadata(material.prepared)))throw new Error('SFI_EPISODE_SOURCE_METADATA_CONFLICT');
 }else{
   let original=find(before.objects,'SOURCE',originalId);
   if(original)checkSource(original,p.hash,tenantId,caseId);
   const preexistingCopy=find(before.objects,'SOURCE',copyId);
   if(preexistingCopy&&(!original||!same(preexistingCopy.payload,episodeRetainedSourcePayload(p,tenantId,caseId,original))))throw new Error('SFI_EPISODE_SOURCE_METADATA_CONFLICT');
   const bucket=await privateBucket(db);
   await bucket.upload(path(tenantId,caseId,p.hash),p.bytes,{contentType:p.contentType,upsert:false,cacheControl:'3600'});
   assertEpisodeStoredBytes(p,await readBytes(db,tenantId,caseId,p.hash,p.bytes.length));
   if((await verifyActor(db,caseId,userId,true)).tenantId!==tenantId)throw new Error('SFI_EPISODE_SOURCE_CASE_CONFLICT');
   original=original??await writeObject(db,userId,{id:randomUUID(),caseId,kind:'SOURCE',epistemicRole:'SOURCE',canonicalRef:ref(originalId,p.hash),
     payload:{contract:'SFI-CASE-SOURCE-INTAKE-1.0',sourceType:p.sourceType,label:p.filename,externalRef:p.originRef,metadata:{declaredProvenance:true},rawContentPersisted:false}});
   const copy=await writeObject(db,userId,{id:randomUUID(),caseId,kind:'SOURCE',epistemicRole:'SOURCE',canonicalRef:ref(copyId,p.hash),payload:episodeRetainedSourcePayload(p,tenantId,caseId,original)});
   const verified=await db.rpc('sfi_verify_case_source_bytes_v1',{p_case:caseId,p_actor:userId,p_object:original.id,p_observed_hash:p.hash,p_byte_count:p.bytes.length});
   if(verified.error||typeof verified.data?.receiptId!=='string')throw new Error('SFI_EPISODE_SOURCE_RETAINED_SEAL_NOT_VERIFIED');
   const seal=await readSeal(db,caseId,tenantId,verified.data.receiptId);
   if(!same(seal.sourceRef,original.canonicalRef)||seal.auditorId!==userId||seal.byteCount!==p.bytes.length)throw new Error('SFI_EPISODE_SOURCE_SEAL_CONFLICT');
   const commitment=episodeCustodyCommitment(tenantId,caseId,p,original,copy,seal);
   if((await verifyActor(db,caseId,userId,true)).tenantId!==tenantId)throw new Error('SFI_EPISODE_SOURCE_CASE_CONFLICT');
   await writeObject(db,userId,{id:randomUUID(),caseId,kind:'RECORD',epistemicRole:'RECORD',canonicalRef:ref(custodyId,commitment.hash),
     sourceRefs:[original.canonicalRef,copy.canonicalRef],payload:commitment.payload},ACTION,{contract:CONTRACT,custodyHash:commitment.hash});
   material=await readEpisodeCustody(db,tenantId,caseId,(await readOperationalCase(caseId,userId)).objects,p.hash);
 }
 if((await verifyActor(db,caseId,userId,true)).tenantId!==tenantId)throw new Error('SFI_EPISODE_SOURCE_CASE_CONFLICT');
 const {bytes,prepared,...result}=material;
 return {state:'SEALED_SOURCE' as const,...result,byteCount:bytes.length,sha256:prepared.hash,visibility:'private' as const,
   independentVerificationEstablished:false as const,evidenceAdmission:false as const,
   boundary:'Current private storage readback, server-recorded original/copy custody and immutable digest receipt. Not independently verified event truth or admitted evidence. Exact retries reuse custody; conflicts are rejected.',
   next:'Link and assess this SOURCE within the existing case, then call rebuild_episode. Do not backdate the deposit.'};
}
export async function readEpisodeSource(caseId:string,userId:string,retainedSourceRefId:string){
 const db=createServiceSupabaseClient(), access=await verifyActor(db,caseId,userId,false);
 const m=/^case-source:episode-copy:([a-f0-9]{64})$/.exec(retainedSourceRefId);
 if(!m)throw new Error('SFI_EPISODE_SOURCE_RETAINED_REFERENCE_INVALID');
 const c=await readEpisodeCustody(db,access.tenantId,caseId,(await readOperationalCase(caseId,userId)).objects,m[1]);
 if((await verifyActor(db,caseId,userId,false)).tenantId!==access.tenantId)throw new Error('SFI_EPISODE_SOURCE_CASE_CONFLICT');
 const {bytes,prepared,...result}=c;
 return {...result,contentBase64:bytes.toString('base64'),byteCount:bytes.length,sha256:prepared.hash,metadata:metadata(prepared),visibility:'private' as const,
   storageReadbackVerified:true,independentVerificationEstablished:false,evidenceAdmission:false};
}
