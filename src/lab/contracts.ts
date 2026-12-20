export const METHOD_LAB_CONTRACT_VERSION = 'SFI-METHOD-LAB-RUN-1.0' as const;

export type MethodLabProtocolId =
  | 'chronos_olympics'
  | 'cognitive_relational_lab'
  | 'ct_reentry'
  | 'sociotechnical_simulation'
  | 'economic_simulation'
  | 'mihm_foundation_diagnostic';

export type MethodLabValidationLevel = 'STRUCTURAL' | 'LOGICAL' | 'SIMULATION' | 'RETROSPECTIVE' | 'PROSPECTIVE';
export type MethodLabProtocolStatus = 'REGISTERED' | 'AVAILABLE' | 'OPERATIONAL' | 'DEGRADED';

export type MethodLabProtocolDefinition = {
  id: MethodLabProtocolId;
  name: string;
  purpose: string;
  version: string;
  implementationPath: string;
  executionSurface: string | null;
  persistence: string[];
  epistemicClass: 'SIMULATED';
  maximumValidationLevel: MethodLabValidationLevel;
  promotionRequiresRoot: true;
  canonicalMutationAllowed: false;
  externalExecutionAllowed: false;
};


export type MethodLabResearchLaneMetadata =
  | { lane: 'SYNTHETIC_TEST'; fixtureContract: string; fixtureHash: string; sourceState: 'CONTROLLED_SYNTHETIC' }
  | {
      lane: 'CALIBRATION_HISTORICAL';
      datasetRef: string; datasetHash: string; sourceRefs: string[]; sourceQueryHash: string;
      windowStart: string; windowEnd: string; anonymizationRule: string;
      train: { start: string; end: string }; holdout: { start: string; end: string };
      originalSourceVintage: 'VERIFIED' | 'NOT_VERIFIED';
    }
  | {
      lane: 'LIVE_PROSPECTIVE';
      t0FrozenAt: string; registeredAt: string; targetAt: string; frozenContractHash: string;
      sourceSnapshots: Array<{ sourceRef: string; sha256: string; observedAt: string; availableAt: string; capturedAt: string }>;
      outcomeObservedAt?: string | null;
    };

const validIso = (value: string) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const validHash = (value: string) => /^[a-f0-9]{64}$/i.test(value);
export function assertMethodLabResearchLane(value: MethodLabResearchLaneMetadata) {
  if (!value || !['SYNTHETIC_TEST','CALIBRATION_HISTORICAL','LIVE_PROSPECTIVE'].includes(value.lane)) {
    throw new Error('METHOD_LAB_RESEARCH_LANE_INVALID');
  }
  if (value.lane === 'SYNTHETIC_TEST') {
    if (!value.fixtureContract?.trim() || !validHash(value.fixtureHash) || value.sourceState !== 'CONTROLLED_SYNTHETIC') {
      throw new Error('METHOD_LAB_SYNTHETIC_TEST_PROVENANCE_INVALID');
    }
  }
  if (value.lane === 'CALIBRATION_HISTORICAL') {
    if (!value.datasetRef?.trim() || !validHash(value.datasetHash) || !value.sourceRefs.length ||
        !validHash(value.sourceQueryHash) || !value.anonymizationRule?.trim() ||
        !validIso(value.windowStart) || !validIso(value.windowEnd) ||
        !validIso(value.train.start) || !validIso(value.train.end) ||
        !validIso(value.holdout.start) || !validIso(value.holdout.end) ||
        Date.parse(value.windowStart) > Date.parse(value.train.start) ||
        Date.parse(value.train.end) >= Date.parse(value.holdout.start) ||
        Date.parse(value.holdout.end) > Date.parse(value.windowEnd) ||
        !['VERIFIED','NOT_VERIFIED'].includes(value.originalSourceVintage)) {
      throw new Error('METHOD_LAB_HISTORICAL_CALIBRATION_PROVENANCE_INVALID');
    }
  }
  if (value.lane === 'LIVE_PROSPECTIVE') {
    if (!validIso(value.t0FrozenAt) || !validIso(value.registeredAt) || !validIso(value.targetAt) ||
        Date.parse(value.t0FrozenAt) > Date.parse(value.registeredAt) ||
        Date.parse(value.registeredAt) > Date.parse(value.targetAt) ||
        !validHash(value.frozenContractHash) || !value.sourceSnapshots.length ||
        value.sourceSnapshots.some((s) => !s.sourceRef?.trim() || !validHash(s.sha256) ||
          !validIso(s.observedAt) || !validIso(s.availableAt) || !validIso(s.capturedAt) ||
          Date.parse(s.observedAt) > Date.parse(s.capturedAt) ||
          Date.parse(s.availableAt) > Date.parse(s.capturedAt) ||
          Date.parse(s.capturedAt) > Date.parse(value.registeredAt)) ||
        (value.outcomeObservedAt != null && (!validIso(value.outcomeObservedAt) || Date.parse(value.outcomeObservedAt) < Date.parse(value.targetAt)))) {
      throw new Error('METHOD_LAB_LIVE_PROSPECTIVE_T0_PROVENANCE_INVALID');
    }
  }
  return value;
}

export type MethodLabRunEnvelope = {
  researchLane: MethodLabResearchLaneMetadata;
  contractVersion: typeof METHOD_LAB_CONTRACT_VERSION;
  labRunId: string;
  protocolId: MethodLabProtocolId;
  protocolVersion: string;
  epistemicClass: 'SIMULATED';
  validationLevel: MethodLabValidationLevel;
  datasetHash: string | null;
  parametersHash: string | null;
  seed: string | number | null;
  codeCommit: string | null;
  provider: string | null;
  model: string | null;
  startedAt: string;
  finishedAt: string | null;
  resultHash: string | null;
  evidenceRefs: string[];
  limitations: string[];
  promotionAllowed: false;
};

export function assertMethodLabRunEnvelope(value: MethodLabRunEnvelope) {
  if (value.contractVersion !== METHOD_LAB_CONTRACT_VERSION) throw new Error('method_lab_contract_version_invalid');
  assertMethodLabResearchLane(value.researchLane);
  if (value.epistemicClass !== 'SIMULATED') throw new Error('method_lab_epistemic_class_must_be_simulated');
  if (value.promotionAllowed !== false) throw new Error('method_lab_run_cannot_self_promote');
  if (!value.labRunId || !value.protocolId || !value.protocolVersion || !value.startedAt) throw new Error('method_lab_run_identity_incomplete');
  return value;
}

export * from './experimentContract';
