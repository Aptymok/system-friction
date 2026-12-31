import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { appendEpistemicEvent, hashEpistemicEvent } from '@/memory/events/eventStore';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { canonicalizeEventPayload, type EpistemicClass } from '../../../packages/events/src/schema';
import { SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY } from './convergedRegistry';
import { SFI_COGNITIVE_PASSPORT_VERSION } from './cognitivePassportRegistry';
import { parseExplicitUtcInstant } from '@/core/cycle/universalReturnContrastIdempotency';
import type { KernelContext } from './kernelContext';

type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const text=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():null;
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(canonicalizeEventPayload(v))).digest('hex');
const date=(v:unknown)=>parseExplicitUtcInstant(v)?.canonical??null;
const micros=(v:unknown)=>parseExplicitUtcInstant(v)?.microseconds??null;
const TENANT_SCOPE=Symbol('trusted-tenant-agent-continuity');
const AGENT_RUN_REVISION=Symbol('trusted-finalized-run-revision');
export const CONTINUITY_CONTRACT='SFI-AGENT-CONTINUITY-1.0';
const INSTITUTIONAL_SCOPE=Symbol('trusted-institutional-continuity');
export type AgentScope={tenantId:string;ownerId:string;kind:'TENANT_OWNER'}|{namespace:'SFI_INSTITUTIONAL_RUNTIME';ownerId:'sfi_institutional_cycle';kind:'INSTITUTIONAL_SYSTEM'};
export const INSTITUTIONAL_AGENT_SCOPE=Object.freeze({namespace:'SFI_INSTITUTIONAL_RUNTIME',ownerId:'sfi_institutional_cycle',kind:'INSTITUTIONAL_SYSTEM'} as const);
/** Called only by the authorized institutional server entry; symbol is never JSON-serializable or accepted from request metadata. */
export function establishInstitutionalAgentScope(context:KernelContext):KernelContext {
  if(context.currentEvent!=='SFI_INSTITUTIONAL_CYCLE'||!context.logbookId.startsWith('institutional-cycle:'))throw new Error('SFI_AGENT_INSTITUTIONAL_SCOPE_INVALID');
  return Object.assign(context,{[INSTITUTIONAL_SCOPE]:true});
}
export function establishTenantAgentScope(context:KernelContext,authenticated:{tenantId:string;ownerId:string}):KernelContext {
  if(!text(authenticated.tenantId)||!text(authenticated.ownerId)||context.metadata.tenantId!==authenticated.tenantId)throw new Error('SFI_AGENT_TENANT_SCOPE_INVALID');
  return Object.assign(context,{[TENANT_SCOPE]:Object.freeze({kind:'TENANT_OWNER' as const,tenantId:authenticated.tenantId,ownerId:authenticated.ownerId})});
}
export function agentScope(context:KernelContext):AgentScope|null {
  if((context as KernelContext & {[INSTITUTIONAL_SCOPE]?:boolean})[INSTITUTIONAL_SCOPE]===true)return INSTITUTIONAL_AGENT_SCOPE;
  return (context as KernelContext & {[TENANT_SCOPE]?:AgentScope})[TENANT_SCOPE]??null;
}
export function stableAgentIdentity(scope:AgentScope,agentId:string) {
  return sha({contract:CONTINUITY_CONTRACT,scope,agentId});
}
/** Only the server reader of a verified prior completed run may bind this. */
export function bindAgentRunRevision(context:KernelContext,revision:string|null){return Object.assign(context,{[AGENT_RUN_REVISION]:revision});}
export function agentRunRevision(context:KernelContext){return (context as KernelContext&{[AGENT_RUN_REVISION]?:string|null})[AGENT_RUN_REVISION]??null;}
export function invocationIdentity(identity:string,context:KernelContext){
  const broker=row(context.metadata.capabilityBroker);
  const revision=context.metadata.executionRequestSource==='CAPABILITY_BROKER'&&text(broker.requestId)===text(context.metadata.executionId)?text(broker.requestId):null;
  const runRevision=agentRunRevision(context);
  return sha({identity,cycleId:context.cycleId,taskId:context.taskId??null,logbookId:context.logbookId,revision,...(runRevision?{runRevision}:{})});
}
export type PriorReceipt={eventId:string;hash:string;executionId:string;occurredAt:string;availableAt:string;status:'EXECUTED'|'SKIPPED'};
export type AgentContinuity={
  contract:typeof CONTINUITY_CONTRACT;identity:string;invocationId:string;claimEventId:string;receiptEventId:string;
  executionId:string;passportVersion:string;sourceCutoff:string;predecessor:PriorReceipt|null;runRevision?:string;
  scopeKind:AgentScope['kind'];state:'DORMANT_NEW'|'RESUMED';boundary:'ROLE_IDENTITY_NOT_CONSCIOUSNESS_OR_AUTHORITY';
};

