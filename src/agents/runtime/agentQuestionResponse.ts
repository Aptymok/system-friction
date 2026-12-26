import 'server-only';
import {createHash} from 'node:crypto';
import {appendEpistemicEvent} from '@/memory/events/eventStore';
import {createServiceSupabaseClient} from '@/integrations/supabase/server';
import {parseExplicitUtcInstant} from '@/core/cycle/universalReturnContrastIdempotency';
import {CONTINUITY_CONTRACT,stableAgentIdentity,verifyContinuityEvent} from './agentContinuity';

type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const bounded=(v:unknown,max=500)=>typeof v==='string'&&v.trim()&&v.trim().length<=max?v.trim():null;
export type AgentQuestion={claimEventId:string;eventId:string;agentId:string;identity:string;cycleId:string;logbookId:string;question:string;purpose:string;uncertainty:string;evidenceRefs:string[];occurredAt:string;availableAt:string};
export function projectVerifiedInstitutionalQuestion(value:unknown):AgentQuestion|null{
 const e=row(value),p=row(e.payload),c=row(p.continuity),j=row(p.journal),q=row(j.curiosityQuestion),s=row(e.source);
 const id=bounded(e.event_id),agentId=bounded(s.sourceId),cycleId=bounded(p.cycleId),logbookId=bounded(e.logbook_id);
 const insight=row(row(p.metadata).agentInsight), iq=row(insight.curiosityQuestion), claimEventId=bounded(c.claimEventId);
 const question=bounded(q.question),purpose=bounded(q.purpose),uncertainty=bounded(q.uncertainty),occurredAt=bounded(e.occurred_at),availableAt=bounded(e.created_at);
 const available=parseExplicitUtcInstant(availableAt),occurred=parseExplicitUtcInstant(occurredAt);
 const evidenceRefs=q.evidenceRefs;
 if(!verifyContinuityEvent(e)||e.event_name!=='SFI_AGENT_EXECUTED'||c.contract!==CONTINUITY_CONTRACT||c.scopeKind!=='INSTITUTIONAL_SYSTEM'||
   !id||!claimEventId||!Array.isArray(e.lineage)||!e.lineage.includes(claimEventId)||j.contract!=='SFI-AGENT-OPERATIONAL-JOURNAL-1.0'||insight.status!=='COMPLETE'||insight.agentId!==agentId||p.llmAugmentationStatus!=='COMPLETE'||iq.question!==q.question||iq.purpose!==q.purpose||iq.uncertainty!==q.uncertainty||!id||!agentId||!cycleId||!logbookId||!logbookId.startsWith('institutional-cycle:')||c.receiptEventId!==id||!question||!purpose||!uncertainty||!occurredAt||!availableAt||
   !available||!occurred||occurred.microseconds>available.microseconds||available.microseconds>BigInt(Date.now())*1000n||
   !Array.isArray(evidenceRefs)||JSON.stringify(iq.evidenceRefs)!==JSON.stringify(evidenceRefs)||evidenceRefs.length>8||!evidenceRefs.every(v=>bounded(v,300))||
   c.identity!==stableAgentIdentity({namespace:'SFI_INSTITUTIONAL_RUNTIME',ownerId:'sfi_institutional_cycle',kind:'INSTITUTIONAL_SYSTEM'},agentId))return null;
 return {claimEventId,eventId:id,agentId,identity:String(c.identity),cycleId,logbookId,question,purpose,uncertainty,evidenceRefs:evidenceRefs as string[],occurredAt,availableAt};
}
export async function verifyInstitutionalQuestionWithClaim(value:unknown,get:(id:string)=>Promise<unknown|null>):Promise<AgentQuestion|null>{
 const q=projectVerifiedInstitutionalQuestion(value);if(!q)return null;
 const receipt=row(value),execution=row(receipt.payload),continuity=row(execution.continuity);
 const claim=row(await get(q.claimEventId)),cp=row(row(claim.payload).continuity);
 const claimAt=parseExplicitUtcInstant(claim.occurred_at),claimAvailable=parseExplicitUtcInstant(claim.created_at),questionAt=parseExplicitUtcInstant(q.occurredAt);
 if(!claimAt||!claimAvailable||!questionAt||claimAt.microseconds>claimAvailable.microseconds||claimAvailable.microseconds>questionAt.microseconds||!Number.isSafeInteger(Number(claim.sequence))||!Number.isSafeInteger(Number(receipt.sequence))||Number(claim.sequence)<1)return null;
 if(!verifyContinuityEvent(claim)||claim.event_name!=='SFI_AGENT_INVOCATION_CLAIMED'||claim.logbook_id!==q.logbookId||
   row(claim.source).sourceId!==q.agentId||cp.scopeKind!=='INSTITUTIONAL_SYSTEM'||cp.identity!==q.identity||
   cp.invocationId!==continuity.invocationId||cp.receiptEventId!==q.eventId||cp.executionId!==execution.executionId||
   row(claim.payload).cycleId!==q.cycleId||Number(claim.sequence)>=Number(receipt.sequence))return null;
 return q;
}
export type QuestionStore={get:(id:string)=>Promise<unknown|null>;append:(input:Parameters<typeof appendEpistemicEvent>[0])=>Promise<{ok:boolean;data?:{event_id:string}}>}
function store():QuestionStore{
 const db=createServiceSupabaseClient();
 return {async get(id){const r=await db.from('epistemic_events').select('*').eq('event_id',id).maybeSingle();if(r.error)throw new Error('QUESTION_READ_FAILED');return r.data;},append:appendEpistemicEvent};
}
/** Authenticated ROOT actor is bound by route. Institutional-only; tenant questions need a membership-verified separate ingress. */
export async function appendInstitutionalQuestionAnswer(input:{questionEventId:string;actorId:string;answer:string;language:'en'},io?:QuestionStore){
 const questionId=bounded(input.questionEventId),actorId=bounded(input.actorId),answer=bounded(input.answer,4000);
 if(!questionId||!actorId||!answer||input.language!=='en')throw new Error('QUESTION_RESPONSE_INPUT_INVALID');
 const db=io??store(),question=await verifyInstitutionalQuestionWithClaim(await db.get(questionId),db.get);
 if(!question)throw new Error('QUESTION_NOT_VERIFIED_IN_SCOPE');
 if(actorId===question.agentId||actorId===question.identity||actorId==='sfi_institutional_cycle')throw new Error('QUESTION_ANSWER_ACTOR_NOT_DISTINCT');
 const digest=createHash('sha256').update(JSON.stringify([questionId,actorId,'en',answer])).digest('hex');
 const eventId='agent-answer:'+digest;
 const matching=(existing:unknown)=>{
   const e=row(existing),p=row(e.payload);
   return verifyContinuityEvent(e)&&e.event_name==='SFI_AGENT_QUESTION_ANSWERED'&&e.logbook_id===question.logbookId&&Array.isArray(e.lineage)&&e.lineage.includes(questionId)&&p.questionEventId===questionId&&p.actorId===actorId&&p.answer===answer&&p.language==='en';
 };
 const existing=await db.get(eventId);
 if(existing){if(matching(existing))return {eventId,duplicate:true};throw new Error('QUESTION_ANSWER_ID_COLLISION');}
 const receipt=await db.append({eventId,eventName:'SFI_AGENT_QUESTION_ANSWERED',epistemicClass:'declared',confidence:1,
   source:{sourceId:actorId,sourceType:'root_authenticated_response'},logbookId:question.logbookId,lineage:[questionId],occurredAt:new Date().toISOString(),
   payload:{questionEventId:questionId,agentIdentity:question.identity,agentId:question.agentId,cycleId:question.cycleId,actorId,answer,language:'en',boundary:'ACTOR_DECLARATION_NOT_EVIDENCE_PERMISSION_CANON_OR_PERSONAL_FACT'}});
 if(!receipt.ok||receipt.data?.event_id!==eventId){
   if(matching(await db.get(eventId)))return {eventId,duplicate:true};
   throw new Error('QUESTION_ANSWER_NOT_ACKNOWLEDGED');
 }
 return {eventId,duplicate:false};
}

