import assert from 'node:assert/strict';
import test from 'node:test';
import { assessUniversalClosure, declareReturnPolicy } from './universalClosure';

// Regression boundary: closing a cycle must not require the caller to repeat
// disposition fields that are already persisted in the latest RETURN outcome.
function historyWithReturn(outcome: Record<string, unknown>) {
  return {
    cycleId: 'ce563b2a-3715-49ce-8806-1cc051f6ad71',
    events: [],
    cognitiveRuns: [],
    structuredResults: [],
    returnContrasts: [],
    closures: [],
    returns: [
      {
        event_id: 'return-event-1',
        event_name: 'SFI_UNIVERSAL_RETURN_RECORDED',
        payload: { outcome },
      },
    ],
  };
}

test('closure preserves disposition fields from latest persisted RETURN when close request omits closure body', () => {
  const assessment = assessUniversalClosure({
    history: historyWithReturn({
      conclusion: 'La evidencia ya permite un cierre descriptivo delimitado.',
      limitations: ['No existe todavía observación longitudinal posterior a la intervención.'],
      missingEvidence: ['Validación longitudinal 30/60/90 días.'],
    }),
  });

  assert.equal(assessment.envelope.conclusion, 'La evidencia ya permite un cierre descriptivo delimitado.');
  assert.deepEqual(assessment.envelope.limitations, ['No existe todavía observación longitudinal posterior a la intervención.']);
  assert.deepEqual(assessment.envelope.missingEvidence, ['Validación longitudinal 30/60/90 días.']);
  assert.equal(assessment.missing.includes('LIMITATIONS_OR_MISSING_EVIDENCE'), false);
  assert.equal(assessment.missing.includes('CONCLUSION_OR_PRIMARY_HYPOTHESIS'), false);
  assert.equal(assessment.ready, true);
});

test('explicit close request has precedence over persisted RETURN disposition', () => {
  const assessment = assessUniversalClosure({
    history: historyWithReturn({
      conclusion: 'RETURN conclusion',
      limitations: ['RETURN limitation'],
      missingEvidence: ['RETURN missing evidence'],
    }),
    requested: {
      conclusion: 'Explicit conclusion',
      limitations: ['Explicit limitation'],
      missingEvidence: ['Explicit missing evidence'],
    },
  });

  assert.equal(assessment.envelope.conclusion, 'Explicit conclusion');
  assert.deepEqual(assessment.envelope.limitations, ['Explicit limitation']);
  assert.deepEqual(assessment.envelope.missingEvidence, ['Explicit missing evidence']);
});

test('closure still reports missing disposition when neither request nor RETURN contains it', () => {
  const assessment = assessUniversalClosure({
    history: historyWithReturn({}),
  });

  assert.equal(assessment.envelope.conclusion, null);
  assert.deepEqual(assessment.envelope.limitations, []);
  assert.deepEqual(assessment.envelope.missingEvidence, []);
  assert.equal(assessment.missing.includes('LIMITATIONS_OR_MISSING_EVIDENCE'), true);
  assert.equal(assessment.ready, false);
});

test('a prospectively required RETURN cannot be downgraded at closure',()=>{
  const opening={event_name:'SFI_UNIVERSAL_CYCLE_OPENED',payload:{returnPolicy:{contract:'SFI-RETURN-REQUIREMENT-1.0',closureClass:'EMPIRICAL_CONTRAST',required:true}}};
  const history={...historyWithReturn({}),opened:opening,returns:[]};
  const downgrade=assessUniversalClosure({history,requested:{closureClass:'DESCRIPTIVE_DELIMITED',conclusion:'Done',limitations:['bounded']}});
  assert.equal(downgrade.ready,false);
  assert.equal(downgrade.envelope.closureClass,'EMPIRICAL_CONTRAST');
  assert.ok(downgrade.missing.includes('RETURN_POLICY_CLASS_MISMATCH'));
  assert.ok(downgrade.missing.includes('OBSERVED_RETURN'));
  const omitted=assessUniversalClosure({history,requested:{conclusion:'Done',limitations:['bounded']}});
  assert.equal(omitted.ready,false);
  assert.equal(omitted.envelope.closureClass,'EMPIRICAL_CONTRAST');
});

test('declared descriptive work can conclude without a RETURN',()=>{
  const history={...historyWithReturn({}),opened:{payload:{returnPolicy:{contract:'SFI-RETURN-REQUIREMENT-1.0',closureClass:'DESCRIPTIVE_DELIMITED',required:false,rationale:'Bounded descriptive study',observation:null}}},returns:[]};
  const assessment=assessUniversalClosure({history,requested:{conclusion:'Documented findings',limitations:['scope'],observedReturn:{claim:'unrecorded'},outcome:{claim:'unrecorded'}}});
  assert.equal(assessment.ready,true);
  assert.equal(assessment.envelope.observedReturn,null);
  assert.equal(assessment.envelope.outcome,null);
});


test('RETURN requirement is a complete prospective declaration with windows, discriminators and stopping rule',()=>{
  const observation={target:'Measured response',source:'Independent measurement',expectedSignals:['target reached'],contradictionSignals:['target not reached'],opensAt:'2027-01-02T00:00:00Z',closesAt:'2027-01-09T00:00:00Z',stoppingRule:'Stop at observation window or objective evidence'};
  const policy=declareReturnPolicy({closureClass:'EMPIRICAL_CONTRAST',required:true,rationale:'Measure effect',observation});
  assert.equal(policy.ok,true);
  if(policy.ok){assert.equal(policy.policy.required,true);assert.deepEqual(policy.policy.observation,observation);}
  assert.equal(declareReturnPolicy({closureClass:'EMPIRICAL_CONTRAST',rationale:'Historical data',required:false}).ok,true);
  assert.equal(declareReturnPolicy({closureClass:'DESCRIPTIVE_DELIMITED',rationale:'Owner-requested observable feedback',observation,required:true}).ok,true);
  assert.equal(declareReturnPolicy({closureClass:'INTERVENTION',required:true,rationale:'Measure effect',observation:{...observation,closesAt:'2027-01-01T00:00:00Z'}}).ok,false);
});

test('a recorded but incomplete RETURN declaration cannot be inferred from the research class',()=>{
  const history={...historyWithReturn({}),opened:{payload:{returnPolicy:{contract:'SFI-RETURN-REQUIREMENT-1.0',closureClass:'DESCRIPTIVE_DELIMITED',rationale:'Incomplete declaration'}}},returns:[]};
  const result=assessUniversalClosure({history,requested:{conclusion:'Description complete',limitations:['Scope']}});
  assert.equal(result.ready,false);
  assert.ok(result.missing.includes('DECLARED_RETURN_POLICY'));
  assert.ok(!result.missing.includes('OBSERVED_RETURN'));
});
