import test from 'node:test';
import assert from 'node:assert/strict';
import {CognitiveTwin} from '@/agents/cognitive-twin';
import {executeAudit} from '@/agents/auditor';
import {buildRootScopeContext} from './rootContextBuilder';
test('ROOT prose is an uncalibrated signal, not a biometric or cognitive measurement',async()=>{
 const narrative='Tomorrow I will observe the test fixture, but I may change the plan.';
 const seed=await CognitiveTwin.extractSeed(narrative);
 assert.equal(seed.avoidanceScore,null);assert.equal(seed.complexity,null);assert.deepEqual(seed.detectedBiases,[]);
 const audit=await executeAudit({source:'web',narrative});
 assert.equal(audit.ihg,null);assert.equal(audit.nti,null);assert.equal(audit.ldi,null);
 const result=await buildRootScopeContext({message:narrative,selectedContext:{}} as never);
 const outputs=result.context.agentOutputs as Record<string,any>;
 assert.equal(outputs.metrics.divergence,null);assert.equal(outputs.longitudinal.assessment,'UNASSESSED');
 assert.equal(outputs.amvFinal,null);
});
