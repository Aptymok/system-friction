import 'server-only';
import {createServiceSupabaseClient} from '@/integrations/supabase/server';
import {appendEpistemicEvent} from '@/memory/events/eventStore';
import {verifyContinuityEvent} from '@/agents/runtime/agentContinuity';
import {caseReviewHash,caseReviewId} from '@/core/case-platform/caseEvidenceReview';
import {canonicalFounderUserId,hasVerifiedEmail} from './system/access/founderAuthority';
import {readRootCaseAttention,type RootCaseAttentionQueue} from './readRootLandingInstitutionalHealth';

const CONTRACT='SFI-FOUNDER-CASE-ALERT-1.0';
const SOURCE='sfi_founder_case_alert';
const CLAIM='SFI_FOUNDER_CASE_ALERT_CLAIMED';
const RECEIPT='SFI_FOUNDER_CASE_ALERT_PROVIDER_RECEIPT';
const OBSERVED='SFI_FOUNDER_CASE_ALERT_DELIVERY_OBSERVED';
const SUBJECT='SFI · Case attention update';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString().slice(0,10):null;
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const digestOf=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v)?v:null;
type AlertRequest={caseId:string;sourceType:string;start:string|null;end:string|null};
type AlertRecord={contract:string;founderId:string;recipientHash:string;digest:string;state:string;recordedAt:string;requestCount?:number;caseCount?:number;providerId?:string|null;providerEvent?:string|null;providerHttpStatus?:number};
type AlertEvent=Parameters<typeof appendEpistemicEvent>[0]&{eventId:string;payload:AlertRecord};
type AlertConfig={recipient:string;from:string;apiKey:string};
type SendResult={state:'PROVIDER_ACCEPTED'|'PROVIDER_REJECTED'|'PROVIDER_OUTCOME_UNKNOWN';providerId:string|null;httpStatus?:number};
type Dependencies={
 readUser:(founderId:string)=>Promise<unknown>;
 readQueue:(founderId:string,at:string)=>Promise<RootCaseAttentionQueue>;
 readHistory:(founderId:string,recipientHash:string)=>Promise<AlertRecord[]|null>;
 claim:(event:AlertEvent)=>Promise<boolean>;
 record:(event:AlertEvent)=>Promise<boolean>;
 send:(config:AlertConfig,digest:NonNullable<ReturnType<typeof buildFounderAlertDigest>>)=>Promise<SendResult>;
 lookup:(config:AlertConfig,providerId:string)=>Promise<string|null>;
};
const logbook=(id:string)=>'founder-case-alert:'+id;

/** Only typed case states and acquisition requirements enter the notice.
 * No subject, free-form note, source URL, attachment or third-party identity
 * leaves SFI. The link is the same authenticated case surface already in ROOT.
 * A first complete queue overview and material subsequent changes are notices;
 * the clock alone never changes the digest. */
export function buildFounderAlertDigest(queue:RootCaseAttentionQueue){
 if(queue.state!=='OBSERVED')return null;
 const type=(v:unknown)=>typeof v==='string'&&/^[A-Z][A-Z0-9_]{2,49}$/.test(v)?v:null;
 const requests:AlertRequest[]=[];
 const cases:{id:string;status:string;review:string|null;attempts:number|null;sfi:string[];owner:string[]}[]=[];
 for(const item of queue.items){
  if(!uuid(item.id)||!['OPEN','OBSERVING','ANALYZING','AWAITING_GOVERNANCE','AWAITING_RETURN','AWAITING_USER_CLOSE'].includes(item.status))continue;
  const owner:string[]=[];
  if(item.humanNeeded)for(const task of item.tasks.human){
   const sourceType=type(task.sourceType);
   if(task.responsible!=='CASE_OWNER_OR_CUSTODIAN'||task.stage!=='CUSTODY'||!sourceType)continue;
   requests.push({caseId:item.id,sourceType,start:date(task.windowStart),end:date(task.windowEnd)});owner.push(sourceType);
  }
  const sfi=[...new Set(item.tasks.sfi.flatMap(t=>{const stage=type(t.stage),sourceType=type(t.sourceType);return stage?[stage+(sourceType?' / '+sourceType:'')]:sourceType?[sourceType]:[]}))].sort();
  const review=item.reviewState==='VERIFIED_CURRENT_REVISION_RECEIPT'?type(item.reviewReceiptState):type(item.reviewState);
  const attempts=item.reviewState==='VERIFIED_CURRENT_REVISION_RECEIPT'&&Number.isSafeInteger(item.sourceRetrievalAttempts)&&Number(item.sourceRetrievalAttempts)>=0?Number(item.sourceRetrievalAttempts):null;
  cases.push({id:item.id,status:item.status,review,attempts,sfi,owner:[...new Set(owner)].sort()});
 }
 if(!cases.length)return null;
 cases.sort((a,b)=>a.id.localeCompare(b.id));
 const dedup=[...new Map(requests.map(r=>[caseReviewHash(r),r])).entries()].sort(([a],[b])=>a.localeCompare(b)).map(([,r])=>r);
 const digest=caseReviewHash({contract:CONTRACT,cases,requests:dedup});
 const next=Number.isFinite(Date.parse(queue.nextCheck))?new Date(queue.nextCheck).toISOString():'next scheduled check';
 const text=['System Friction Institute · Case attention','',
  `${cases.length} open cases · ${dedup.length} custodian evidence requirements.`,
  dedup.length?'Coordinate or supply the exact missing original or authorized retained copy through private intake. Record its observation/publication time and provenance. Do not email records or personal data.':'No explicit custodian input is currently established. SFI retains responsibility for the recorded acquisition work.',
  '',...cases.flatMap(c=>[`${c.status} · Source review: ${c.review??'pending'}${c.attempts===null?'':' · retrieval attempts: '+c.attempts}`,
    `SFI: ${c.sfi.length?c.sfi.join(', '):'Review the recorded acquisition requirements'}`,
    ...dedup.filter(r=>r.caseId===c.id).map(r=>`Custodian: ${r.sourceType} · ${r.start??'start not recorded'} to ${r.end??'end not recorded'}`),
    `https://www.systemfriction.org/reality-chain?case=${c.id}`,'']),
  `Next scheduled continuity check: ${next}. Observation windows are not submission deadlines; check the case for its actual work deadline when assigned.`].join('\n');
 return {digest,caseCount:cases.length,requestCount:dedup.length,subject:SUBJECT,text};
}

