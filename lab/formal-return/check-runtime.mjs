import assert from 'node:assert/strict';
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
console.log(JSON.stringify({runtimeCasesPassed:checked,scope:'boolean prerequisite and safe integer ordering; not empirical evidence'}));
