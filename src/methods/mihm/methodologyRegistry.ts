import type { MihmInstrumentType } from './instrumentContract';
import { getMihmPhiDefinition, type MihmPhiSymbol } from './phiContract';
import type { MihmMethodId, MihmObservationSubject, MihmTemporalScope, MihmMeasurementPlan } from './methodSelectionContract';

export type MihmMethodDefinition = {
  id: MihmMethodId;
  label: string;
  instrument: string;
  instrumentType: MihmInstrumentType;
  homeostaticSymbol: MihmPhiSymbol;
  dimension: string;
  purpose: string;
  validSubjects: MihmObservationSubject[];
  validTemporalScopes: MihmTemporalScope[];
  primaryInputs: string[];
  outputs: string[];
  exclusions: string[];
  answers: string[];
  assumptions: string[];
  failureModes: string[];
  falsificationOrContrast: string[];
  measurementPlan: MihmMeasurementPlan;
  computationalCost: 'LOW' | 'MEDIUM' | 'HIGH' | 'EXTERNAL';
  epistemicOutput: 'OBSERVED' | 'DERIVED' | 'INFERRED' | 'SIMULATED';
  formulaAuthority: string;
  formulaVersion: string;
};

function formulaFor(symbol: MihmPhiSymbol) {
  const definition = getMihmPhiDefinition(symbol);
  return { homeostaticSymbol: symbol, dimension: definition.dimension, formulaAuthority: definition.formulaAuthority, formulaVersion: definition.formulaVersion };
}

