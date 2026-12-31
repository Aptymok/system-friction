import { createHash } from 'node:crypto';
import { agentScope } from './agentContinuity';
import type { SfiCapabilityRequest } from './capabilityBroker';
import type { KernelContext } from './kernelContext';

function row(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};}
const INSTITUTIONAL_REQUEST=Symbol('institutional-acceptance-request');
const CAPABILITY_REQUEST=Symbol('capability-acceptance-request');
type InstitutionalRequest=Readonly<{cycleId:string;taskId:string|null;purpose:string;sourceCutoff:string}>;
type CapabilityRequest=Readonly<{
  cycleId:string;requestId:string;requestedByCapabilityId:string;requestedCapabilityId:string;reason:string;
  requestedAt:string;declaredEvidenceRefs:readonly string[];requestedOutputs:readonly string[];
  requestEventId:string;dispositionEventId:string;requestHash:string;
}>;
type ScopedContext=KernelContext&{[INSTITUTIONAL_REQUEST]?:InstitutionalRequest;[CAPABILITY_REQUEST]?:CapabilityRequest};

/** The existing institutional server establishes the nonserializable scope first.
 * This declaration is the actual cycle's operational purpose, not a hypothesis or
 * an acceptance decision. It never changes actor metadata or grants authority. */
export function bindInstitutionalAcceptancePurpose(context:KernelContext,purpose:string,sourceCutoff:string):KernelContext {
  if(agentScope(context)?.kind!=='INSTITUTIONAL_SYSTEM'||!purpose.trim()||!context.cycleId||!sourceCutoff)
    throw new Error('INSTITUTIONAL_ACCEPTANCE_REQUEST_SCOPE_INVALID');
  return Object.assign(context,{[INSTITUTIONAL_REQUEST]:Object.freeze({
    cycleId:context.cycleId,taskId:context.taskId??null,purpose,sourceCutoff,
  })});
}

/** Called by the governed capability runtime only after persisted request and
 * ADMIT lineage plus grant validation. No raw grant nonce enters this marker. */
export function bindCapabilityAcceptanceRequest(context:KernelContext,request:SfiCapabilityRequest,lineage:{
  requestEventId:string;dispositionEventId:string;requestHash:string;
}):KernelContext {
  return Object.assign(context,{[CAPABILITY_REQUEST]:Object.freeze({
    cycleId:context.cycleId,requestId:request.requestId,requestedByCapabilityId:request.requestedByCapabilityId,
    requestedCapabilityId:request.requestedCapabilityId,reason:request.reason,requestedAt:request.requestedAt,
    declaredEvidenceRefs:Object.freeze([...request.availableEvidenceRefs]),requestedOutputs:Object.freeze([...request.requestedOutputs]),
    ...lineage,
  })});
}

/** A child request marker is invocation-local; never carry it to a different
 * executor or serialize it as checkpoint authority. */
export function clearCapabilityAcceptanceRequest(context:KernelContext):KernelContext {
  const {[CAPABILITY_REQUEST]:_child,...rest}=context as ScopedContext;
  return rest;
}

/** Restore the authenticated cycle's original invocation envelope before a
 * planned sibling runs. Child capability grants are kept only during the
 * adaptive recursion that actually owns them; they must not taint siblings. */
export function restorePlannedAcceptanceContext(context:KernelContext, original:KernelContext['metadata']):KernelContext {
 const clean=clearCapabilityAcceptanceRequest(context);
 return {...clean,metadata:{...clean.metadata,
   capabilityBroker:original.capabilityBroker,capabilityGrant:original.capabilityGrant,
   executionId:original.executionId,executionRequest:original.executionRequest,
   executionContractVersion:original.executionContractVersion,executionRequestSource:original.executionRequestSource,
   actorId:original.actorId,tenantId:original.tenantId,executionOwnerId:original.executionOwnerId,
 }};
}

/** Capture only the request that was present before execution. A generic
 * registry purpose is not substituted for a missing task-specific purpose. */