export function projectFounderAlertDelivery(records:readonly AlertRecord[]){
 const latestClaim=[...records].reverse().find(r=>r.state==='CLAIMED');
 const latest=latestClaim?records.filter(r=>r.digest===latestClaim.digest).at(-1):records.at(-1);
 if(!latest)return {state:'NO_EXTERNAL_RECEIPT',at:null as string|null,providerId:null as string|null,requestCount:0,caseCount:0};
 const claim=records.find(r=>r.digest===latest.digest&&r.state==='CLAIMED');
 const same=records.filter(r=>r.digest===latest.digest);
 const provider=same.find(r=>r.state==='PROVIDER_ACCEPTED');
 const status=same.filter(r=>r.providerEvent).at(-1);
 const state=latest.state==='PROVIDER_READBACK_UNAVAILABLE'?'PROVIDER_READBACK_UNAVAILABLE':status?.providerEvent==='delivered'?'DELIVERED':status?.providerEvent?('PROVIDER_'+status.providerEvent.toUpperCase()):latest.state==='CLAIMED'?'CLAIMED_OUTCOME_PENDING':latest.state;
 return {state,at:(latest.state==='PROVIDER_READBACK_UNAVAILABLE'?latest:status??latest).recordedAt,providerId:provider?.providerId??null,requestCount:claim?.requestCount??latest.requestCount??0,caseCount:claim?.caseCount??latest.caseCount??0};
}
function event(founderId:string,recipientHash:string,digest:string,state:string,at:string,extra:Partial<AlertRecord>={},idMaterial:unknown=[digest,state]):AlertEvent{
 const eventName=state==='CLAIMED'?CLAIM:['PROVIDER_EVENT_OBSERVED','PROVIDER_READBACK_UNAVAILABLE'].includes(state)?OBSERVED:RECEIPT;
 return {eventId:caseReviewId([CONTRACT,founderId,recipientHash,idMaterial]),eventName,epistemicClass:'derived',confidence:0,occurredAt:at,logbookId:logbook(founderId),
  source:{sourceId:SOURCE,sourceType:'institutional_founder_alert'},payload:{contract:CONTRACT,founderId,recipientHash,digest,state,recordedAt:at,...extra}};
}
const terminalProviderStates=new Set(['delivered','bounced','failed','complained','canceled','suppressed','opened','clicked']);
const allowedProviderStates=new Set([...terminalProviderStates,'sent','delivery_delayed','scheduled','queued']);
const result=(state:string,ok=true,requestCount=0)=>({state,ok,requestCount});
export async function runFounderAlertLane(config:AlertConfig,at:string,deps:Dependencies){
 const recipient=config.recipient.trim().toLowerCase();
 if(!recipient||!config.from.trim()||!config.apiKey.trim())return result('NOT_CONFIGURED');
 const founderId=canonicalFounderUserId({email:recipient});
 if(!founderId)return result('RECIPIENT_NOT_VERIFIED',false);
 const user=row(await deps.readUser(founderId));
 if(user.id!==founderId||String(user.email??'').trim().toLowerCase()!==recipient||!hasVerifiedEmail(user)||user.banned_until&&Date.parse(String(user.banned_until))>Date.parse(at))return result('RECIPIENT_NOT_VERIFIED',false);
 const recipientHash=caseReviewHash(recipient);
 const history=await deps.readHistory(founderId,recipientHash);
 if(!history)return result('ALERT_LEDGER_UNAVAILABLE',false);
 // Resolve at most one previously accepted provider receipt per heartbeat.
 // Provider acceptance and recipient-server delivery are distinct.
 const pending=history.filter(r=>r.state==='PROVIDER_ACCEPTED'&&uuid(r.providerId)).reverse().find(r=>!history.some(x=>x.digest===r.digest&&x.providerEvent&&terminalProviderStates.has(x.providerEvent)));
 let deliveryState:string|null=null,deliveryRecorded=false;
 if(pending&&uuid(pending.providerId)){
  const observed=await deps.lookup(config,pending.providerId).catch(()=>null);
  if(observed&&allowedProviderStates.has(observed)){
   deliveryState=observed;
   if(!history.some(x=>x.digest===pending.digest&&x.providerEvent===observed)){
    const recorded=await deps.record(event(founderId,recipientHash,pending.digest,'PROVIDER_EVENT_OBSERVED',at,{providerId:pending.providerId,providerEvent:observed,requestCount:pending.requestCount,caseCount:pending.caseCount},[pending.digest,'PROVIDER_EVENT',observed]));
    if(!recorded)return {...result('DELIVERY_RECEIPT_WRITE_FAILED',false),deliveryState,deliveryRecorded};
    deliveryRecorded=true;
   }
  }else{
   deliveryState='READBACK_UNAVAILABLE';
   const last=history.filter(r=>r.digest===pending.digest).at(-1);
   if(last?.state!=='PROVIDER_READBACK_UNAVAILABLE'){
    const recorded=await deps.record(event(founderId,recipientHash,pending.digest,'PROVIDER_READBACK_UNAVAILABLE',at,{providerId:pending.providerId,requestCount:pending.requestCount,caseCount:pending.caseCount},[pending.digest,'READBACK_UNAVAILABLE',at.slice(0,10)]));
    if(!recorded)return {...result('DELIVERY_RECEIPT_WRITE_FAILED',false),deliveryState,deliveryRecorded};
    deliveryRecorded=true;
   }
  }
 }
 const queue=await deps.readQueue(founderId,at);
 if(queue.state!=='OBSERVED')return {...result('CASE_QUEUE_UNAVAILABLE',false),deliveryState,deliveryRecorded};
 const alert=buildFounderAlertDigest(queue);
 if(!alert)return {...result('NO_ACTIVE_CASE_ALERT'),deliveryState,deliveryRecorded};
 // An immutable claim is retained even on ambiguous network outcome. Never
 // resend the same digest merely because a provider receipt is missing.
 if(history.some(x=>x.digest===alert.digest&&x.state==='CLAIMED')){
  const accepted=history.some(x=>x.digest===alert.digest&&x.state==='PROVIDER_ACCEPTED');
  return {...result(accepted?'ALREADY_CLAIMED':'PREVIOUS_ALERT_OUTCOME_UNRESOLVED',accepted,alert.requestCount),deliveryState,deliveryRecorded};
 }
 const claim=event(founderId,recipientHash,alert.digest,'CLAIMED',at,{requestCount:alert.requestCount,caseCount:alert.caseCount});
 if(!await deps.claim(claim))return {...result('CLAIM_NOT_ACQUIRED',false,alert.requestCount),deliveryState,deliveryRecorded};
 const send=await deps.send(config,alert).catch(()=>({state:'PROVIDER_OUTCOME_UNKNOWN' as const,providerId:null}));
 const state=send.state==='PROVIDER_ACCEPTED'&&!uuid(send.providerId)?'PROVIDER_OUTCOME_UNKNOWN':send.state;
 const receipt=event(founderId,recipientHash,alert.digest,state,new Date().toISOString(),{providerId:uuid(send.providerId)?send.providerId:null,requestCount:alert.requestCount,caseCount:alert.caseCount,...('httpStatus' in send&&typeof send.httpStatus==='number'?{providerHttpStatus:send.httpStatus}:{})});
 if(!await deps.record(receipt))return {...result('PROVIDER_RECEIPT_WRITE_FAILED',false,alert.requestCount),deliveryState,deliveryRecorded,claimRecorded:true,providerReceiptRecorded:false};
 return {...result(state,state==='PROVIDER_ACCEPTED',alert.requestCount),deliveryState,deliveryRecorded,claimRecorded:true,providerReceiptRecorded:true};
}

