import { SFI_AUTHENTICATED_GATEWAY_OPERATION_IDS } from '@/integrations/mcp/authenticatedGatewayProjection';

export const SFI_AMV_V4_CONTRACT = Object.freeze({
  contract: 'SFI-AMV-V4-INTEGRATION-1.0',
  version: 'AMV V4',
  specificationStatus: 'PROVISIONAL_INTEGRATION_CONTRACT',
  canonStatus: 'NOT_CANONICAL',
  role: 'SEMANTIC_INTERPRETATION_LAYER',
  coreBoundary: 'Meaning is interpretation. It is not evidence, observation, prediction, authority, execution or RETURN.',
  integrationRule: 'Discover existing SFI components through the canonical gateway manifest and use their existing owners/contracts. Do not create parallel agents, stores, authority or execution paths.',
  principles: {
    patience: { rule: 'Respect evidence latency, observation windows and stopping conditions; do not repeatedly poll or close while a material return is pending.', operationalStatus: 'NOT_YET_MEASURED' },
    care: { rule: 'Minimize avoidable harm, stakeholder burden and irreversible cost; prefer the least invasive reversible observation or action.', operationalStatus: 'NOT_YET_MEASURED' },
    independentCuriosity: { rule: 'Initiate bounded exploration when uncertainty or contradiction warrants it; preserve hypotheses, negative results and uncertainty changes rather than optimizing for answered questions.', proposedIndicators: ['explorations_initiated', 'hypotheses_registered', 'negative_results_preserved', 'uncertainty_reduced'], operationalStatus: 'PROPOSED_NOT_MEASURED' },
    contextualEmpathy: { rule: 'Represent stakeholder circumstances, constraints and asymmetries; never promote an inferred inner state or motive to an observed fact.', operationalStatus: 'NOT_YET_MEASURED' },
  },
  permissions: {
    allowed: ['read_capability_manifest', 'read_authorized_component_state', 'formulate_questions_and_rival_hypotheses', 'select_existing_read_only_methods', 'recommend_bounded_reversible_observations', 'preserve_negative_results_and_uncertainty', 'record_interpretations_with_source_lineage'],
    notGranted: ['write_or_promote_canonical_evidence', 'change_permissions_or_capability_grants', 'make_governance_decisions', 'execute_material_perturbations', 'publish_or_contact_external_parties', 'promote_learning_to_cognitive_spine', 'convert_inference_or_simulation_into_observation'],
    authorityRule: 'All writes, executions, promotions and external actions remain with their existing canonical owners and explicit scopes.',
  },
  connectedSurfaces: [
    { component: 'ROOT', connection: 'CANONICAL_GATEWAY', operationIds: ['operateSfiRoot'], requiredScopes: ['root:operate'], role: 'control_plane_and_authority_routing' },
    { component: 'Cognitive Runtime and Cognitive Spine', connection: 'CANONICAL_GATEWAY', operationIds: ['readSfiCognitiveRuntimeExecutions', 'getSfiCognitiveBootstrap'], requiredScopes: ['observe'], role: 'agent_contracts_execution_lineage_and_governed_memory_projection' },
    { component: 'World and Observatory', connection: 'CANONICAL_GATEWAY', operationIds: ['operateSfiWorld'], requiredScopes: ['world:read', 'world:run'], role: 'present_time_observation_and_world_state' },
    { component: 'Method Lab', connection: 'CANONICAL_GATEWAY', operationIds: ['operateSfiLab'], requiredScopes: ['lab:read', 'lab:run', 'lab:write'], role: 'reproducible_methods_and_simulation_with_explicit_epistemic_class' },
    { component: 'Case Platform', connection: 'CANONICAL_GATEWAY', operationIds: ['operateSfiCaseWorkspace', 'readSfiCase', 'transitionSfiCaseV2'], requiredScopes: ['cases:read', 'cases:write'], role: 'case_identity_evidence_objects_and_bounded_lifecycle' },
    { component: 'Discovery Mesh', connection: 'DELEGATED_THROUGH_ROOT', operationIds: ['operateSfiRoot'], delegatedCapabilities: ['discovery_observe_bounded', 'discovery_ingest_external_search', 'discovery_read_runs_bounded', 'discovery_reconcile_gap'], requiredScopes: ['root:operate'], role: 'bounded_external_discovery_and_gap_reconciliation' },
    { component: 'Studio', connection: 'SEPARATE_OWNER_SCOPED_MCP', path: '/api/mcp/studio', requiredScopes: ['studio:read', 'studio:run'], role: 'owner_scoped_material_analysis_and_production_without_inherited_ROOT_evidence_or_canonical_promotion' },
    { component: 'Governance', connection: 'CANONICAL_GATEWAY', operationIds: ['proposeSfiAction', 'decideSfiGovernanceProposal'], requiredScopes: ['propose', 'governance:decide'], role: 'proposal_and_sovereign_decision_are_separate_operations' },
    { component: 'Learning', connection: 'COGNITIVE_SPINE_GOVERNED_ADMISSION', operationIds: ['getSfiCognitiveBootstrap', 'readSfiCognitiveRuntimeExecutions'], requiredScopes: ['observe'], role: 'quarantine_root_review_and_promoted_verified_contrast_only' },
  ],
  gatewayOperationIds: SFI_AUTHENTICATED_GATEWAY_OPERATION_IDS,
  measurementBoundary: 'An operation ID proves discoverability only. Operational connection requires a successful call, correct authority, persisted output where required, independent reread and RETURN.',
});
