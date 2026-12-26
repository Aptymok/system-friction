import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateIndependentIntervalReturn} from './universalReturnContrastIdempotency';

const t0='2026-01-01T00:00:00.000Z',t1='2026-01-02T00:00:00.000Z',t2='2026-01-03T00:00:00.000Z';
const plan={contract:'SFI-INDEPENDENT-INTERVAL-RETURN-1.0',quantity:'test-volume',unit:'m3',scope:'isolated-scope',expectedLow:10,expectedHigh:12,baselineRefs:['base'],windowStart:t1,windowEnd:t2};
function ev(id:string,sourceId:string,value:number,at:string,sequence:number,uncertainty=0.2){return {event_id:id,epistemic_class:'observed',event_name:'TEST_FIXTURE_MEASUREMENT',sequence,occurred_at:at,created_at:at,hash_self:(id==='base'?'a':'b').repeat(64),source:{sourceId,sourceType:'TEST_FIXTURE_INDEPENDENT_INSTRUMENT'},lineage:[],payload:{tenantId:'tenant',cycleId:'cycle',measurement:{quantity:'test-volume',unit:'m3',scope:'isolated-scope',value,uncertainty,observedAt:at}}}}
const base=ev('base','instrument-a',9,t0,1);
function evaluate(observations:unknown[],prediction=plan){return evaluateIndependentIntervalReturn({prediction,preregisteredAt:t0,preregisteredSequence:2,returnAt:t2,returnSequence:8,tenantId:'tenant',cycleId:'cycle',baselineEvents:[base],returnEvents:observations})}
test('TEST fixtures: independent interval comparison supports, contradicts, or abstains; never a personal diagnosis',()=>{
 assert.equal(evaluate([ev('return','instrument-b',11,t1,5)]).classification,'CONFIRMED');
 assert.equal(evaluate([ev('return','instrument-b',15,t1,5)]).classification,'CONTRADICTED');
 assert.equal(evaluate([ev('return','instrument-b',12,t1,5)]).classification,'INCONCLUSIVE');
 assert.equal(evaluate([ev('return','instrument-a',11,t1,5)]).classification,'INCONCLUSIVE');
 assert.equal(evaluate([{...ev('return','instrument-b',11,t1,5),epistemic_class:'simulated'}]).classification,'INCONCLUSIVE');
 assert.equal(evaluate([ev('return','instrument-b',11,t0,5)]).classification,'INCONCLUSIVE');
 assert.equal(evaluate([{...ev('return','instrument-b',11,t1,5),lineage:['base']}]).classification,'INCONCLUSIVE');
 assert.equal(evaluate([ev('return','instrument-b',11,t1,5)],{...plan,unit:'kg'}).classification,'INCONCLUSIVE');
});