/** Recompute exact canonical event hash, not just trust a nonempty hash field. */
export function verifyContinuityEvent(value:unknown):boolean{
  const e=row(value),exact=micros(e.occurred_at),occurredAt=exact===null?null:new Date(Number(exact/1000n)).toISOString();
  if(exact!==null&&exact%1000n!==0n)return false; // writer hashes UTC milliseconds, never truncate an unrecognized timestamp
  if(!occurredAt||!text(e.event_id)||!text(e.event_name)||!text(e.logbook_id)||!text(e.schema_version)||!text(e.checksum)||!text(e.hash_self)) return false;
  try{return sha(e.payload)===e.checksum&&hashEpistemicEvent({
    eventId:String(e.event_id),eventName:String(e.event_name),logbookId:String(e.logbook_id),schemaVersion:String(e.schema_version),
    epistemicClass:e.epistemic_class as EpistemicClass,source:e.source as {sourceId:string;sourceType:string},
    confidence:e.confidence===null?null:Number(e.confidence),payload:e.payload,checksum:String(e.checksum),
    lineage:Array.isArray(e.lineage)?e.lineage:[],uncertainty:typeof e.uncertainty==='string'?e.uncertainty:undefined,
    occurredAt,hashPrev:typeof e.hash_prev==='string'?e.hash_prev:null,
  })===e.hash_self}catch{return false}
}

export function verifiedPrior(value:unknown,identity:string,agentId:string,cutoff:string):PriorReceipt|null {
  const e=row(value),p=row(e.payload),c=row(p.continuity),s=row(e.source);
  const occurredAt=date(e.occurred_at),availableAt=date(e.created_at),executionId=text(p.executionId);
  if(!verifyContinuityEvent(e)||c.contract!==CONTINUITY_CONTRACT||c.identity!==identity||
     c.receiptEventId!==e.event_id||s.sourceId!==agentId||!executionId||c.executionId!==executionId||
     !occurredAt||!availableAt||micros(cutoff)===null||micros(occurredAt)!>micros(cutoff)!||micros(availableAt)!>micros(cutoff)!||
     !['SFI_AGENT_EXECUTED','SFI_AGENT_SKIPPED'].includes(String(e.event_name))) return null;
  return {eventId:String(e.event_id),hash:String(e.hash_self),executionId,occurredAt,availableAt,status:e.event_name==='SFI_AGENT_EXECUTED'?'EXECUTED':'SKIPPED'};
}