export function captureAcceptanceInput(context:KernelContext,now:number,agentId?:string){
 const meta=context.metadata??{},request=row(meta.executionRequest),params=row(request.parameters);
 const nonempty=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim().slice(0,5000):null;
 const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)])):v;
 const hash=(v:unknown)=>{try{return createHash('sha256').update(JSON.stringify(stable(v))).digest('hex');}catch{return null;}};
 const declared=(v:unknown)=>{const scalar=nonempty(v);if(scalar)return scalar;const h=Object.keys(row(v)).length?hash(v):null;return h?{sha256:h,boundary:'DECLARED_STRUCTURED_VALUE_DIGEST'}:null;};
 const scope=agentScope(context),bound=(context as ScopedContext)[CAPABILITY_REQUEST],institutional=(context as ScopedContext)[INSTITUTIONAL_REQUEST];
 const broker=row(meta.capabilityBroker);
 const child=bound&&meta.executionRequestSource==='CAPABILITY_BROKER'&&bound.cycleId===context.cycleId&&bound.requestedCapabilityId===agentId
   &&bound.requestId===meta.executionId&&bound.requestId===broker.requestId&&bound.requestHash===broker.requestHash
   &&bound.dispositionEventId===broker.dispositionEventId&&broker.disposition==='ADMIT'?bound:null;
 const institutionalTask=scope?.kind==='INSTITUTIONAL_SYSTEM'&&institutional?.cycleId===context.cycleId
   &&institutional.taskId===(context.taskId??null)?institutional:null;
 // A broker request is a new task. Do not inherit parent purpose, timeframe,
 // hypothesis or RETURN terms as if the child declared them. The broker's
 // requested outputs express desired relation types, not a RETURN contract.
 // Scope identity is not requester authority. Even trusted institutional context
 // cannot repair an unbound or mismatched child request with a parent declaration.
 const isUnboundBroker=!child&&(meta.executionRequestSource==='CAPABILITY_BROKER'||Boolean(bound)||Object.keys(broker).length>0);
 const useDeclaredRequest=!child&&!isUnboundBroker&&!institutionalTask;
 const time=useDeclaredRequest?row(request.timeRange??meta.timeRange):{};
 const actor=isUnboundBroker?null:nonempty(meta.actorId);
 const requesterKind=isUnboundBroker?'MISSING':child?'CAPABILITY':scope?.kind==='INSTITUTIONAL_SYSTEM'?'INSTITUTIONAL_SYSTEM'
   :actor&&scope?.kind==='TENANT_OWNER'?(meta.executionRequestSource==='ROOT_MANUAL'?'SCOPED_ROOT_ACTOR':
     meta.executionRequestSource==='QUEUE_WORKER'?'SCOPED_QUEUE_REQUESTER':meta.executionRequestSource==='EXTERNAL_API'?'SCOPED_EXTERNAL_PRINCIPAL':'SCOPED_ACTOR_DECLARATION')
     :actor?'ACTOR_DECLARED':'MISSING';
 const purpose=isUnboundBroker?null:child?nonempty(child.reason):institutionalTask?nonempty(institutionalTask.purpose):
   useDeclaredRequest?(nonempty(request.purpose)??nonempty(meta.objective)??nonempty(meta.question)):null;
 const requestedBy=isUnboundBroker?null:child?'capability:'+child.requestedByCapabilityId:scope?.kind==='INSTITUTIONAL_SYSTEM'?scope.ownerId:actor;
 const declaredEvidenceRefs=child?[...child.declaredEvidenceRefs]:null;
 const input=isUnboundBroker?[]:child?context.evidence.filter(e=>child.declaredEvidenceRefs.includes(e.id)):context.evidence;
 const inputEvidence=input.slice(0,100).map(e=>({id:e.id,sha256:hash(e)}));
 const inputEvidenceCount=child?child.declaredEvidenceRefs.length:input.length;
 const timeRange={from:nonempty(time.from),to:nonempty(time.to),timezone:nonempty(time.timezone)};
 const hypothesis=useDeclaredRequest?declared(params.hypothesis??meta.hypothesis):null;
 const contrast=useDeclaredRequest?declared(params.contrast??meta.contrast):null;
 const expectedReturn=useDeclaredRequest?declared(params.expectedReturn??meta.expectedReturn):null;
 const minimumReturn=useDeclaredRequest?declared(params.minimumReturn??meta.minimumReturn):null;
 const missingTerms=[
   !purpose?'PURPOSE_MISSING':null,!requestedBy?'REQUESTER_MISSING':null,
   !timeRange.from||!timeRange.to||!timeRange.timezone?'TIMEFRAME_UNDECLARED':null,
   !hypothesis||!contrast?'HYPOTHESIS_OR_CONTRAST_UNDECLARED':null,
   !expectedReturn||!minimumReturn?'RETURN_CONTRACT_UNDECLARED':null,
   !inputEvidenceCount||inputEvidenceCount!==inputEvidence.length||inputEvidence.some(e=>!e.id||!e.sha256)
     ||new Set(inputEvidence.map(e=>e.id)).size!==inputEvidence.length
     ||(declaredEvidenceRefs!==null&&new Set(declaredEvidenceRefs).size!==declaredEvidenceRefs.length)?'INPUT_EVIDENCE_UNRECONSTRUCTABLE':null,
 ].filter((v):v is string=>v!==null);
 return {recordedAt:new Date(now).toISOString(),purpose,requestedBy,requesterKind,
   executionScopeKind:scope?.kind??null,
   purposeScope:isUnboundBroker?'MISSING':child?'CAPABILITY_REQUEST':institutionalTask?'INSTITUTIONAL_CYCLE':useDeclaredRequest?'DECLARED_CONTEXT':'MISSING',
   brokerBindingStatus:child?'BOUND_ADMITTED_REQUEST':isUnboundBroker?'UNBOUND_BROKER_METADATA_NOT_REQUEST_AUTHORITY':'NOT_APPLICABLE',timeRange,hypothesis,contrast,
   expectedReturn,minimumReturn,inputEvidenceCount,inputEvidence,
   declaredEvidenceRefs:declaredEvidenceRefs?.slice(0,100)??null,actualContextEvidenceCount:context.evidence.length,
   requestedOutputs:child?child.requestedOutputs.slice(0,32):useDeclaredRequest&&Array.isArray(request.requestedOutputs)?request.requestedOutputs.filter((x):x is string=>typeof x==='string').slice(0,32):null,
   requestReference:isUnboundBroker?null:child?{kind:'CAPABILITY_ADMITTED' as const,requestId:child.requestId,requestEventId:child.requestEventId,dispositionEventId:child.dispositionEventId,requestHash:child.requestHash,requestedAt:child.requestedAt}:
     institutionalTask?{kind:'INSTITUTIONAL_CYCLE_DECLARED' as const,cycleId:institutionalTask.cycleId,taskId:institutionalTask.taskId,sourceCutoff:institutionalTask.sourceCutoff}:null,
   acceptanceReadiness:{status:missingTerms.length?'DIAGNOSTIC_ATTEMPT_INCOMPLETE_CONTRACT':'DECLARED_TERMS_REQUIRE_INDEPENDENT_REVIEW',
     missingTerms,boundary:'PRE_EXECUTION_TERMS_ONLY_NOT_EXECUTION_ADMISSION_OR_RESULT_ACCEPTANCE'},
   boundary:'PRE_EXECUTION_IN_MEMORY_CONTEXT_DIGEST_ONLY_NOT_EVIDENCE_ADMISSION'};
}
