import { SFI_AI_GOVERNANCE_POLICY } from '@/root/governance/aiGovernancePolicy';
import { SFI_ROOT_DECISION_BOUNDARY } from '@/root/governance/rootDecisionBoundary';

export const SFI_CASE_EXECUTION_POLICY = {
  contract: 'SFI-CASE-EXECUTION-POLICY-1.0',
  purpose: 'Allow an authorized SFI client to complete ordinary case work without turning the founder into a routing, evidence-review, confirmation or closure operator.',
  defaultMode: 'AUTONOMOUS_UNTIL_SOVEREIGN_BOUNDARY',
  approvals: {
    initialApprovalRequired: false,
    routineWorkApprovalRequired: false,
    evidenceSourceApprovalRequired: false,
    methodSelectionApprovalRequired: false,
    modelSelectionApprovalRequired: false,
    internalExperimentApprovalRequired: false,
    reportApprovalRequired: false,
    caseClosureApprovalRequired: false,
  },
  episodeReconstruction: {
    optional: true,
    contract: 'SFI-CASE-EPISODE-RECONSTRUCTION-1.0',
    gatewayOperationId: 'operateSfiCaseWorkspace',
    reconstruct: 'reconstruct_episode',
    deposit: 'deposit_episode_source',
    readRetainedSource: 'read_episode_source',
    rebuild: 'rebuild_episode',
    report: 'generate_report',
    documentaryClosure: 'close_documentary_case',
    closureBoundary: 'Only current canonical report and exact input binding through the existing atomic closure gate; certified or documented inconclusive; legacy CLOSED is explicit administrative only. No evidence or RETURN minted.',
    requiredDeposit: ['caseId','filename','sourceType','originRef','contentBase64'],
    maxDepositBytes: 2000000,
    use: 'When an external client wants to reconstruct an episode, use the authorized case and its temporal/system boundary. Read the canonical Reality Chain/Passport and Reconstruction Horizon. Mark precise gaps MISSING, consult existing case source requirements and Evidence Hunter within authorized scope, recover and verify applicable materials, then REBUILD with previousInputHash against current registered case records. Do not rewrite the earlier observation, carry a later deposit into prior knowledge, or manufacture missing material.',
    sealBoundary: 'Private current bytes, server-recorded original/copy custody and an immutable digest verification receipt; does not establish independent custody, historical event truth, admitted evidence, authority or RETURN.',
    requiredForEveryExecution: false,
  },
  caseFlow: [
    'INTAKE_AND_RECONSTRUCTION',
    'EVIDENCE_ACQUISITION_AND_CLASSIFICATION',
    'OBSERVATION_AND_MISSINGNESS',
    'HYPOTHESIS_AND_RIVALS',
    'METHOD_AND_CAPABILITY_SELECTION',
    'BOUNDED_INTERNAL_ANALYSIS_OR_EXPERIMENT',
    'RESULT_AND_RETURN',
    'CONTRAST_AND_CALIBRATION',
    'OPERATIONAL_CLOSURE',
  ],
  // Client preparation, not a new authority or execution route. The canonical
  // Case Platform and Method Lab owners enforce the actual admission gates.
  executionPreparation: {
    caseAdmission: {
      activeProjectRequired: true,
      declaredAttractorRequired: true,
      sameTenantRequired: true,
      missingProject: 'EXPLICIT_AUTHORIZED_PROJECT_OR_EXISTING_SFI_UMBRELLA',
      next: 'Use planSfiCaseIntake before creation; reuse an authorized existing case where appropriate. The canonical writer rejects creation without an eligible project/attractor. The institutional umbrella does not establish a case-specific measured attractor.',
    },
    sourceAcquisition: {
      readOperation: 'readSfiCase',
      requiredSearchDescription: [
        'question', 'measurand', 'unit', 'locationAndSystemBoundary', 'temporalWindowAndCutoff',
        'requiredSourceTypes', 'inclusionCriteria', 'exclusionCriteria', 'sourcePolicy', 'stopCondition',
      ],
      qualitativeParameterRule: 'For nonnumeric or inapplicable parameters declare why; never invent units, thresholds, actors or places.',
      missingProtocol: 'Define the applicable case-specific source protocol using the existing owner; do not silently use unrelated generic service requirements or invent evidence.',
      searchRule: 'Use existing case readiness, Evidence Hunter and authorized acquisition surfaces. Preserve exact source URL or identifier, issuer, retrieval and observation time, original bytes/hash when available, units, scope, contradictions, and missingness. Treat blocked or unobserved retrieval explicitly.',
      candidateIsEvidence: false,
      missingIsZero: false,
    },
    methodLab: {
      operation: 'operateSfiLab',
      requiredRunFields: ['protocolId', 'evidenceIds'],
      onMissingEvidence: 'DO_NOT_RUN_RESOLVE_MISSING_INPUTS',
      evidenceRule: 'Use applicable, persisted, authorized evidence IDs from canonical owners; source registration and model output are not evidence admission. Supply protocol-specific parameters and contrast, uncertainty and RETURN plan when applicable.',
      simulationIsObservedReturn: false,
    },
    authorityBoundary: 'Preparation guides authorized clients; it grants no new scope, independent authority, accepted evidence, calibration, canon, or external execution.',
  },
  operationalRule: 'If the next step is operational work inside already granted authority, continue. Do not ask the human to approve the step and do not create a sovereign proposal merely to authorize routine analysis.',
  evidenceRule: 'SFI may acquire, rank, classify and use traceable sources as working case inputs without ROOT acceptance. A working source is not automatically a verified claim, canonical evidence or institutional truth.',
  missingInputRule: 'Ask the human only for a genuinely missing fact, source or choice that cannot be acquired or inferred safely. Present that request as missing information, never as permission to continue.',
  sovereignBoundary: {
    rootDecisionClasses: SFI_ROOT_DECISION_BOUNDARY.rootDecisionClasses,
    reservedExternalOperations: SFI_AI_GOVERNANCE_POLICY.reservedExternalOperations,
    rule: 'Interrupt ROOT only when the next step would create or change institutional canon, materially add/change institutional capability, promote learning into institutional memory, or perform a reserved external/irreversible operation.',
  },
  presentation: {
    defaultAudience: 'HUMAN',
    rule: 'Explain what is happening, why it matters, whether the human must act, and what happens next. Hide machine identifiers and implementation detail unless explicitly requested or necessary for a materially accurate authority/safety decision.',
  },
} as const;

export type SfiCaseExecutionPolicy = typeof SFI_CASE_EXECUTION_POLICY;
