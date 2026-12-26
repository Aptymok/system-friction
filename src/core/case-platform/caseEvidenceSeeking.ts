import 'server-only';
import {createServiceSupabaseClient} from '@/integrations/supabase/server';
import {appendEpistemicEvent} from '@/memory/events/eventStore';
import {readOperationalCase} from './repository';
import {retrieveAuthorizedCasePublicSource,discoverAuthorizedCasePublicSources} from './evidenceRequirementResolver';
import {CASE_EVIDENCE_REVIEW,caseReviewHash,caseReviewId,planCaseEvidenceReview} from './caseEvidenceReview';

type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const text=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():null;
const ACTIVE=['OPEN','OBSERVING','ANALYZING','AWAITING_GOVERNANCE','AWAITING_RETURN','AWAITING_USER_CLOSE'];
const EVENT='SFI_CASE_SOURCE_REVIEW_RECORDED',sourceId='sfi_case_evidence_seeking';
const logbook=(caseId:string)=>'case-source-review:'+caseId;
export async function readCaseEvidenceSearchReceipts(caseId:string,tenantId:string){
 const result=await createServiceSupabaseClient().from('epistemic_events')
 .select('event_id,event_name,epistemic_class,source,payload,hash_self,occurred_at,created_at')
 .eq('logbook_id',logbook(caseId)).eq('event_name',EVENT).order('sequence',{ascending:false}).limit(16);
 if(result.error)return {receipts:[] as Row[],warning:'CASE_SOURCE_REVIEW_READ_FAILED'};
 const receipts=(result.data??[]).flatMap(value=>{
  const v=row(value),p=row(v.payload);
  if(v.event_name!==EVENT||v.epistemic_class!=='derived'||row(v.source).sourceId!==sourceId||p.caseId!==caseId||p.tenantId!==tenantId||p.contract!==CASE_EVIDENCE_REVIEW||!text(v.hash_self))return [];
  return [{...p,reviewEventId:v.event_id,reviewEventHash:v.hash_self,recordedAt:v.created_at}];
 });
 return {receipts,warning:null};
}

/** Existing continuity heartbeat invokes this bounded no-model lane. An owner
 * is used solely for tenant-authorized READ; worker actor is explicitly system
 * in the existing append-only event ledger, never impersonated. No case
 * objects, statuses, EVIDENCE, canonical or authority records are modified. */
