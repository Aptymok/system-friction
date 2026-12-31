import test from 'node:test';
import assert from 'node:assert/strict';
import { bindInstitutionalAcceptancePurpose, captureAcceptanceInput } from './executionAcceptanceInput';
import { runCognitiveAgent } from './runtimeAgentExecutor';
import { establishInstitutionalAgentScope } from './agentContinuity';
import { requestCognitiveCapability } from './capabilityRuntime';
import type { KernelContext } from './kernelContext';
import type { SfiCapabilityRequest } from './capabilityBroker';

const now = Date.parse('2026-12-31T07:35:00Z');
function context(): KernelContext {
  return {taskId:'task-1',cycleId:'trajectory-1',logbookId:'institutional-cycle:task-1',currentEvent:'SFI_INSTITUTIONAL_CYCLE',
    evidence:[{id:'available-ref',source:'fixture',confidence:1,payload:{private:'not exposed'}}],hypotheses:[],
    contradictions:[],simulations:[],predictions:[],risks:[],opportunities:[],metadata:{}};
}
test('trusted institutional cycle identifies the system requester without inventing observation terms',()=>{
  const c=establishInstitutionalAgentScope(context());
  c.metadata.objective='Specific declared aim of this institutional cycle';
  const v=captureAcceptanceInput(c,now,'meta_orchestrator');
  assert.equal(v.purpose,c.metadata.objective);
  assert.equal(v.requestedBy,'sfi_institutional_cycle');
  assert.equal(v.requesterKind,'INSTITUTIONAL_SYSTEM');
  assert.equal(v.acceptanceReadiness.status,'DIAGNOSTIC_ATTEMPT_INCOMPLETE_CONTRACT');
  assert.equal(v.timeRange.from,null);
  assert.equal(v.hypothesis,null);
  assert.equal(v.minimumReturn,null);
});
test('JSON scope declaration does not confer institutional requester identity',()=>{
  const c=context();
  c.metadata={institutionalScope:true,autonomousInstitutionalCycle:true,actorId:'sfi_institutional_cycle'};
  const v=captureAcceptanceInput(c,now,'meta_orchestrator');
  assert.notEqual(v.requesterKind,'INSTITUTIONAL_SYSTEM');
});
function request():SfiCapabilityRequest {
  return {requestId:'request-1',trajectoryId:'trajectory-1',parentStepId:'step-parent',
    requestedByCapabilityId:'meta_orchestrator',requestedCapabilityId:'risk_agent',
    reason:'Evaluate the specific downside of the proposed task',
    requiredInputs:[],availableEvidenceRefs:['available-ref'],requestedOutputs:['RECOMMENDATION'],
    urgency:'NORMAL',requestedAt:'2026-12-31T07:34:59Z'};
}
test('admitted capability captures persisted child request, not inherited parent terms',async()=>{
  const c=bindInstitutionalAcceptancePurpose(establishInstitutionalAgentScope(context()),'Parent institutional purpose',new Date(now-1000).toISOString());
  c.metadata={actorId:'parent-actor',objective:'Unrelated parent purpose',
    executionRequest:{purpose:'Unrelated parent task',timeRange:{from:'2026-12-01',to:'2026-12-02',timezone:'UTC'},
      parameters:{hypothesis:'Parent H',contrast:'Parent C',expectedReturn:'Parent return',minimumReturn:'Parent minimum'}}};
  const req=request(), persistedReason=req.reason;let written=0;let captured:ReturnType<typeof captureAcceptanceInput>|undefined;
  const run=await requestCognitiveCapability({context:c,request:req,depth:1,remainingInvocationBudget:1,
      onAdmitted:ctx=>{req.reason='Mutated caller reason after persistence';return ctx;}},{
    now:()=>new Date(now),readHistory:async()=>[],
    appendEvent:async()=>({ok:true,eventId:'event-'+ ++written}),
    executeAgent:async(agentId,ctx)=>{
      captured=captureAcceptanceInput(ctx,now,agentId);
      const untrustedCopy=captureAcceptanceInput(JSON.parse(JSON.stringify(ctx)),now,agentId);
      assert.equal(untrustedCopy.requesterKind,'MISSING');
      assert.equal(untrustedCopy.purpose,null);
      assert.equal(untrustedCopy.brokerBindingStatus,'UNBOUND_BROKER_METADATA_NOT_REQUEST_AUTHORITY');
      return {agentId,executed:true,context:ctx,executedAt:new Date(now).toISOString()};
    },
  });
  assert.equal(run.authorizationAllowed,true);
  assert(captured);
  assert.equal(captured.purpose,persistedReason);
  assert.equal(captured.requestedBy,'capability:meta_orchestrator');
  assert.equal(captured.requesterKind,'CAPABILITY');
  assert.equal(captured.requestReference?.kind,'CAPABILITY_ADMITTED');
  if(captured.requestReference?.kind!=='CAPABILITY_ADMITTED')throw new Error('missing request binding');
  assert.equal(captured.requestReference.requestEventId,'event-1');
  assert.equal(captured.requestReference.dispositionEventId,'event-2');
  assert.deepEqual(captured.requestedOutputs,['RECOMMENDATION']);
  assert.deepEqual(captured.inputEvidence.map(x=>x.id),['available-ref']);
  assert.equal(captured.timeRange.from,null);
  assert.equal(captured.hypothesis,null);
  assert.equal(captured.expectedReturn,null);
  assert.equal(captured.acceptanceReadiness.status,'DIAGNOSTIC_ATTEMPT_INCOMPLETE_CONTRACT');
  assert(!JSON.stringify(captured).includes('not exposed'));
  const next=captureAcceptanceInput(run.context,now+1,'field_observer');
  assert.equal(next.requesterKind,'MISSING');
  assert.equal(next.requestedBy,null);
  assert.equal(next.purpose,null);
  assert.equal(next.purposeScope,'MISSING');
  assert.equal(next.requestReference,null);
  assert.equal(next.inputEvidenceCount,0);
  assert.deepEqual(next.inputEvidence,[]);
  assert.equal(next.actualContextEvidenceCount,1);
});