async function readVerifiedHistory(founderId:string,recipientHash:string,db=createServiceSupabaseClient()):Promise<AlertRecord[]|null>{
 const response=await db.from('epistemic_events').select('event_id,event_name,logbook_id,epistemic_class,schema_version,source,actor_id,confidence,payload,checksum,lineage,uncertainty,hash_prev,hash_self,occurred_at,created_at')
  .eq('logbook_id',logbook(founderId)).in('event_name',[CLAIM,RECEIPT,OBSERVED]).order('sequence',{ascending:false}).limit(100);
 if(response.error)return null;
 const history:AlertRecord[]=[];
 for(const value of (response.data??[]).reverse()){
  const r=row(value),p=row(r.payload);
  if(r.actor_id!==null||r.logbook_id!==logbook(founderId)||r.epistemic_class!=='derived'||row(r.source).sourceId!==SOURCE||p.contract!==CONTRACT||p.founderId!==founderId||p.recipientHash!==recipientHash||!digestOf(p.digest)||(p.state==='CLAIMED'?r.event_name!==CLAIM:['PROVIDER_EVENT_OBSERVED','PROVIDER_READBACK_UNAVAILABLE'].includes(String(p.state))?r.event_name!==OBSERVED:!['PROVIDER_ACCEPTED','PROVIDER_REJECTED','PROVIDER_OUTCOME_UNKNOWN'].includes(String(p.state))||r.event_name!==RECEIPT)||!verifyContinuityEvent(r))return null;
  history.push(p as unknown as AlertRecord);
 }
 return history;
}

