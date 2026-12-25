import { createHash } from 'node:crypto';
import type { KernelContext } from './kernelContext';

function row(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};}

/** Capture only the request that was present before execution. A generic
 * registry purpose is not substituted for a missing task-specific purpose. */
export function captureAcceptanceInput(context:KernelContext,now:number){
 const meta=context.metadata??{},request=row(meta.executionRequest),params=row(request.parameters);
 const nonempty=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim().slice(0,5000):null;
 const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)])):v;
 const hash=(v:unknown)=>{try{return createHash('sha256').update(JSON.stringify(stable(v))).digest('hex');}catch{return null;}};
 const declared=(v:unknown)=>{const scalar=nonempty(v);if(scalar)return scalar;const h=Object.keys(row(v)).length?hash(v):null;return h?{sha256:h,boundary:'DECLARED_STRUCTURED_VALUE_DIGEST'}:null;};
 const time=row(request.timeRange??meta.timeRange);
 return {recordedAt:new Date(now).toISOString(),purpose:nonempty(request.purpose)??nonempty(meta.objective)??nonempty(meta.question),
   requestedBy:nonempty(meta.actorId),timeRange:{from:nonempty(time.from),to:nonempty(time.to),timezone:nonempty(time.timezone)},
   hypothesis:declared(params.hypothesis??meta.hypothesis),contrast:declared(params.contrast??meta.contrast),
   expectedReturn:declared(params.expectedReturn??meta.expectedReturn),minimumReturn:declared(params.minimumReturn??meta.minimumReturn),
   inputEvidenceCount:context.evidence.length,inputEvidence:context.evidence.slice(0,100).map(e=>({id:e.id,sha256:hash(e)})),
   boundary:'PRE_EXECUTION_IN_MEMORY_CONTEXT_DIGEST_ONLY_NOT_EVIDENCE_ADMISSION'};
}