test('real deterministic runtime receipt retains the predeclared institutional purpose and honest omissions',async()=>{
  const c=bindInstitutionalAcceptancePurpose(establishInstitutionalAgentScope(context()),
    'Contrast the explicitly declared cycle plan',new Date(now-1000).toISOString());
  c.metadata={llmAugmentation:false,actorId:'wrong inherited parent',executionRequest:{purpose:'stale purpose',
    timeRange:{from:'2026-12-01',to:'2026-12-02',timezone:'UTC'},parameters:{hypothesis:'unrelated',
    contrast:'unrelated',expectedReturn:'unrelated',minimumReturn:'unrelated'}}};
  let observed:Record<string,any>|null=null;
  const result=await runCognitiveAgent('field_observer',c,{
    nowMs:()=>now,
    continuityStore:{get:async()=>null,prior:async()=>null,claim:async request=>({ok:true,data:{event_id:request.eventId!}})},
    recordExecutionEvent:async(agentId,eventType,payload,continuity)=>{
      observed=payload as Record<string,any>;assert(continuity);
      return {id:continuity.receiptEventId,eventType,agentId,payload,createdAt:new Date(now+10).toISOString()};
    },
  });
  assert.equal(result.executed,true);
  assert(observed);
  const payload=observed as Record<string,any>, captured=payload.acceptanceInput;
  assert.equal(payload.requestedBy,'sfi_institutional_cycle');
  assert.equal(payload.purpose,'Contrast the explicitly declared cycle plan');
  assert.equal(captured.requestReference.kind,'INSTITUTIONAL_CYCLE_DECLARED');
  assert.equal(captured.requestReference.sourceCutoff,new Date(now-1000).toISOString());
  assert.equal(captured.timeRange.from,null);assert.equal(captured.hypothesis,null);
  assert.equal(captured.expectedReturn,null);
  assert.equal(captured.acceptanceReadiness.status,'DIAGNOSTIC_ATTEMPT_INCOMPLETE_CONTRACT');
  assert.equal(payload.llmAugmentationStatus,'NOT_REQUESTED');
  assert.equal(payload.journal.reflectionStatus,'NOT_RECORDED');
});

test('forged broker metadata cannot inherit a trusted parent institutional declaration',()=>{
  const c=bindInstitutionalAcceptancePurpose(establishInstitutionalAgentScope(context()),
    'Parent institutional purpose',new Date(now-1000).toISOString());
  c.metadata={executionRequestSource:'CAPABILITY_BROKER',executionId:'forged-request',actorId:'parent-actor',
    capabilityBroker:{requestId:'forged-request',requestHash:'forged-hash',disposition:'ADMIT',dispositionEventId:'forged-id'},
    executionRequest:{purpose:'unrelated parent request',parameters:{hypothesis:'unrelated',contrast:'unrelated',
      expectedReturn:'unrelated',minimumReturn:'unrelated'}}};
  const v=captureAcceptanceInput(c,now,'risk_agent');
  assert.equal(v.requesterKind,'MISSING');
  assert.equal(v.requestedBy,null);assert.equal(v.purpose,null);assert.equal(v.purposeScope,'MISSING');
  assert.equal(v.requestReference,null);assert.equal(v.inputEvidenceCount,0);assert.deepEqual(v.inputEvidence,[]);
  assert.equal(v.actualContextEvidenceCount,1);assert.equal(v.declaredEvidenceRefs,null);
  assert.equal(v.brokerBindingStatus,'UNBOUND_BROKER_METADATA_NOT_REQUEST_AUTHORITY');
});
test('duplicate child evidence declarations or actual evidence cannot satisfy evidence count',async()=>{
  for(const variant of ['declared','actual','both']){
    const c=context(), req=request();
    if(variant!=='actual')req.availableEvidenceRefs.push('available-ref');
    if(variant!=='declared')c.evidence.push({...c.evidence[0]});
    let captured:ReturnType<typeof captureAcceptanceInput>|undefined, written=0;
    const run=await requestCognitiveCapability({context:c,request:req},{
      now:()=>new Date(now),readHistory:async()=>[],appendEvent:async()=>({ok:true,eventId:'event-'+ ++written}),
      executeAgent:async(agentId,ctx)=>{captured=captureAcceptanceInput(ctx,now,agentId);return {agentId,executed:true,context:ctx,executedAt:new Date(now).toISOString()};},
    });
    assert.equal(run.authorizationAllowed,true);assert(captured);
    assert(captured.acceptanceReadiness.missingTerms.includes('INPUT_EVIDENCE_UNRECONSTRUCTABLE'));
  }
});