export const MIHM_METHOD_REGISTRY: Record<MihmMethodId, MihmMethodDefinition> = {
  MOP_H: {
    id: 'MOP_H',
    label: 'MOP-H',
    instrument: 'MOP-H',
    instrumentType: 'PERSONAL',
    ...formulaFor('PHI_H'),
    purpose: 'Observar el estado de una persona dentro de una sesión identificada y permitir contraste antes/después.',
    validSubjects: ['PERSON', 'SESSION'],
    validTemporalScopes: ['SESSION', 'POINT_IN_TIME', 'BOUNDED_WINDOW'],
    primaryInputs: ['sessionId', 'IHG', 'NTI', 'LDI', 'GO', 'EPSILON'],
    outputs: ['PHI_H', 'personal_session_state', 'before_after_comparison'],
    exclusions: [
      'No representa el estado institucional, mundial, organizacional ni de un artefacto.',
      'PHI_H no se promedia con otros índices Phi.',
    ],
    answers: ['What changed within an identified human session under the declared MOP-H measurements?'],
    assumptions: ['A session identity is stable enough for within-session comparison.', 'Required MOP-H inputs are observed or explicitly declared rather than imputed.'],
    failureModes: ['Missing session identity.', 'Pre/post measurements are not comparable.', 'Inputs are inferred or imputed without provenance.'],
    falsificationOrContrast: ['Compare the bounded before/after session observations; preserve disagreement instead of averaging it away.'],
    measurementPlan: {
      scientificStatus: 'REQUIRES_INDEPENDENT_VALIDATION',
      measurand: 'Within-session change in a specified self-report scale or observed task performance; retain units and consent.',
      reference: 'Separate consented participant report or blinded observation of the same task at the same time; no proxy for subjective experience by default.',
      control: 'Comparable session without intervention and a known bounded task change; counterbalance order and demand effects.',
      errorPolicy: 'Predeclare scale anchors, missingness, test-retest uncertainty, and meaningful change; separate self-report from observed behavior.',
      abstention: 'Missing consent, incomparable session or measures, or unverified relation between proxy and target.',
      identifiability: 'Fix the session-level estimand and scale; distinguish true within-session change from order, observer, instrument and demand effects with consented repeated/independent measurements.',
    },
    computationalCost: 'LOW',
    epistemicOutput: 'DERIVED',
  },
  SCOREFRICTION: {
    id: 'SCOREFRICTION',
    label: 'ScoreFriction',
    instrument: 'SCOREFRICTION',
    instrumentType: 'SYSTEMIC',
    ...formulaFor('PHI_S'),
    purpose: 'Medir continuidad y fricción formal, estructural, semántica, memética o longitudinal en un objeto delimitado.',
    validSubjects: ['OBJECT', 'SIGNAL', 'ARTIFACT'],
    validTemporalScopes: ['POINT_IN_TIME', 'BOUNDED_WINDOW'],
    primaryInputs: ['subjectId', 'evidenceModalities', 'feature_vectors'],
    outputs: ['IHG', 'NTI', 'LDI', 'XI', 'PHI_S', 'F_S', 'object_vector'],
    exclusions: [
      'No sustituye un caso longitudinal ni describe por sí solo una organización completa.',
      'PHI_S no representa el estado institucional de SFI.',
    ],
    answers: ['What bounded formal, structural, semantic, memetic or longitudinal friction is measurable in this identified object?'],
    assumptions: ['The object boundary and feature provenance are explicit.', 'Compared feature vectors are commensurable at the declared resolution.'],
    failureModes: ['Object identity drift.', 'Feature vectors come from incompatible resolutions.', 'Missing provenance for compared measurements.'],
    falsificationOrContrast: ['Recompute from the same bounded evidence under the declared formula and compare against an independently observed object state.'],
    measurementPlan: {
      scientificStatus: 'REQUIRES_INDEPENDENT_VALIDATION',
      measurand: 'Cost and quality of a specified bounded artifact function; feature scores are descriptive until linked to that function.',
      reference: 'Independent task outcome, time/resource measurement and blinded quality assessment, not the artifact embedding itself.',
      control: 'Equal-output artifacts with known resource differences; equal-cost variants with irrelevant visual/semantic changes.',
      errorPolicy: 'Preserve per-unit cost, outcome quality and measurement uncertainty; do not pool incommensurate feature measures.',
      abstention: 'No stable artifact/function boundary, same-quality criterion, or independent target measurement.',
      identifiability: 'Identify cost difference conditional on function and quality against equal-output controls; abstain if semantic similarity and functional equivalence cannot be discriminated.',
    },
    computationalCost: 'MEDIUM',
    epistemicOutput: 'DERIVED',
  },
  WORLD_VECTOR: {
    id: 'WORLD_VECTOR',
    label: 'World Vector / WorldSpect',
    instrument: 'WORLD_VECTOR',
    instrumentType: 'WORLD',
    ...formulaFor('PHI_W'),
    purpose: 'Observar el contexto exterior multidominio y su presión sobre casos, fenómenos y decisiones.',
    validSubjects: ['WORLD_CONTEXT'],
    validTemporalScopes: ['CURRENT_WORLD_STATE', 'BOUNDED_WINDOW', 'LONGITUDINAL'],
    primaryInputs: ['worldspect_sources', 'domain_breakdown', 'observed_at', 'source_freshness'],
    outputs: ['WSI', 'NTI', 'PHI_W', 'dominant_signal', 'source_health', 'world_trajectory'],
    exclusions: [
      'No atribuye causalidad a una persona u organización y no resuelve una hipótesis de caso.',
      'PHI_W es contexto mundial y no se promedia con PHI_SFI.',
    ],
    answers: ['What externally observed multidomain state and pressure are present at the declared observation time?'],
    assumptions: ['Sources are time-bounded and their provenance/freshness is available.', 'Domain aggregation does not imply causal attribution.'],
    failureModes: ['Stale or missing source observations.', 'Cross-domain aggregation hides incompatible temporal windows.', 'Context is mistaken for case causality.'],
    falsificationOrContrast: ['Reobserve the same declared domains at a later comparable window and contrast the vector without backdating knowledge.'],
    measurementPlan: {
      scientificStatus: 'REQUIRES_INDEPENDENT_VALIDATION',
      measurand: 'Native quantities in their declared scope, units, time and source; world pressure is a separate unvalidated construct.',
      reference: 'Independent observation of the same quantity and boundary with stated common-source dependencies; separately measured impact for pressure.',
      control: 'Missing source, source-definition change and irrelevant source-volume change must not masquerade as world pressure.',
      errorPolicy: 'Evaluate source timing, revision, coverage, bias and uncertainty; calibrate one target at a time, never sum unlike quantities.',
      abstention: 'Uncalibrated pressure, absent corroborating functional effect, incompatible scopes or unknown source availability; preserve native observations.',
      identifiability: 'For every native quantity, identify the matching observable and independent reference including common upstream inputs. Pressure itself remains unidentified without a measured functional effect and discriminating rival controls.',
    },
    computationalCost: 'MEDIUM',
    epistemicOutput: 'DERIVED',
  },
  PPOI: {
    id: 'PPOI',
    label: 'PPOI',
    instrument: 'PPOI',
    instrumentType: 'PHENOMENOLOGICAL',
    ...formulaFor('PHI_F'),
    purpose: 'Mantener y recalibrar un fenómeno o caso longitudinal con evidencia acumulada, trayectoria e hipótesis rival.',
    validSubjects: ['PHENOMENON', 'CASE', 'ORGANIZATION'],
    validTemporalScopes: ['LONGITUDINAL', 'BOUNDED_WINDOW'],
    primaryInputs: ['phenomenonId_or_creation', 'evidence', 'observed_at', 'ownerId'],
    outputs: ['PPOI_COMPOSITE_0_5', 'PHI_F', 'trajectory', 'current_hypothesis', 'rival_hypothesis', 'evidence_span'],
    exclusions: [
      'No debe abrirse para una lectura puntual que puede resolverse con MOP-H o ScoreFriction.',
      'El compuesto PPOI 0-5 debe normalizarse antes de representarse como PHI_F.',
    ],
    answers: ['How does a bounded phenomenon or case change longitudinally under accumulated evidence and rival hypotheses?'],
    assumptions: ['Phenomenon/case identity is reconstructable across observations.', 'Observation times and evidence lineage are preserved.'],
    failureModes: ['Identity drift across the longitudinal record.', 'Later knowledge overwrites what was known earlier.', 'A repeated pattern is promoted to attractor or cause without contrast.'],
    falsificationOrContrast: ['Freeze primary/rival hypotheses and acquire an independent discriminating observation or RETURN before recalibration.'],
    measurementPlan: {
      scientificStatus: 'REQUIRES_INDEPENDENT_VALIDATION',
      measurand: 'Time-bounded change in a specified phenomenon, its functional outcomes and observed recovery, not recurrence alone.',
      reference: 'Independent dated outcome or actual RETURN, with preserved initial hypothesis, rival, and observation window.',
      control: 'Matched reference, no-intervention or alternative explanation; contrast apparent recurrence with independent functional restoration.',
      errorPolicy: 'Predeclare loss, uncertainty, time window and missing/censored outcomes; keep original and revised hypotheses distinct.',
      abstention: 'No independently observed bounded outcome, unstable phenomenon identity, or unavailable original information cutoff.',
      identifiability: 'Hold case identity and prior information cutoff fixed; discriminate recurrence, recovery and rival mechanisms with independent time-matched outcomes. No causal claim without common support.',
    },
    computationalCost: 'MEDIUM',
    epistemicOutput: 'INFERRED',
  },
  SFI_INSTITUTIONAL: {
    id: 'SFI_INSTITUTIONAL',
    label: 'SFI Institutional State',
    instrument: 'SFI_INSTITUTIONAL',
    instrumentType: 'INSTITUTIONAL',
    ...formulaFor('PHI_SFI'),
    purpose: 'Observar la capacidad de SFI para cerrar longitudinalmente observación, decisión, ejecución, resultado y memoria.',
    validSubjects: ['SFI_SYSTEM'],
    validTemporalScopes: ['POINT_IN_TIME', 'BOUNDED_WINDOW', 'LONGITUDINAL'],
    primaryInputs: ['institutional_IHG', 'institutional_NTI', 'institutional_LDI', 'institutional_XI'],
    outputs: ['PHI_SFI', 'F_S', 'regime', 'reality_debt', 'execution_closure'],
    exclusions: [
      'No es promedio ni sustitución de PHI_H, PHI_S, PHI_F o PHI_W.',
      'Sólo puede existir para un snapshot institucional identificado y trazable.',
    ],
    answers: ['Can SFI reconstruct and close its own observation-decision-execution-RETURN-memory cycle at the declared institutional snapshot?'],
    assumptions: ['Institutional events, authority and RETURN lineage are persisted.', 'Snapshot boundaries are explicit.'],
    failureModes: ['Execution response is mistaken for persisted state.', 'Closure exists without verified RETURN.', 'Learning is promoted without ROOT governance.'],
    falsificationOrContrast: ['Replay the institutional cycle from persisted events and verify that the same closure/RETURN boundary is reconstructable.'],
    measurementPlan: {
      scientificStatus: 'REQUIRES_INDEPENDENT_VALIDATION',
      measurand: 'Reconstructable institutional actions and measured resource/function outcomes over specified time windows.',
      reference: 'Independent audit of complete records, authorized action and externally observable RETURN or validated cost/outcome receipt.',
      control: 'Known missing/reordered evidence and open cases must not look closed; compare intervention to competent baseline.',
      errorPolicy: 'Measure completeness against a fixed scope and cutoff; costs, duration and authority are separate; report unresolved cases and errors.',
      abstention: 'No independent authority/effect evidence or complete reconstruction scope; an internal status flag cannot establish closure.',
      identifiability: 'Distinguish a declared closed state from reconstructable authorized action and independent effect; missing/reordered-record controls must identify loss without assuming missing data are zero.',
    },
    computationalCost: 'MEDIUM',
    epistemicOutput: 'DERIVED',
  },
};

export function getMihmMethodDefinition(id: MihmMethodId): MihmMethodDefinition {
  return MIHM_METHOD_REGISTRY[id];
}
