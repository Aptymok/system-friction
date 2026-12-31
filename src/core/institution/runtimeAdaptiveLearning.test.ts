import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createKernelContext} from '@/agents/runtime/createKernelContext';
import {establishInstitutionalAgentScope, establishTenantAgentScope} from '@/agents/runtime/agentContinuity';
import {readRuntimeAdaptiveLearning} from './runtimeAdaptiveLearning';
const cutoff='2026-12-31T07:35:14.631Z';
const createSystem=()=>createKernelContext('cycle','institutional-cycle:test','SFI_INSTITUTIONAL_CYCLE');

test('trusted system scope withholds tenant learning, even with misleading metadata, without a DB read',async()=>{
 const ctx=createSystem();ctx.metadata={tenantId:'tenant',actorId:'actor'};
 const trusted=establishInstitutionalAgentScope(ctx);
 const result=await readRuntimeAdaptiveLearning({consume:true,sourceCutoff:cutoff,scopeContext:trusted,adaptiveScope:{tenantId:'tenant',actorId:'actor'}},async()=>{throw Error('unexpected scoped read')});
 assert.equal(result.applicability,'NOT_APPLICABLE_INSTITUTIONAL_SCOPE');
 assert.equal(result.warning,null);
 assert.deepEqual(result.adaptiveCandidates,[]);
});
test('untrusted serialized marker or missing tenant scope remains fail-closed',async()=>{
 const ctx=createSystem();ctx.metadata={institutionalScope:true,autonomousInstitutionalCycle:true};
 const restored=JSON.parse(JSON.stringify(establishInstitutionalAgentScope(ctx)));
 const r=await readRuntimeAdaptiveLearning({consume:true,sourceCutoff:cutoff,scopeContext:restored},async()=>{throw Error('unauthorized read')});
 assert.equal(r.warning,'ADAPTIVE_SCOPE_OR_CUTOFF_REQUIRED');
 assert.notEqual(r.applicability,'NOT_APPLICABLE_INSTITUTIONAL_SCOPE');
});
test('trusted system does not suppress malformed cutoff',async()=>{
 const ctx=establishInstitutionalAgentScope(createSystem());
 const r=await readRuntimeAdaptiveLearning({consume:true,sourceCutoff:'malformed',scopeContext:ctx},async()=>{throw Error('unexpected read')});
 assert.equal(r.warning,'ADAPTIVE_SCOPE_OR_CUTOFF_REQUIRED');
 assert.equal(r.sourceCutoff,null);
});
test('unconsumed context never reads learning and reports reason, not a result',async()=>{
 const r=await readRuntimeAdaptiveLearning({consume:false,sourceCutoff:cutoff},async()=>{throw Error('unexpected read')});
 assert.equal(r.applicability,'NOT_CONSUMED');assert.deepEqual(r.adaptiveCandidates,[]);assert.equal(r.warning,null);
});
test('existing tenant scope and actual reader warning are preserved',async()=>{
 const ctx=createKernelContext('tenant-cycle','log','SFI_TASK_REQUESTED');ctx.metadata={tenantId:'tenant',actorId:'actor'};
 const marked=establishTenantAgentScope(ctx,{tenantId:'tenant',ownerId:'actor'});
 let called=0;
 const r=await readRuntimeAdaptiveLearning({consume:true,sourceCutoff:cutoff,scopeContext:marked,adaptiveScope:{tenantId:'tenant',actorId:'actor'}},async(_limit,_cutoff,scope)=>{
  called++;assert.deepEqual(scope,{tenantId:'tenant',actorId:'actor'});
  return {contract:'SFI-CT-ADAPTIVE-LEARNING-1.2',generatedAt:cutoff,sourceCutoff:cutoff,adaptiveCandidates:[],promotedCandidateIds:[],rejectedCandidateIds:[],warning:'ADAPTIVE_HISTORY_UNAVAILABLE',boundary:'fixture'} as Awaited<ReturnType<typeof import('@/core/cognitive-twin/adaptiveLearningContext').readAdaptiveUniversalLearningContext>>;
 });
 assert.equal(called,1);assert.equal(r.warning,'ADAPTIVE_HISTORY_UNAVAILABLE');assert.equal(r.applicability,'SCOPED_READ_UNAVAILABLE');
});
test('serializable tenant and actor fields do not establish adaptive authority; no read',async()=>{
 const ctx=createSystem();ctx.metadata={institutionalScope:true,tenantId:'victim-tenant',actorId:'victim-actor'};
 const r=await readRuntimeAdaptiveLearning({consume:true,sourceCutoff:cutoff,scopeContext:ctx,adaptiveScope:{tenantId:'victim-tenant',actorId:'victim-actor'}},async()=>{throw Error('unauthorized read')});
 assert.equal(r.warning,'ADAPTIVE_TRUSTED_TENANT_SCOPE_REQUIRED');
 assert.notEqual(r.applicability,'NOT_APPLICABLE_INSTITUTIONAL_SCOPE');
 assert.deepEqual(r.adaptiveCandidates,[]);
});
test('trusted tenant scope must bind both tenant and owner before scoped read',async()=>{
 const ctx=createKernelContext('x','log','SFI_TASK_REQUESTED');ctx.metadata={tenantId:'tenant',actorId:'actor'};
 const marked=establishTenantAgentScope(ctx,{tenantId:'tenant',ownerId:'actor'});
 for(const scope of [{tenantId:'other',actorId:'actor'},{tenantId:'tenant',actorId:'other'}]){
  const r=await readRuntimeAdaptiveLearning({consume:true,sourceCutoff:cutoff,scopeContext:marked,adaptiveScope:scope},async()=>{throw Error('scope mismatch read')});
  assert.equal(r.warning,'ADAPTIVE_TRUSTED_TENANT_SCOPE_REQUIRED');
  assert.deepEqual(r.adaptiveCandidates,[]);
 }
});