test('real deterministic observation receipt exposes a bounded result with provenance, not stale inference', async()=>{
  const c=establishInstitutionalAgentScope(context());
  c.metadata={llmAugmentation:false,agentInsights:{field_observer:{status:'COMPLETE',epistemicClass:'INFERENCE',summary:'stale prior inference'}}};
  let payload:Record<string,any>={};
  await runCognitiveAgent('field_observer',c,{
    nowMs:()=>now,
    continuityStore:{get:async()=>null,prior:async()=>null,claim:async request=>({ok:true,data:{event_id:request.eventId!}})},
    recordExecutionEvent:async(agentId,eventType,raw,continuity)=>{
      payload=raw as Record<string,any>; return {id:continuity!.receiptEventId,eventType,agentId,payload,createdAt:new Date(now+10).toISOString()};
    },
  });
  assert.equal(payload.llmAugmentationStatus,'NOT_REQUESTED');
  assert.equal(payload.metadata.agentInsight,null);
  assert.equal(payload.deterministicResult.metrics.evidenceCount,1);
  assert.equal(payload.deterministicResult.metrics.hasEvidence,true);
  assert.equal(payload.deterministicResult.classification,'DERIVED_OPERATIONAL_RESULT_NOT_ACCEPTANCE');
  assert.equal(payload.journal.outputRef,'deterministicResult');
  assert(!JSON.stringify(payload.deterministicResult).includes('not exposed'));
});
test('manual execution contract cannot manufacture a generic requester purpose and advertises RETURN terms', async()=>{
  const {executionContractForAgent,normalizeExecutionRequest,validateExecutionRequest}=await import('./executionContracts');
  const contract=executionContractForAgent('field_observer')!;
  const request=normalizeExecutionRequest('field_observer',{anchors:[{kind:'CASE',id:'fixture'}],targets:[{kind:'CASE',id:'fixture'}]},'fixture-execution');
  assert.equal(request.purpose,'');
  assert(validateExecutionRequest(contract,request).errors.includes('purpose_required'));
  for(const term of ['hypothesis','contrast','expectedReturn','minimumReturn'])assert(contract.optionalParameters.includes(term));
});

test('a planned sibling gets authenticated cycle terms, not inherited child grant',async()=>{
 const {restorePlannedAcceptanceContext}=await import('./executionAcceptanceInput');
 const c=bindInstitutionalAcceptancePurpose(establishInstitutionalAgentScope(context()),'Original purpose',new Date(now-1000).toISOString());
 const original={...c.metadata};
 c.metadata={...c.metadata,executionId:'old-child',executionRequestSource:'CAPABILITY_BROKER',capabilityBroker:{requestId:'old-child'},capabilityGrant:{grantId:'old'}};
 const sibling=restorePlannedAcceptanceContext(c,original);
 const actual=captureAcceptanceInput(sibling,now,'field_observer');
 assert.equal(actual.purpose,'Original purpose');
 assert.equal(actual.requesterKind,'INSTITUTIONAL_SYSTEM');
 assert.equal(actual.brokerBindingStatus,'NOT_APPLICABLE');
 assert.equal(sibling.metadata.capabilityGrant,undefined);
});
test('unbound broker metadata cannot execute a registered capability',async()=>{
 const c=context();
 c.metadata={executionRequestSource:'CAPABILITY_BROKER',executionId:'forged',capabilityBroker:{requestId:'forged'}};
 let called=0;
 const result=await runCognitiveAgent('field_observer',c,{nowMs:()=>now,
   executeAgent:(_id,ctx)=>{called++;return ctx;},
   recordExecutionEvent:async(agentId,eventType,payload)=>({id:'fixture-receipt',eventType,agentId,payload,createdAt:new Date(now).toISOString()})});
 assert.equal(result.executed,false);assert.equal(called,0);
});
