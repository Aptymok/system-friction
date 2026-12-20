import { getPhenomenonState } from '@/methods/ppoi/ppoiService';
import type { MihmInstrumentState, MihmTrajectoryDirection } from '@/methods/mihm/instrumentContract';
import { HOMEOSTATIC_SYMBOL_LABEL } from '@/methods/mihm/instrumentContract';
import { getMihmPhiDefinition, normalizePpoiComposite } from '@/methods/mihm/phiContract';

const KNOWN_DIRECTIONS = new Set<MihmTrajectoryDirection>([
  'DEEPENING',
  'EXPANSION',
  'FRAGMENTATION',
  'CONVERGENCE',
  'INSTITUTIONALIZATION',
  'DEGRADATION',
  'ABSTRACTION',
  'OPERATIONALIZATION',
]);

function asDirection(value: unknown): MihmTrajectoryDirection | null {
  return typeof value === 'string' && KNOWN_DIRECTIONS.has(value as MihmTrajectoryDirection)
    ? (value as MihmTrajectoryDirection)
    : null;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export async function ppoiToInstrumentState(ownerId: string, phenomenonId: string): Promise<MihmInstrumentState> {
  const state = await getPhenomenonState(ownerId, phenomenonId);
  const phenomenon = state.phenomenon;
  const indices = record(phenomenon.current_indices);
  const composite = typeof phenomenon.current_composite === 'number' ? phenomenon.current_composite : null;
  const hypothesis = state.currentHypothesis ? record(state.currentHypothesis) : null;
  const definition = getMihmPhiDefinition('PHI_F');

  return {
    instrument: 'PPOI',
    instrumentType: 'PHENOMENOLOGICAL',
    objectId: typeof phenomenon.fp_code === 'string' ? phenomenon.fp_code : String(phenomenon.id ?? phenomenonId),
    variables: [
      ...Object.entries(indices).map(([key, value]) => ({
        key,
        value: typeof value === 'number' ? value : null,
        scale: '0-5',
      })),
      { key: 'PPOI_COMPOSITE', value: composite, scale: '0-5' },
    ],
    homeostaticState: composite !== null
      ? {
          symbol: definition.symbol,
          label: HOMEOSTATIC_SYMBOL_LABEL[definition.symbol],
          value: normalizePpoiComposite(composite),
          scale: definition.scale,
          semanticRole: definition.semanticRole,
          formulaRef: definition.formulaAuthority,
          formulaVersion: definition.formulaVersion,
          epistemicStatus: 'DERIVED',
        }
      : null,
    confidence: null,
    trajectory: hypothesis ? { direction: asDirection(hypothesis.direction), confidence: null } : null,
    prediction: null,
    observedAt: typeof phenomenon.indices_calculated_at === 'string'
      ? phenomenon.indices_calculated_at
      : new Date().toISOString(),
    warnings: composite === null ? ['ppoi_no_evidence_yet'] : [],
  };
}