const configFromEnv=():AlertConfig=>({recipient:process.env.SFI_FOUNDER_ALERT_RECIPIENT??'',from:process.env.EMAIL_FROM??'',apiKey:process.env.RESEND_API_KEY??''});
async function sendResend(config:AlertConfig,alert:NonNullable<ReturnType<typeof buildFounderAlertDigest>>):Promise<SendResult>{
 try{
  const response=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
   headers:{Authorization:'Bearer '+config.apiKey.trim(),'Content-Type':'application/json','Idempotency-Key':'sfi-case-alert/'+alert.digest},
   body:JSON.stringify({from:config.from.trim(),to:[config.recipient.trim().toLowerCase()],subject:alert.subject,text:alert.text})});
  if(!response.ok)return {state:response.status>=500?'PROVIDER_OUTCOME_UNKNOWN':'PROVIDER_REJECTED',providerId:null,httpStatus:response.status};
  const data=row(await response.json());return uuid(data.id)?{state:'PROVIDER_ACCEPTED',providerId:data.id}:{state:'PROVIDER_OUTCOME_UNKNOWN',providerId:null};
 }catch{return {state:'PROVIDER_OUTCOME_UNKNOWN',providerId:null};}
}
async function lookupResend(config:AlertConfig,id:string){
 if(!uuid(id))return null;
 const response=await fetch('https://api.resend.com/emails/'+id,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+config.apiKey.trim()}});
 if(!response.ok)return null;
 const data=row(await response.json()),to=data.to;
 return data.id===id&&Array.isArray(to)&&to.length===1&&String(to[0]).toLowerCase()===config.recipient.trim().toLowerCase()&&data.subject===SUBJECT&&(!Array.isArray(data.cc)||!data.cc.length)&&(!Array.isArray(data.bcc)||!data.bcc.length)&&typeof data.last_event==='string'&&allowedProviderStates.has(data.last_event)?data.last_event:null;
}

/** Existing scheduled heartbeat owns delivery; no new cron, table or model. */
export async function runScheduledFounderCaseAlerts(at=new Date().toISOString()){
 const config=configFromEnv();
 if(!config.recipient.trim()||!config.from.trim()||!config.apiKey.trim())return result('NOT_CONFIGURED');
 const db=createServiceSupabaseClient(),append=async(e:AlertEvent)=>(await appendEpistemicEvent(e)).ok;
 return runFounderAlertLane(config,at,{readUser:async id=>{const read=await db.auth.admin.getUserById(id);return read.error?null:read.data.user;},
  readQueue:readRootCaseAttention,readHistory:(id,hash)=>readVerifiedHistory(id,hash,db),claim:append,record:append,send:sendResend,lookup:lookupResend});
}

/** Read-only ROOT projection of actual notification receipts; never sends. */
export async function readFounderCaseAlertDelivery(userId:string){
 const config=configFromEnv(),recipient=config.recipient.trim().toLowerCase();
 if(!recipient||canonicalFounderUserId({email:recipient})!==userId)return projectFounderAlertDelivery([]);
 try{
  const history=await readVerifiedHistory(userId,caseReviewHash(recipient));
  return history?projectFounderAlertDelivery(history):{state:'READ_UNAVAILABLE',at:null,providerId:null,requestCount:0,caseCount:0};
 }catch{return {state:'READ_UNAVAILABLE',at:null,providerId:null,requestCount:0,caseCount:0};}
}
