import assert from 'node:assert/strict';
import { assessRealityGrounding, balancedPairedContentCeiling, instrumentClaimReady } from '../../src/lab/experimentContract.ts';
import { empiricalContrastPrerequisite, wasRecordedBeforeReturn } from '../../src/core/cycle/universalReturnContrastIdempotency.ts';
let checked = 0;
for (let bits = 0; bits < 256; bits++) {
  const [p,d,e,c,w,v,l,r] = Array.from({length:8}, (_, i) => Boolean(bits & (1<<i)));
  const arr = b => b ? ['declared'] : [];
  const verdict = empiricalContrastPrerequisite({predictions:arr(p),discriminatingObservations:arr(d),expectedSignals:arr(e),contradictionSignals:arr(c),observationWindows:arr(w),evidenceValidationSucceeded:v,declaredReturnEvidenceRefs:arr(l),returnEvidenceRefs:arr(r)});
  assert.equal(verdict === null, p && d && e && c && w && v && l && r, 'runtime/Lean predicate divergence: '+bits);
  checked++;
}
const seqs = [0,1,2,3,100,Number.MAX_SAFE_INTEGER-1,Number.MAX_SAFE_INTEGER];
for (const source of seqs) for (const observed of seqs) {
  assert.equal(wasRecordedBeforeReturn(source, observed), source > 0 && observed > 0 && source < observed);
  checked++;
}
const previous=checked;
// Exhaustive bounded arithmetic checks use the actual runtime helper, not observed
// judge accuracy. Compare to the formal integer count numerator N+D.
for(let n=1;n<=100;n++)for(let d=0;d<=n;d++){
  assert(Math.abs(balancedPairedContentCeiling(n,d)-(n+d)/(2*n))<1e-15);
  checked++;
}
assert.equal(balancedPairedContentCeiling(0,0),null);
assert.equal(balancedPairedContentCeiling(4,5),null);
checked+=2;
const kinds=['OPERATIONAL_DEFINITION','CONVERGENT_MEASUREMENT','DISCRIMINANT_CONTROL','PROSPECTIVE_OUTCOME','INTERVENTION_RESULT'];
const claimTypes=['DESCRIPTIVE','PREDICTIVE','CAUSAL'];
const context={cutoff:'2026-01-01T00:00:00Z',asOf:'2026-03-01T00:00:00Z',
  constructionRefs:['fit'],constructionHashes:['a'.repeat(64)],returnRefs:['r1','r2','r3','r4','r5','intervention','control']};
const scope='QA corpus only',measurand='bounded quantity',unit='unit';
const plan=(n,comparison='AT_MOST',threshold=5)=>({scope,measurand,unit,claim:'QA only',claimType:claimTypes[n-3],
  independenceBoundary:['construction-root'],reviewerSeparationRequired:true,
  criteria:Array.from({length:n},(_,i)=>({level:i+1,method:'declared QA',metric:'metric',unit,comparison,threshold}))});
const obs=(n,values,clean=true,uncertainty=1)=>Array.from({length:n},(_,i)=>({
  level:i+1,referenceRef:'r'+(i+1),referenceHash:String(i+1).repeat(64),
  lineageRoots:[!clean&&i===0?'construction-root':'reference-'+i],scope,measurand,unit,metric:'metric',metricUnit:unit,
  value:values[i],uncertainty,traceabilityRef:'trace-'+i,sourceKind:'OBSERVED_REFERENCE',testKind:kinds[i],
  observedAt:'2026-02-01T00:00:00Z',availableAt:'2026-02-02T00:00:00Z',capturedAt:'2026-02-03T00:00:00Z',
  ...(i===4?{interventionRef:'intervention',controlEvidenceRef:'control'}:{}),
}));
for(const n of [3,4,5])for(let bits=0;bits<64;bits++){
  const levels=Array.from({length:5},(_,i)=>Boolean(bits&(1<<i)));
  const clean=Boolean(bits&32);
  const r=assessRealityGrounding(plan(n),obs(n,levels.map(s=>s?2:5),clean),context);
  assert.equal(r.levelContrastStatus==='READY_FOR_INDEPENDENT_REVIEW',clean&&levels.slice(0,n).every(Boolean));
  assert.equal(r.status,'NOT_VALIDATED'); // No identification receipt; previous formal predicate still checked above.
  assert.equal(r.validated,false);
  checked++;
}
for(const comparison of ['AT_MOST','AT_LEAST'])for(let value=-4;value<=4;value++)for(let uncertainty=0;uncertainty<=3;uncertainty++)for(let limit=-4;limit<=4;limit++){
  const p=plan(3,comparison,limit);const ev=obs(3,[value,value,value],true,uncertainty);
  const lo=value-uncertainty,hi=value+uncertainty;
  const expected=comparison==='AT_MOST'?(hi<=limit?'SUPPORTS':lo>limit?'REFUTES':'INCONCLUSIVE'):
    (limit<=lo?'SUPPORTS':hi<limit?'REFUTES':'INCONCLUSIVE');
  assert.equal(assessRealityGrounding(p,ev,context).levels[0].decision,expected);
  checked++;
}
const previousGroundingAndS21=checked-previous;
for(const levelReady of [false,true])for(const identificationReady of [false,true]){
  assert.equal(instrumentClaimReady(levelReady,identificationReady),levelReady&&identificationReady);
  checked++;
}
console.log(JSON.stringify({runtimeCasesPassed:checked,previousReturnCases:previous,groundingAndS21Cases:previousGroundingAndS21,identifiabilityGateCases:4,
  scope:'bounded predicate, interval and matched-corpus arithmetic parity; QA only, not empirical evidence'}));
