import type { MihmInstrumentType } from './instrumentContract';

export type MihmMethodId =
  | 'MOP_H'
  | 'SCOREFRICTION'
  | 'WORLD_VECTOR'
  | 'PPOI'
  | 'SFI_INSTITUTIONAL';

export const MIHM_OBSERVATION_SUBJECTS = ['PERSON','SESSION','OBJECT','SIGNAL','ARTIFACT','WORLD_CONTEXT','PHENOMENON','CASE','ORGANIZATION','SFI_SYSTEM','UNKNOWN'] as const;
export const MIHM_TEMPORAL_SCOPES = ['POINT_IN_TIME','SESSION','BOUNDED_WINDOW','LONGITUDINAL','CURRENT_WORLD_STATE','UNKNOWN'] as const;
export const MIHM_EVIDENCE_MODALITIES = ['TEXT','AUDIO','VIDEO','IMAGE','SOFTWARE','DATASET','INTERVIEW','FIELD','MODEL','PAPER','CONVERSATION','INSTITUTIONAL_RECORD','TELEMETRY','UNKNOWN'] as const;
export type MihmObservationSubject = typeof MIHM_OBSERVATION_SUBJECTS[number];
export type MihmTemporalScope = typeof MIHM_TEMPORAL_SCOPES[number];
export type MihmEvidenceModality = typeof MIHM_EVIDENCE_MODALITIES[number];

export function normalizeMihmSubject(value: unknown): MihmObservationSubject {
  const candidate = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return MIHM_OBSERVATION_SUBJECTS.includes(candidate as MihmObservationSubject) ? candidate as MihmObservationSubject : 'UNKNOWN';
}
export function normalizeMihmTemporalScope(value: unknown): MihmTemporalScope {
  const candidate = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return MIHM_TEMPORAL_SCOPES.includes(candidate as MihmTemporalScope) ? candidate as MihmTemporalScope : 'UNKNOWN';
}
export function normalizeMihmEvidenceModalities(values: unknown): MihmEvidenceModality[] {
  return Array.isArray(values) ? [...new Set(values.flatMap(value => {
    const candidate = typeof value === 'string' ? value.trim().toUpperCase() as MihmEvidenceModality : 'UNKNOWN';
    return MIHM_EVIDENCE_MODALITIES.includes(candidate) ? [candidate] : [];
  }))] : [];
}

export type MihmMethodSelectionInput = {
  subject: MihmObservationSubject;
  temporalScope: MihmTemporalScope;
  evidenceModalities: MihmEvidenceModality[];
  subjectId?: string | null;
  ownerId?: string | null;
  caseId?: string | null;
  phenomenonId?: string | null;
  sessionId?: string | null;
  worldContextRequested?: boolean;
  requiresTrajectory?: boolean;
  requiresRivalHypothesis?: boolean;
  requiresInterventionTracking?: boolean;
  evidenceCount?: number;
  observationSpanDays?: number;
  isSfiInternal?: boolean;
  requestedMethod?: MihmMethodId | null;
  metadata?: Record<string, unknown>;
};

export type MihmMethodSelectionReasonCode =
  | 'PERSON_OR_SESSION'
  | 'BOUNDED_OBJECT_OR_SIGNAL'
  | 'WORLD_CONTEXT'
  | 'LONGITUDINAL_PHENOMENON'
  | 'CASE_REQUIRES_CONTAINER'
  | 'ORGANIZATION_REQUIRES_CASE_CONTAINER'
  | 'SFI_INSTITUTIONAL_STATE'
  | 'SUPPORTING_WORLD_CONTEXT'
  | 'SUPPORTING_OBJECT_ANALYSIS'
  | 'SUPPORTING_PERSONAL_IMPACT'
  | 'REQUESTED_METHOD_COMPATIBLE'
  | 'REQUESTED_METHOD_INCOMPATIBLE'
  | 'REQUESTED_METHOD_NOT_PRIMARY'
  | 'INSUFFICIENT_CLASSIFICATION';

export type MihmMethodSelectionBlocker = {
  code:
    | 'SUBJECT_UNKNOWN'
    | 'SUBJECT_SCOPE_INCOMPATIBLE'
    | 'TEMPORAL_SCOPE_REQUIRED'
    | 'TEMPORAL_SCOPE_INCOMPATIBLE'
    | 'SESSION_ID_REQUIRED'
    | 'OBJECT_ID_REQUIRED'
    | 'WORLD_SOURCE_REQUIRED'
    | 'PHENOMENON_ID_OR_CREATION_REQUIRED'
    | 'INSTITUTIONAL_SCOPE_REQUIRED'
    | 'REQUESTED_METHOD_CONFLICT';
  message: string;
  field?: keyof MihmMethodSelectionInput;
};

/** Requirements for a future independent measurement study, not a certificate. */
export type MihmMeasurementPlan = {
  scientificStatus:'REQUIRES_INDEPENDENT_VALIDATION';
  measurand:string;
  reference:string;
  control:string;
  errorPolicy:string;
  abstention:string;
  identifiability:string;
};
export type MihmSelectedMethod = {
  methodId: MihmMethodId;
  instrumentType: MihmInstrumentType;
  role: 'PRIMARY' | 'SUPPORTING';
  reasonCodes: MihmMethodSelectionReasonCode[];
  objectId: string | null;
  requiredInputs: string[];
  expectedOutputs: string[];
  answers: string[];
  assumptions: string[];
  failureModes: string[];
  falsificationOrContrast: string[];
  measurementPlan: MihmMeasurementPlan;
  computationalCost: 'LOW' | 'MEDIUM' | 'HIGH' | 'EXTERNAL';
  epistemicOutput: 'OBSERVED' | 'DERIVED' | 'INFERRED' | 'SIMULATED';
};

export type MihmMethodSelectionResult = {
  version: '2026-08-05.method-selection.v1';
  status: 'READY' | 'BLOCKED' | 'AMBIGUOUS';
  primary: MihmSelectedMethod | null;
  supporting: MihmSelectedMethod[];
  blockers: MihmMethodSelectionBlocker[];
  rationale: string[];
  confidence: number;
  confidenceBasis: 'HEURISTIC_INPUT_COMPLETENESS_NOT_EMPIRICAL_CONFIDENCE';
  executionBoundary: 'SELECTION_ONLY_NOT_AUTHORIZATION_OR_RETURN';
  requiresGovernanceReview: boolean;
};