export async function runCaseEvidenceSeeking(input:{limit?:number;now?:string}={},deps:{
 db?:ReturnType<typeof createServiceSupabaseClient>;
 readCase?:typeof readOperationalCase;
 retrieve?:typeof retrieveAuthorizedCasePublicSource;
 discover?:typeof discoverAuthorizedCasePublicSources;
 append?:typeof appendEpistemicEvent;
}={}){
 const db=deps.db??createServiceSupabaseClient(),now=input.now??new Date().toISOString(),day=now.slice(0,10);
 const cases=await db.from('sfi_cases').select('id,tenant_id,owner_id,status,updated_at').is('deleted_at',null).in('status',ACTIVE).order('updated_at',{ascending:true}).limit(50);
 if(cases.error)return {ok:false as const,state:'CASE_REVIEW_INVENTORY_UNAVAILABLE',processed:0,results:[]};
 const results:Row[]=[],max=Math.max(1,Math.min(2,input.limit??1));
 const inventory=(cases.data??[]) as Row[];
 const rotation=inventory.length?Math.floor(Date.parse(now)/3600000)%inventory.length:0;
 for(const item of [...inventory.slice(rotation),...inventory.slice(0,rotation)]){
  if(results.length>=max)break;
  const caseId=text(item.id),ownerId=text(item.owner_id),tenantId=text(item.tenant_id);
  if(!caseId||!ownerId||!tenantId)continue;
  const history=await db.from('epistemic_events').select('event_id,payload').eq('logbook_id',logbook(caseId)).eq('event_name',EVENT).order('sequence',{ascending:false}).limit(1);
  if(history.error){results.push({caseId,state:'REVIEW_HISTORY_UNAVAILABLE'});continue;}
  const previous=row(history.data?.[0]?.payload);
  // Bounded fairness: do not keep rechecking an unchanged case or retrigger
  // remote fetch several times a day for a failed receipt.
  if(previous.day===day&&previous.caseUpdatedAt===item.updated_at&&previous.tenantId===tenantId)continue;
  try{
   const envelope=await (deps.readCase??readOperationalCase)(caseId,ownerId);
   if(envelope.caseRecord.tenantId!==tenantId||!ACTIVE.includes(envelope.caseRecord.status))continue;
   const plan=planCaseEvidenceReview({caseRecord:envelope.caseRecord,objects:envelope.objects,now});
   const fingerprint=caseReviewHash({caseId,tenantId,day,caseUpdatedAt:item.updated_at,plan});
   const eventId=caseReviewId([CASE_EVIDENCE_REVIEW,fingerprint]);
   // An immutable receipt for the exact review means no additional egress.
   const exact=await db.from('epistemic_events').select('event_id,payload').eq('event_id',eventId).maybeSingle();
   if(exact.error){results.push({caseId,state:'REVIEW_IDENTITY_UNAVAILABLE'});continue;}
   if(exact.data)continue;
   const retrievals=[];
   const offset=plan.targets.length&&Number.isSafeInteger(previous.nextTargetOffset)?Math.max(0,Number(previous.nextTargetOffset))%plan.targets.length:0;
   const selected=plan.targets.length?[...plan.targets.slice(offset),...plan.targets.slice(0,offset)].slice(0,2):[];
   for(const target of selected){
    const material=await (deps.retrieve??retrieveAuthorizedCasePublicSource)(target.url,target.host);
    retrievals.push({sourceRef:target.sourceRef,declaredPublisher:target.declaredPublisher,declaredSourceVersion:target.declaredSourceVersion,...material,
      originalByteHash:target.priorByteHash,comparison:target.priorByteHash&&material.sha256?(target.priorByteHash===material.sha256?'SAME_BYTES':'DIFFERENT_BYTES_NOT_SAME_VERSION'):'PREVIOUS_FULL_BYTES_NOT_AVAILABLE',
      asOfBoundary:'FETCH_TIME_IS_NOT_EVENT_PUBLICATION_OR_HISTORICAL_AVAILABILITY; SOURCE_NOT_ADMITTED'});
   }
   const discovery=plan.discovery?await (deps.discover??discoverAuthorizedCasePublicSources)(plan.discovery):null;
   const state=plan.policy==='PACKET_ONLY'?'PACKET_ONLY_NO_EGRESS':!retrievals.length&&!discovery?'BLOCKED_NO_AUTHORIZED_SOURCE_OR_QUERY':retrievals.some(r=>r.status==='FETCHED_COMPLETE')?'SOURCE_CAPTURE_AVAILABLE_REVIEW_REQUIRED':discovery?.status==='DISCOVERY_CANDIDATES_ONLY'?'DISCOVERY_CANDIDATES_REVIEW_REQUIRED':'BLOCKED_RETRIEVAL_OR_DISCOVERY';
   const payload={contract:CASE_EVIDENCE_REVIEW,caseId,tenantId,day,caseUpdatedAt:item.updated_at,fingerprint,state,
    actor:'SFI_EXISTING_CONTINUITY_PUBLIC_SOURCE_REVIEW',authority:'READ_ONLY_SOURCE_REVIEW_NOT_OWNER_OR_APPROVER',policy:plan.policy,
    sourceReadiness:envelope.readiness,declaredTargetCount:plan.targets.length,attemptedTargetCount:retrievals.length,nextTargetOffset:plan.targets.length?(offset+selected.length)%plan.targets.length:0,skipped:plan.skipped,retrievals,discoveryPlan:plan.discovery,discovery,
    discoveryBoundary:plan.discoveryBoundary,next:plan.next,missingness:'NO_RETRIEVAL_OR_NO_MATCH_DOES_NOT_PROVE_ABSENCE',confidenceAssessment:'UNASSESSED',closureAuthorized:false,statusChanged:false,evidenceAdmitted:false};
   // Recheck active case status and tenant/owner identity before receipt write.
   const current=await db.from('sfi_cases').select('id,tenant_id,owner_id,status,updated_at').eq('id',caseId).is('deleted_at',null).maybeSingle();
   if(current.error||!current.data||current.data.tenant_id!==tenantId||current.data.owner_id!==ownerId||current.data.updated_at!==item.updated_at||!ACTIVE.includes(current.data.status)){results.push({caseId,state:'CASE_CHANGED_DURING_REVIEW_NO_WRITE'});continue;}
   const receipt=await (deps.append??appendEpistemicEvent)({eventId,eventName:EVENT,epistemicClass:'derived',confidence:0,uncertainty:'Review receipt only; numeric confidence unassessed, no source claim admitted.',occurredAt:new Date().toISOString(),payload,
     source:{sourceId,sourceType:'bounded_public_case_source_review'},logbookId:logbook(caseId),lineage:plan.targets.flatMap(x=>x.sourceRef.id?[x.sourceRef.id]:[])});
   results.push({caseId,state:receipt.ok?state:'REVIEW_RECEIPT_WRITE_FAILED',attempted:retrievals.length,receiptId:receipt.ok?receipt.data.event_id:null});
  }catch{results.push({caseId,state:'CASE_SCOPE_OR_READ_UNAVAILABLE'});}
 }
 return {ok:results.every(r=>!['REVIEW_HISTORY_UNAVAILABLE','REVIEW_IDENTITY_UNAVAILABLE','REVIEW_RECEIPT_WRITE_FAILED','CASE_SCOPE_OR_READ_UNAVAILABLE'].includes(String(r.state))),state:'BOUNDED_READ_ONLY_CASE_REVIEW',processed:results.length,results,closureAuthorized:false,additionalModelCalls:0};
}
