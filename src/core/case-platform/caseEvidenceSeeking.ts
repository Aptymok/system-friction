import 'server-only';
import {createServiceSupabaseClient} from '@/integrations/supabase/server';
import {appendEpistemicEvent} from '@/memory/events/eventStore';
import {readOperationalCase} from './repository';
import {retrieveAuthorizedCasePublicSource,discoverAuthorizedCasePublicSources,caseSourceResponseLimit} from './evidenceRequirementResolver';
import {CASE_EVIDENCE_REVIEW,caseReviewHash,caseReviewId,planCaseEvidenceReview,proposeCaseEvidenceRequirements,type VerifiedCaseSourceCustody} from './caseEvidenceReview';

import {createHash} from 'node:crypto';
import {verifyContinuityEvent} from '@/agents/runtime/agentContinuity';
import {assertCaseSourceStoragePath,SFI_CASE_SOURCE_BUCKET} from './directUpload';

type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const text=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():null;
const ACTIVE=['OPEN','OBSERVING','ANALYZING','AWAITING_GOVERNANCE','AWAITING_RETURN','AWAITING_USER_CLOSE'];
const EVENT='SFI_CASE_SOURCE_REVIEW_RECORDED',CLAIM='SFI_CASE_SOURCE_REVIEW_CLAIMED',sourceId='sfi_case_evidence_seeking';
const logbook=(caseId:string)=>'case-source-review:'+caseId;
export function verifyCaseSearchEvent(v:Row,caseId:string,tenantId:string){
 const p=row(v.payload);
 if(v.event_name!==EVENT&&v.event_name!==CLAIM)return false;
 if(v.epistemic_class!=='derived'||row(v.source).sourceId!==sourceId||p.caseId!==caseId||p.tenantId!==tenantId||p.contract!==CASE_EVIDENCE_REVIEW||v.logbook_id!==logbook(caseId)||v.actor_id!==null||!text(v.hash_self))return false;
 return verifyContinuityEvent(v);
}
/** Current byte custody is verified only by downloading a matching private, case-scoped retained source. No raw bytes are returned. */
export async function verifyRetainedCaseSourceBytes(input:{caseId:string;tenantId:string;objects:Awaited<ReturnType<typeof readOperationalCase>>['objects'];receipts:Row[]},db=createServiceSupabaseClient()):Promise<VerifiedCaseSourceCustody[]>{
 const verified:VerifiedCaseSourceCustody[]=[];let checked=0;
 const hashes=new Set(input.receipts.flatMap(r=>Array.isArray(r.retrievals)?r.retrievals.map(v=>row(v).sha256):[]));
 for(const original of input.objects.filter(o=>o.kind==='SOURCE'&&typeof o.payload.externalRef==='string'&&o.payload.externalRef.startsWith('https://')&&typeof o.canonicalRef.hash==='string'&&hashes.has(o.canonicalRef.hash))){
  const copy=input.objects.find(o=>o.kind==='SOURCE'&&o.canonicalRef.id!==original.canonicalRef.id&&o.canonicalRef.hash===original.canonicalRef.hash&&typeof o.payload.externalRef==='string'&&o.payload.externalRef.startsWith('storage://'+SFI_CASE_SOURCE_BUCKET+'/'));
  if(!copy||checked>=2)continue;
  const m=row(copy.payload.metadata),path=String(m.storagePath??''),size=Number(m.size);
  const exactLargeOfficialDocument=input.receipts.flatMap(r=>Array.isArray(r.retrievals)?r.retrievals.map(row):[]).some(r=>r.status==='FETCHED_COMPLETE'&&r.sha256===original.canonicalRef.hash&&r.finalUrl===original.payload.externalRef&&r.byteCount===size&&caseSourceResponseLimit(String(r.finalUrl),text(r.contentType),true)>=size);
  if(m.caseId!==input.caseId||m.tenantId!==input.tenantId||m.visibility!=='private'||copy.payload.externalRef!=='storage://'+SFI_CASE_SOURCE_BUCKET+'/'+path||!Number.isSafeInteger(size)||size<1||(size>2*1024*1024&&!exactLargeOfficialDocument))continue;
  try{assertCaseSourceStoragePath({caseId:input.caseId,tenantId:input.tenantId,storagePath:path});checked++;
   const storage=db.storage.from(SFI_CASE_SOURCE_BUCKET),parts=path.split('/'),name=parts.pop();
   const listing=await storage.list(parts.join('/'),{limit:10,search:name});const entry=listing.data?.find(v=>v.name===name);
   if(listing.error||!entry||Number(row(entry.metadata).size)!==size)continue;
   const {data,error}=await storage.download(path);if(error||!data||data.size!==size)continue;
   const hash=createHash('sha256'),reader=data.stream().getReader();let observedBytes=0;
   try{while(true){const next=await reader.read();if(next.done)break;observedBytes+=next.value.byteLength;if(observedBytes>size){await reader.cancel();break;}hash.update(next.value);}}finally{reader.releaseLock();}
   if(observedBytes!==size)continue;
   const digest=hash.digest('hex');
   if(digest===original.canonicalRef.hash)verified.push({sourceRef:original.canonicalRef,retainedSourceRef:copy.canonicalRef,observedHash:digest,verifiedAt:new Date().toISOString(),byteCount:size,state:'PRIVATE_STORAGE_BYTES_MATCHED'});
  }catch{/* No retained byte proof: fail closed. */}
 }
 return verified;
}
export async function readCaseEvidenceSearchReceipts(caseId:string,tenantId:string,db=createServiceSupabaseClient()){
 const result=await db.from('epistemic_events')
 .select('event_id,event_name,logbook_id,epistemic_class,schema_version,source,actor_id,confidence,payload,checksum,lineage,uncertainty,hash_prev,hash_self,occurred_at,created_at')
 .eq('logbook_id',logbook(caseId)).in('event_name',[EVENT,CLAIM]).order('sequence',{ascending:false}).limit(32);
 if(result.error)return {receipts:[] as Row[],pendingClaims:[] as Row[],warning:'CASE_SOURCE_REVIEW_READ_FAILED'};
 const valid=(result.data??[]).flatMap(value=>{
  const v=row(value),p=row(v.payload);
  if(!verifyCaseSearchEvent(v,caseId,tenantId))return [];
  return [{...p,reviewEventId:v.event_id,reviewEventHash:v.hash_self,recordedAt:v.created_at,occurredAt:v.occurred_at,reviewEventName:v.event_name} as Row];
 });
 const receipts=valid.filter(v=>v.reviewEventName===EVENT),pendingClaims=valid.filter(v=>v.reviewEventName===CLAIM&&!receipts.some(r=>r.fingerprint===v.fingerprint));
 return {receipts,pendingClaims,warning:valid.length!==(result.data??[]).length?'CASE_SOURCE_REVIEW_HASH_VERIFICATION_FAILED':null};
}