export type VerifiedFounderAnswer={eventId:string;questionEventId:string;agentIdentity:string;answer:string;language:'en';occurredAt:string;availableAt:string;boundary:'DECLARED_ACTOR_RESPONSE_NOT_EVIDENCE_OR_AUTHORITY'};
export async function projectVerifiedAnswer(value:unknown,identity:string,cutoff:string,get:(id:string)=>Promise<unknown|null>):Promise<VerifiedFounderAnswer|null>{
 const e=row(value),p=row(e.payload),s=row(e.source),a=bounded(p.answer,4000),qid=bounded(p.questionEventId),actor=bounded(p.actorId);
 const at=parseExplicitUtcInstant(e.occurred_at),available=parseExplicitUtcInstant(e.created_at),limit=parseExplicitUtcInstant(cutoff);
 if(!verifyContinuityEvent(e)||e.event_name!=='SFI_AGENT_QUESTION_ANSWERED'||e.epistemic_class!=='declared'||p.agentIdentity!==identity||!a||!qid||!actor||s.sourceId!==actor||s.sourceType!=='root_authenticated_response'||p.language!=='en'||!at||!available||!limit||at.microseconds>available.microseconds||at.microseconds>limit.microseconds||available.microseconds>limit.microseconds||!Array.isArray(e.lineage)||!e.lineage.includes(qid))return null;
 const questionRow=row(await get(qid));
 const question=await verifyInstitutionalQuestionWithClaim(questionRow,get);
 if(!question||question.identity!==identity||question.logbookId!==e.logbook_id||actor===question.agentId||actor===identity||actor==='sfi_institutional_cycle')return null;
 const questionAt=parseExplicitUtcInstant(question.occurredAt),questionAvailable=parseExplicitUtcInstant(question.availableAt);
 if(!questionAt||!questionAvailable||questionAt.microseconds>questionAvailable.microseconds||questionAvailable.microseconds>at.microseconds||!Number.isSafeInteger(Number(questionRow.sequence))||!Number.isSafeInteger(Number(e.sequence))||Number(questionRow.sequence)<1||Number(questionRow.sequence)>=Number(e.sequence))return null;
 const expected='agent-answer:'+createHash('sha256').update(JSON.stringify([qid,actor,'en',a])).digest('hex');
 if(e.event_id!==expected)return null;
 return {eventId:expected,questionEventId:qid,agentIdentity:identity,answer:a,language:'en',occurredAt:at.canonical,availableAt:available.canonical,boundary:'DECLARED_ACTOR_RESPONSE_NOT_EVIDENCE_OR_AUTHORITY'};
}
export async function readVerifiedFounderAnswers(input:{identity:string;cutoff:string;questionEventId?:string;limit?:number}){
 const db=createServiceSupabaseClient(),io=store();
 let query=db.from('epistemic_events').select('*').eq('event_name','SFI_AGENT_QUESTION_ANSWERED').eq('payload->>agentIdentity',input.identity)
  .lte('created_at',input.cutoff).lte('occurred_at',input.cutoff);
 if(input.questionEventId)query=query.eq('payload->>questionEventId',input.questionEventId);
 const r=await query.order('sequence',{ascending:false}).limit(Math.min(20,Math.max(1,input.limit??3)));
 if(r.error)throw new Error('QUESTION_ANSWER_HISTORY_UNAVAILABLE');
 const answers:VerifiedFounderAnswer[]=[];
 for(const value of r.data??[]){const answer=await projectVerifiedAnswer(value,input.identity,input.cutoff,io.get);if(answer)answers.push(answer);}
 return answers;
}
