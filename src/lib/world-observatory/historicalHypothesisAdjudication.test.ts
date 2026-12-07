import { strict as assert } from 'node:assert';
import test from 'node:test';
import {
  buildLegacyFrozenSignals,
  classifyLegacyFrozenSignals,
  filterLegacyCriterionEvidence,
  filterLegacyDomainObservations,
  sampleLegacyEvidenceRows,
} from './historicalHypothesisAdjudication';

const signals = buildLegacyFrozenSignals({
  expectedSignals: ['Event A occurs', 'Event B occurs'],
  contradictionSignals: ['Event C occurs'],
});

test('legacy frozen signals validate only when every expected signal is evidence-backed', () => {
  const result = classifyLegacyFrozenSignals({
    ...signals,
    criterionResults: [
      { criterionId: 'legacy-expected-1', verdict: 'SATISFIED', evidenceIds: ['e1'], reason: 'observed' },
      { criterionId: 'legacy-expected-2', verdict: 'SATISFIED', evidenceIds: ['e2'], reason: 'observed' },
      { criterionId: 'legacy-contradiction-1', verdict: 'NOT_SATISFIED', evidenceIds: ['e3'], reason: 'direct domain coverage' },
    ],
  });
  assert.equal(result.classification, 'VALIDATED');
  assert.equal(result.decisive, true);
});

test('legacy frozen signals are contradicted by evidence-backed frozen contradiction', () => {
  const result = classifyLegacyFrozenSignals({
    ...signals,
    criterionResults: [
      { criterionId: 'legacy-contradiction-1', verdict: 'SATISFIED', evidenceIds: ['e3'], reason: 'observed' },
    ],
  });
  assert.equal(result.classification, 'CONTRADICTED');
  assert.equal(result.decisive, true);
});

test('legacy frozen signals allow partial validation without inventing criteria', () => {
  const result = classifyLegacyFrozenSignals({
    ...signals,
    criterionResults: [
      { criterionId: 'legacy-expected-1', verdict: 'SATISFIED', evidenceIds: ['e1'], reason: 'observed' },
      { criterionId: 'legacy-expected-2', verdict: 'NOT_DETERMINABLE', evidenceIds: [], reason: 'coverage insufficient' },
      { criterionId: 'legacy-contradiction-1', verdict: 'NOT_SATISFIED', evidenceIds: ['e3'], reason: 'direct domain coverage' },
    ],
  });
  assert.equal(result.classification, 'PARTIALLY_VALIDATED');
  assert.equal(result.decisive, false);
});

test('legacy signals without any linked original-window evidence are insufficient domain observations', () => {
  const result = classifyLegacyFrozenSignals({
    ...signals,
    criterionResults: [
      { criterionId: 'legacy-expected-1', verdict: 'NOT_DETERMINABLE', evidenceIds: [], reason: 'no domain evidence' },
      { criterionId: 'legacy-expected-2', verdict: 'NOT_DETERMINABLE', evidenceIds: [], reason: 'no domain evidence' },
      { criterionId: 'legacy-contradiction-1', verdict: 'NOT_DETERMINABLE', evidenceIds: [], reason: 'no domain evidence' },
    ],
  });
  assert.equal(result.classification, 'INSUFFICIENT_DOMAIN_OBSERVATIONS');
  assert.equal(result.decisive, false);
});

test('relevant observations that do not discriminate frozen signals remain inconclusive', () => {
  const result = classifyLegacyFrozenSignals({
    ...signals,
    criterionResults: [
      { criterionId: 'legacy-expected-1', verdict: 'NOT_SATISFIED', evidenceIds: ['e1'], reason: 'observed but expected signal absent' },
      { criterionId: 'legacy-expected-2', verdict: 'NOT_SATISFIED', evidenceIds: ['e2'], reason: 'observed but expected signal absent' },
      { criterionId: 'legacy-contradiction-1', verdict: 'NOT_SATISFIED', evidenceIds: ['e3'], reason: 'contradiction signal absent' },
    ],
  });
  assert.equal(result.classification, 'INCONCLUSIVE');
  assert.equal(result.decisive, false);
});


test('legacy adjudication ignores evidence ids outside the original validation-window corpus', () => {
  const filtered = filterLegacyCriterionEvidence([
    { criterionId: 'legacy-expected-1', verdict: 'SATISFIED', evidenceIds: ['e1', 'fabricated'], reason: 'mixed refs' },
    { criterionId: 'legacy-expected-2', verdict: 'SATISFIED', evidenceIds: ['fabricated-only'], reason: 'unsupported ref' },
  ], new Set(['e1']));

  assert.deepEqual(filtered[0]?.evidenceIds, ['e1']);
  assert.deepEqual(filtered[1]?.evidenceIds, []);

  const result = classifyLegacyFrozenSignals({
    ...signals,
    criterionResults: filtered,
  });
  assert.equal(result.classification, 'INCONCLUSIVE');
  assert.equal(result.decisive, false);
});


test('legacy positive outcomes require evidence-backed non-occurrence of every frozen contradiction signal', () => {
  const result = classifyLegacyFrozenSignals({
    ...signals,
    criterionResults: [
      { criterionId: 'legacy-expected-1', verdict: 'SATISFIED', evidenceIds: ['e1'], reason: 'observed' },
      { criterionId: 'legacy-expected-2', verdict: 'SATISFIED', evidenceIds: ['e2'], reason: 'observed' },
      { criterionId: 'legacy-contradiction-1', verdict: 'NOT_DETERMINABLE', evidenceIds: [], reason: 'domain coverage insufficient' },
    ],
  });
  assert.equal(result.classification, 'INCONCLUSIVE');
  assert.equal(result.decisive, false);
});

test('legacy domain evidence excludes observations from unrelated systems', () => {
  const observations = [
    { id: 'o1', affected_systems: ['technology', 'attention'] },
    { id: 'o2', affected_systems: ['health'] },
    { id: 'o3', affected_systems: ['technology'] },
  ];
  assert.deepEqual(
    filterLegacyDomainObservations(observations, ['technology']),
    [observations[0], observations[2]],
  );
  assert.deepEqual(filterLegacyDomainObservations(observations, []), []);
});

test('legacy evidence sampling preserves temporal endpoints and spreads samples across the window', () => {
  const rows = Array.from({ length: 10 }, (_, id) => ({ id }));
  assert.deepEqual(sampleLegacyEvidenceRows(rows, 3).map((item) => item.id), [0, 5, 9]);
});