export type ContinuityReaderWriter={
  prior:(identity:string,cutoff:string)=>Promise<unknown|null>;
  get:(eventId:string)=>Promise<unknown|null>;
  claim:(input:Parameters<typeof appendEpistemicEvent>[0])=>Promise<{ok:boolean;data?:{event_id:string}}>;
};
function database():ContinuityReaderWriter{
  const db=createServiceSupabaseClient();
  return {
    async prior(identity,cutoff){
      const r=await db.from('epistemic_events').select('*')
       .in('event_name',['SFI_AGENT_EXECUTED','SFI_AGENT_SKIPPED'])
       .eq('payload->continuity->>identity',identity)
       .lte('occurred_at',cutoff).lte('created_at',cutoff)
       .order('sequence',{ascending:false}).limit(1).maybeSingle();
      if(r.error) throw new Error('SFI_AGENT_CONTINUITY_PRIOR_READ_FAILED');
      return r.data;
    },
    async get(id){const r=await db.from('epistemic_events').select('*').eq('event_id',id).maybeSingle();
      if(r.error) throw new Error('SFI_AGENT_CONTINUITY_READ_FAILED');return r.data;},
    claim:appendEpistemicEvent,
  };
}
export async function prepareAgentContinuity(agentId:string,context:KernelContext,now:number,store?:ContinuityReaderWriter):Promise<AgentContinuity|null>{
  const scope=agentScope(context);
  if(!scope) return null; // no inheritance or asserted identity on unscoped legacy paths.
  if(!SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.some(a=>a.id===agentId))throw new Error('SFI_AGENT_CONTINUITY_UNREGISTERED');
  if(!text(context.cycleId)||!text(context.logbookId))throw new Error('SFI_AGENT_CONTINUITY_TASK_SCOPE_REQUIRED');
  const identity=stableAgentIdentity(scope,agentId),invocationId=invocationIdentity(identity,context);
  const claimEventId='agent-claim:'+invocationId,receiptEventId='agent-receipt:'+invocationId;
  const nowIso=new Date(now).toISOString(),declaredCutoff=context.metadata.cognitiveSpineSourceCutoff??context.metadata.sourceCutoff;
  const sourceCutoff=declaredCutoff===undefined?nowIso:date(declaredCutoff);
  if(!sourceCutoff||micros(sourceCutoff)!>micros(nowIso)!)throw new Error('SFI_AGENT_CONTINUITY_CUTOFF_INVALID');
  const io=store??database();
  if(await io.get(claimEventId)){
    // No replay of effects after a lost checkpoint, even when the terminal receipt
    // is present. Only an independently verified checkpoint can resume its outputs.
    throw new Error('SFI_AGENT_CONTINUITY_INVOCATION_ALREADY_CLAIMED_REVIEW_OR_CHECKPOINT_REQUIRED');
  }
  const candidate=await io.prior(identity,sourceCutoff);
  const predecessor=candidate?verifiedPrior(candidate,identity,agentId,sourceCutoff):null;
  if(candidate&&!predecessor)throw new Error('SFI_AGENT_CONTINUITY_PREDECESSOR_UNVERIFIED');
  if(predecessor){
    const event=row(candidate), c=row(row(event.payload).continuity);
    const claimId=text(c.claimEventId);
    const claim=claimId?await io.get(claimId):null;
    const cp=row(row(row(claim).payload).continuity);
    const claimAt=micros(row(claim).occurred_at),claimAvailable=micros(row(claim).created_at),receiptAt=micros(event.occurred_at);
    if(claimAt===null||claimAvailable===null||receiptAt===null||claimAt>claimAvailable||claimAvailable>receiptAt||!Number.isSafeInteger(Number(row(claim).sequence))||!Number.isSafeInteger(Number(event.sequence))||Number(row(claim).sequence)<1)throw new Error('SFI_AGENT_CONTINUITY_PREDECESSOR_CHRONOLOGY_UNVERIFIED');
    if(!claim||!verifyContinuityEvent(claim)||row(claim).event_name!=='SFI_AGENT_INVOCATION_CLAIMED'||cp.identity!==identity||cp.invocationId!==c.invocationId||cp.executionId!==predecessor.executionId||cp.receiptEventId!==predecessor.eventId||!Array.isArray(event.lineage)||!event.lineage.includes(claimId)||Number(row(claim).sequence)>=Number(event.sequence))throw new Error('SFI_AGENT_CONTINUITY_PREDECESSOR_CLAIM_UNVERIFIED');
  }
  // New invocation identifier remains distinct from stable role identity. Keep
  // existing queued/manual correlation ID if already assigned by its authority.
  const previousInvocation=row(context.metadata.agentContinuity);
  const suppliedExecutionId=text(context.metadata.executionId);
  const externallyCorrelated=['ROOT_MANUAL','QUEUE_WORKER','EXTERNAL_API','CAPABILITY_BROKER','MCP_AUTHENTICATED'].includes(String(context.metadata.executionRequestSource));
  const executionId=suppliedExecutionId&&(externallyCorrelated||previousInvocation.executionId!==suppliedExecutionId)?suppliedExecutionId:randomUUID();
  const continuity:AgentContinuity={contract:CONTINUITY_CONTRACT,identity,invocationId,claimEventId,receiptEventId,
    executionId,passportVersion:SFI_COGNITIVE_PASSPORT_VERSION,sourceCutoff,predecessor,...(agentRunRevision(context)?{runRevision:agentRunRevision(context)!}:{}),scopeKind:scope.kind,
    state:predecessor?'RESUMED':'DORMANT_NEW',boundary:'ROLE_IDENTITY_NOT_CONSCIOUSNESS_OR_AUTHORITY'};
  const result=await io.claim({eventId:claimEventId,eventName:'SFI_AGENT_INVOCATION_CLAIMED',epistemicClass:'observed',confidence:1,
    occurredAt:nowIso,logbookId:context.logbookId,source:{sourceId:agentId,sourceType:'runtime'},
    lineage:[...(predecessor?[predecessor.eventId]:[]),...(continuity.runRevision?[continuity.runRevision]:[])],payload:{continuity,cycleId:context.cycleId,taskId:context.taskId??null}});
  if(!result.ok||result.data?.event_id!==claimEventId)throw new Error('SFI_AGENT_CONTINUITY_CLAIM_NOT_ACKNOWLEDGED');
  return continuity;
}