/** Existing continuity heartbeat invokes this bounded no-model lane. An owner
 * is used solely for tenant-authorized READ; worker actor is explicitly system
 * in the existing append-only event ledger, never impersonated. No case
 * objects, statuses, EVIDENCE, canonical or authority records are modified. */
export async function runCaseEvidenceSeeking(input:{limit?:number;now?:string;caseId?:string}={},deps:{
 db?:ReturnType<typeof createServiceSupabaseClient>;
 readCase?:typeof readOperationalCase;
 retrieve?:typeof retrieveAuthorizedCasePublicSource;
 discover?:typeof discoverAuthorizedCasePublicSources;
 append?:typeof appendEpistemicEvent;
}={}){
 const db=deps.db??createServiceSupabaseClient(),now=input.now??new Date().toISOString(),day=now.slice(0,10);
 const requestedCase=text(input.caseId);
 let query=db.from('sfi_cases').select('id,tenant_id,owner_id,status,updated_at').is('deleted_at',null).in('status',ACTIVE);
 if(requestedCase)query=query.eq('id',requestedCase);
 const cases=await query.order('updated_at',{ascending:true}).order('id',{ascending:true}).limit(requestedCase?1:50);
 if(cases.error)return {ok:false as const,state:'CASE_REVIEW_INVENTORY_UNAVAILABLE',processed:0,results:[]};
 const results:Row[]=[],historyWarnings:Row[]=[],max=Math.max(1,Math.min(2,input.limit??1));
 const inventory=((cases.data??[]) as Row[]).filter(item=>!requestedCase||item.id===requestedCase);
 // Oldest due first, not clock-hour modulo: a daily tick advances 24 hours
 // and the old scheduler could permanently revisit the same index.
 // Inspect only the bounded inventory, with small concurrent read batches.
 // A verified incomplete claim also counts as a last attempt for fairness;
 // it does not count as a completed review or permit duplicate egress.
 const eligible:{item:Row;caseId:string;ownerId:string;tenantId:string;previous:Row;lastAttemptDay:string;priorNoEgressToday:boolean}[]=[];
 const reviewDay=(v:Row)=>typeof v.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.day)&&v.day<=day?v.day:'';
 for(let i=0;i<inventory.length;i+=5){
  await Promise.all(inventory.slice(i,i+5).map(async item=>{
   const caseId=text(item.id),ownerId=text(item.owner_id),tenantId=text(item.tenant_id);
   if(!caseId||!ownerId||!tenantId)return;
   try{
    const history=await readCaseEvidenceSearchReceipts(caseId,tenantId,db);
    if(history.warning){historyWarnings.push({caseId,state:history.warning});return;}
    const previous=history.receipts[0]??{};
    const attempts=[...history.receipts,...history.pendingClaims];
    if(attempts.some(r=>!reviewDay(r))){historyWarnings.push({caseId,state:'REVIEW_HISTORY_CLOCK_UNAVAILABLE'});return;}
    const todayAttempts=attempts.filter(r=>r.day===day&&r.caseUpdatedAt===item.updated_at);
    // A targeted review may retry only a prior blocked/no-egress review of
    // the same revision when the planner now has an authorized source.
    // Any actual request or pending claim retains the existing daily fence.
    const priorNoEgressToday=!!requestedCase&&todayAttempts.length>0&&todayAttempts.every(r=>r.reviewEventName===EVENT&&r.state==='BLOCKED_NO_AUTHORIZED_SOURCE_OR_QUERY'&&r.attemptedTargetCount===0&&!r.discovery);
    if(todayAttempts.length&&!priorNoEgressToday)return;
    const lastAttemptDay=attempts.map(reviewDay).sort().at(-1)??'';
    eligible.push({item,caseId,ownerId,tenantId,previous,lastAttemptDay,priorNoEgressToday});
   }catch{historyWarnings.push({caseId,state:'REVIEW_HISTORY_UNAVAILABLE'});}
  }));
 }
 eligible.sort((a,b)=>a.lastAttemptDay.localeCompare(b.lastAttemptDay)||a.caseId.localeCompare(b.caseId));
 for(const {item,caseId,ownerId,tenantId,previous,priorNoEgressToday} of eligible){
  if(results.length>=max)break;
  // A case that cannot be re-read must not monopolize the next scheduled slot.
  let envelope:Awaited<ReturnType<typeof readOperationalCase>>;
  try{envelope=await (deps.readCase??readOperationalCase)(caseId,ownerId);}
  catch{historyWarnings.push({caseId,state:'CASE_SCOPE_OR_READ_UNAVAILABLE'});continue;}
  if(envelope.caseRecord.tenantId!==tenantId||!ACTIVE.includes(envelope.caseRecord.status))continue;
  try{
   const plan=planCaseEvidenceReview({caseRecord:envelope.caseRecord,objects:envelope.objects,now,readiness:envelope.readiness,sourceProtocolReadiness:envelope.sourceProtocolReadiness});
   if(priorNoEgressToday&&!plan.targets.length&&!plan.discovery)continue;
   const fingerprint=caseReviewHash({caseId,tenantId,day,caseUpdatedAt:item.updated_at,plan});
   const eventId=caseReviewId([CASE_EVIDENCE_REVIEW,fingerprint]);
   // An immutable receipt for the exact review means no additional egress.
   const exact=await db.from('epistemic_events').select('event_id,payload').eq('event_id',eventId).maybeSingle();
   if(exact.error){results.push({caseId,state:'REVIEW_IDENTITY_UNAVAILABLE'});continue;}
   if(exact.data)continue;
   // The existing ledger's unique event_id makes this claim single-winner
   // across concurrent heartbeats. Crash after claim defers retry until next
   // UTC day; no duplicate egress retry on uncertain outcome.
   if(plan.targets.length||plan.discovery){
    const claimId=caseReviewId([CASE_EVIDENCE_REVIEW,'EGRESS_CLAIM',caseId,tenantId,day,item.updated_at]);
    const claim=await (deps.append??appendEpistemicEvent)({eventId:claimId,eventName:CLAIM,epistemicClass:'derived',confidence:0,occurredAt:new Date().toISOString(),payload:{contract:CASE_EVIDENCE_REVIEW,caseId,tenantId,day,caseUpdatedAt:item.updated_at,state:'EGRESS_CLAIMED_NOT_COMPLETED',fingerprint},source:{sourceId,sourceType:'bounded_public_case_source_review'},logbookId:logbook(caseId)});
    if(!claim.ok){results.push({caseId,state:'EGRESS_CLAIM_NOT_ACQUIRED_NO_RETRY_TODAY'});continue;}
   }
   const retrievals=[];
   const offset=plan.targets.length&&Number.isSafeInteger(previous.nextTargetOffset)?Math.max(0,Number(previous.nextTargetOffset))%plan.targets.length:0;
   const selected=plan.targets.length?[...plan.targets.slice(offset),...plan.targets.slice(0,offset)].slice(0,2):[];
   for(const target of selected){
    const material=await (deps.retrieve??retrieveAuthorizedCasePublicSource)(target.url,target.host);
    retrievals.push({sourceRef:target.sourceRef,authorizationRef:target.authorizationRef??null,declaredPublisher:target.declaredPublisher,declaredSourceVersion:target.declaredSourceVersion,...material,
      originalByteHash:target.priorByteHash,comparison:target.priorByteHash&&material.sha256?(target.priorByteHash===material.sha256?'SAME_BYTES':'DIFFERENT_BYTES_NOT_SAME_VERSION'):'PREVIOUS_FULL_BYTES_NOT_AVAILABLE',
      asOfBoundary:'FETCH_TIME_IS_NOT_EVENT_PUBLICATION_OR_HISTORICAL_AVAILABILITY; SOURCE_NOT_ADMITTED'});
   }
   const discovery=plan.discovery?await (deps.discover??discoverAuthorizedCasePublicSources)(plan.discovery):null;
   const state=plan.policy==='PACKET_ONLY'?'PACKET_ONLY_NO_EGRESS':!retrievals.length&&!discovery?'BLOCKED_NO_AUTHORIZED_SOURCE_OR_QUERY':retrievals.some(r=>r.status==='FETCHED_COMPLETE')?'SOURCE_BYTES_HASH_OBSERVED_NOT_RETAINED':discovery?.status==='DISCOVERY_CANDIDATES_ONLY'?'DISCOVERY_CANDIDATES_REVIEW_REQUIRED':'BLOCKED_RETRIEVAL_OR_DISCOVERY';
   const payload={contract:CASE_EVIDENCE_REVIEW,caseId,tenantId,day,caseUpdatedAt:item.updated_at,fingerprint,state,
    actor:'SFI_EXISTING_CONTINUITY_PUBLIC_SOURCE_REVIEW',authority:'READ_ONLY_SOURCE_REVIEW_NOT_OWNER_OR_APPROVER',policy:plan.policy,
    sourceReadiness:envelope.readiness,acquisition:plan.acquisition,proposedRequirements:proposeCaseEvidenceRequirements({caseRecord:envelope.caseRecord,objects:envelope.objects,readiness:envelope.readiness,asOf:now}),declaredTargetCount:plan.targets.length,attemptedTargetCount:retrievals.length,nextTargetOffset:plan.targets.length?(offset+selected.length)%plan.targets.length:0,skipped:plan.skipped,retrievals,discoveryPlan:plan.discovery,discovery,
    discoveryBoundary:plan.discoveryBoundary,next:plan.next,missingness:'NO_RETRIEVAL_OR_NO_MATCH_DOES_NOT_PROVE_ABSENCE',confidenceAssessment:'UNASSESSED',closureAuthorized:false,statusChanged:false,evidenceAdmitted:false};
   // Recheck active case status and tenant/owner identity before receipt write.
   const current=await db.from('sfi_cases').select('id,tenant_id,owner_id,status,updated_at').eq('id',caseId).is('deleted_at',null).maybeSingle();
   if(current.error||!current.data||current.data.tenant_id!==tenantId||current.data.owner_id!==ownerId||current.data.updated_at!==item.updated_at||!ACTIVE.includes(current.data.status)){results.push({caseId,state:'CASE_CHANGED_DURING_REVIEW_NO_WRITE'});continue;}
   const receipt=await (deps.append??appendEpistemicEvent)({eventId,eventName:EVENT,epistemicClass:'derived',confidence:0,uncertainty:'Review receipt only; numeric confidence unassessed, no source claim admitted.',occurredAt:new Date().toISOString(),payload,
     source:{sourceId,sourceType:'bounded_public_case_source_review'},logbookId:logbook(caseId),lineage:plan.targets.flatMap(x=>[x.sourceRef.id,x.authorizationRef?.id].filter((id):id is string=>!!id))});
   results.push({caseId,state:receipt.ok?state:'REVIEW_RECEIPT_WRITE_FAILED',attempted:retrievals.length,receiptId:receipt.ok?receipt.data.event_id:null});
  }catch{results.push({caseId,state:'CASE_SCOPE_OR_READ_UNAVAILABLE'});}
 }
 return {ok:historyWarnings.length===0&&results.every(r=>!['REVIEW_HISTORY_UNAVAILABLE','REVIEW_IDENTITY_UNAVAILABLE','REVIEW_RECEIPT_WRITE_FAILED','CASE_SCOPE_OR_READ_UNAVAILABLE'].includes(String(r.state))),state:'BOUNDED_READ_ONLY_CASE_REVIEW',processed:results.length,results,historyWarnings,inventorySize:inventory.length,inventoryLimit:requestedCase?1:50,requestedCaseId:requestedCase,closureAuthorized:false,additionalModelCalls:0};
}
