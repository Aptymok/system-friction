import type {
  HypothesisClassification,
  HypothesisCriterionResult,
} from './hypothesisTestContract';

// Historical adjudication is a bounded compatibility path inside the existing World calibrator.
// It does not create a second writer, authority surface, or learning lane.
export type LegacyFrozenSignal = {
  id: string;
  kind: 'EXPECTED' | 'CONTRADICTION';
  signal: string;
};

export function filterLegacyDomainObservations<T extends { affected_systems?: unknown }>(
  observations: T[],
  affectedSystems: string[],
): T[] {
  const expected = new Set(affectedSystems.filter((value) => typeof value === 'string' && value.trim()).map((value) => value.trim()));
  if (!expected.size) return [];
  return observations.filter((observation) =>
    Array.isArray(observation.affected_systems)
      && observation.affected_systems.some((value) => typeof value === 'string' && expected.has(value)),
  );
}

export function sampleLegacyEvidenceRows<T>(rows: T[], maximum = 80): T[] {
  const limit = Number.isFinite(maximum) ? Math.max(1, Math.floor(maximum)) : 80;
  if (rows.length <= limit) return rows;
  if (limit === 1) return [rows[Math.floor((rows.length - 1) / 2)]];
  return Array.from({ length: limit }, (_, index) =>
    rows[Math.round(index * (rows.length - 1) / (limit - 1))],
  );
}

function strings(value: unknown, max = 24): string[] {
  return Array.isArray(value)
    ? [...new Set(
      value
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim()),
    )].slice(0, max)
    : [];
}

export function buildLegacyFrozenSignals(input: {
  expectedSignals: unknown;
  contradictionSignals: unknown;
}) {
  const expected = strings(input.expectedSignals).map((signal, index) => ({
    id: `legacy-expected-${index + 1}`,
    kind: 'EXPECTED' as const,
    signal,
  }));
  const contradiction = strings(input.contradictionSignals).map((signal, index) => ({
    id: `legacy-contradiction-${index + 1}`,
    kind: 'CONTRADICTION' as const,
    signal,
  }));
  return { expected, contradiction };
}

export function filterLegacyCriterionEvidence(
  criterionResults: HypothesisCriterionResult[],
  availableEvidenceIds: Set<string>,
): HypothesisCriterionResult[] {
  return criterionResults.map((result) => ({
    ...result,
    evidenceIds: result.evidenceIds.filter((id) => availableEvidenceIds.has(id)),
  }));
}

function evidenceBackedSatisfied(
  result: HypothesisCriterionResult | undefined,
) {
  return result?.verdict === 'SATISFIED' && result.evidenceIds.length > 0;
}

export function classifyLegacyFrozenSignals(input: {
  expected: LegacyFrozenSignal[];
  contradiction: LegacyFrozenSignal[];
  criterionResults: HypothesisCriterionResult[];
}): {
  classification: HypothesisClassification;
  reason: string;
  decisive: boolean;
} {
  const byId = new Map(
    input.criterionResults.map((result) => [result.criterionId, result]),
  );

  const contradictionSatisfied = input.contradiction.some((criterion) =>
    evidenceBackedSatisfied(byId.get(criterion.id)),
  );

  if (contradictionSatisfied) {
    return {
      classification: 'CONTRADICTED',
      reason: 'At least one frozen legacy contradiction signal was satisfied by evidence acquired inside the original validation window.',
      decisive: true,
    };
  }

  if (!input.expected.length) {
    return {
      classification: 'INCONCLUSIVE',
      reason: 'The legacy hypothesis had no frozen expected signal that can be adjudicated without inventing a retrospective criterion.',
      decisive: false,
    };
  }

  // No evidence IDs after original-window filtering means no frozen signal was
  // actually observed in its domain. Keep this distinct from INCONCLUSIVE,
  // which requires relevant observations but insufficient discrimination.
  const hasDomainEvidence = input.criterionResults.some((result) => result.evidenceIds.length > 0);
  if (!hasDomainEvidence) {
    return {
      classification: 'INSUFFICIENT_DOMAIN_OBSERVATIONS',
      reason: 'No persisted observation from the original validation window was linked to any frozen expected or contradiction signal; observations from other domains cannot substitute for domain-specific evidence.',
      decisive: false,
    };
  }

  const unresolvedContradictions = input.contradiction.filter((criterion) => {
    const result = byId.get(criterion.id);
    return result?.verdict !== 'NOT_SATISFIED' || result.evidenceIds.length === 0;
  });
  if (unresolvedContradictions.length) {
    return {
      classification: 'INCONCLUSIVE',
      reason: `${unresolvedContradictions.length}/${input.contradiction.length} frozen contradiction signals were not ruled out with evidence from the original validation window.`,
      decisive: false,
    };
  }

  const satisfiedExpected = input.expected.filter((criterion) =>
    evidenceBackedSatisfied(byId.get(criterion.id)),
  );

  if (satisfiedExpected.length === input.expected.length) {
    return {
      classification: 'VALIDATED',
      reason: 'All frozen legacy expected signals were satisfied by evidence acquired inside the original validation window and no frozen contradiction signal was satisfied.',
      decisive: true,
    };
  }

  if (satisfiedExpected.length > 0) {
    return {
      classification: 'PARTIALLY_VALIDATED',
      reason: `${satisfiedExpected.length}/${input.expected.length} frozen legacy expected signals were satisfied by evidence acquired inside the original validation window.`,
      decisive: false,
    };
  }

  return {
    classification: 'INCONCLUSIVE',
    reason: 'The frozen legacy signals could not discriminate the hypothesis from its rivals using evidence acquired inside the original validation window.',
    decisive: false,
  };
}
