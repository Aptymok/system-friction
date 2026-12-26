import { MIHM_METHOD_REGISTRY } from '@/methods/mihm/methodologyRegistry';
import { MIHM_PHI_REGISTRY } from '@/methods/mihm/phiContract';
import { MOPS_PROTOCOLS, MOPS_CONTRACT_VERSION } from '@/methods/mops/contract';
import { METHOD_LAB_PROTOCOLS } from '@/lab/registry';
import { REALITY_PASSPORT_STAGES } from '@/core/graph/realityChainProjection';
import { SFI_DEVELOPMENT_REGISTRY, type SfiDevelopmentEntry } from './developmentRegistry';

type Override = Pick<SfiDevelopmentEntry,'state'|'implementation'|'nextGate'>;

const IMPLEMENTATION_OVERRIDES:Record<string,Override>={
  'inference-trace':{
    state:'READY',
    implementation:'Executable inference traces are persisted inside an SFI operating cycle with primary hypothesis, rivals, unknowns, discriminating observations, stopping condition, evidence references and ROOT audit. The trace remains INFERRED and cannot promote itself.',
    nextGate:'Run the rival-hypothesis discrimination benchmark and measure failure modes; this is validation work, not missing platform implementation.',
  },
  'digital-product-trajectory':{
    state:'READY',
    implementation:'A distinct Digital Product / Artifact Trajectory product capability is now wired into the central SFI operating cycle: evidence-bound trajectory events preserve object identity, parent relation, platform/source, observed time, optional real artifact hash, provenance marker and semantic state without inventing propagation claims.',
    nextGate:'Run a real cross-platform artifact case through registration → observation → trajectory → intervention/return and evaluate identity/drift claims; this is operational validation, not missing pipeline wiring.',
  },
};

export const SFI_RESOLVED_DEVELOPMENT_REGISTRY:SfiDevelopmentEntry[]=SFI_DEVELOPMENT_REGISTRY.map(entry=>{
  const override=IMPLEMENTATION_OVERRIDES[entry.id];
  return override?{...entry,...override}:entry;
});

export function summarizeResolvedDevelopment(){
  const core=SFI_RESOLVED_DEVELOPMENT_REGISTRY.filter(item=>['PRODUCT','INFRASTRUCTURE'].includes(item.classification));
  const blocking=core.filter(item=>['IN_DEVELOPMENT','GATED'].includes(item.state));
  const research=SFI_RESOLVED_DEVELOPMENT_REGISTRY.filter(item=>['PROGRAM','LAB_ONLY'].includes(item.classification));
  const genealogy=SFI_RESOLVED_DEVELOPMENT_REGISTRY.filter(item=>['ABSORBED','ARCHIVED'].includes(item.classification));
  return {
    coreTotal:core.length,
    coreImplemented:core.length-blocking.length,
    coreBlocking:blocking.map(item=>item.id),
    researchCount:research.length,
    genealogyCount:genealogy.length,
    implementationOverrides:Object.keys(IMPLEMENTATION_OVERRIDES),
  };
}


// Compatibility aliases used by the existing universal cycle and bootstrap.
// They identify a registered development, not a new method or authority.
export const SFI_UNIVERSAL_METHOD_REFS = {
  SFI_INFERENCE:'inference-trace', DIOL_SF:'diol-sf', MIHM_V3:'mihm',
  PPOI:'ppoi', MOP_H:'mop-h', MOP_S:'mop-s', FAD:'fad', WSV:'worldspect',
  SCOREFRICTION:'scorefriction', SFI_INSTITUTIONAL:'longitudinal-system-friction-framework',
  MINIMAL_FIELD_PERTURBATION:'minimal-field-perturbation',
  TRANSDIMENSIONAL_COHERENCE:'cross-domain-coherence',
  OBSERVATION_AND_RESULT_CONTRAST:'return-contrast',
  CONFIGURATION_AND_RESPONSE_LIBRARY:'configuration-response-library',
} as const;

const ADDITIONAL_METHOD_REFS = [
    {id:'reality-chain', label:'Reality Chain', status:'CODE_PROJECTION_LOCATED', source:'src/core/graph/realityChainProjection.ts'},
    {id:'reality-passport', label:'Reality Passport', status:'CODE_PROJECTION_LOCATED', source:'src/core/graph/realityChainProjection.ts'},
    {id:'mihm-t', label:'MIHM-T', status:'RESEARCH_NOT_VALIDATED', source:'docs/research/SFI-MIHM-T-TIMELINE-OBSERVATORY-V01.md'},
    {id:'mihm-foundation', label:'MIHM Foundation P1–P4', status:'RESEARCH_CONTRACT_LOCATED', source:'docs/research/SFI-MIHM-FOUNDATION-RESEARCH-PROGRAM-001.md'},
    {id:'felt-world', label:'The Felt World', status:'RESEARCH_DOCUMENT_LOCATED', source:'docs/research/THE-FELT-WORLD-EVIDENCE-APPLICATION-001.md'},
    {id:'i2e', label:'I²E', status:'DECLARED_SCOPE_CONTRACT_UNVERIFIED', source:'Founder-declared scope; executable contract not verified'},
    {id:'prm', label:'PRM / Perceptual Response Map', status:'DOCUMENTED_EXECUTABLE_CONTRACT_UNVERIFIED', source:'docs/research/THE-FELT-WORLD-EVIDENCE-APPLICATION-001.md'},
    {id:'sfi-psi', label:'SFI-PSI', status:'CODE_LOCATED_RUNTIME_UNVERIFIED', source:'src/methods/sfi-psi/analyzer.ts'},
    {id:'sft', label:'SFT', status:'THEORY_CANDIDATE', source:'src/core/cycle/universalSignalCycle.ts'},
  ];

// Resolve existing source identities, including the WVS spelling used in The
// Felt World, without creating another development or upgrading research status.
const METHOD_ALIASES: Record<string, string> = {
  WORLD_VECTOR:'worldspect', WVS:'worldspect', WORLDSPECT:'worldspect',
  MIHM:'mihm', I2E:'i2e', 'I²E':'i2e', PRM:'prm', 'MIHM-T':'mihm-t',
  REALITY_CHAIN:'reality-chain', REALITY_PASSPORT:'reality-passport',
};
export function resolveUniversalMethodReferences(methods: string[]) {
  return [...new Set(methods)].map(method => {
    const normalized = method.trim().toUpperCase();
    const identity = SFI_UNIVERSAL_METHOD_REFS[normalized as keyof typeof SFI_UNIVERSAL_METHOD_REFS]
      ?? METHOD_ALIASES[normalized] ?? method.trim().toLowerCase();
    const development = SFI_RESOLVED_DEVELOPMENT_REGISTRY.find(entry => entry.id === identity);
    const reference = ADDITIONAL_METHOD_REFS.find(entry => entry.id === identity);
    return {
      method,
      developmentId: development?.id ?? null,
      referenceId: development?.id ?? reference?.id ?? null,
      declaredState: development?.state ?? reference?.status ?? null,
      status: development
        ? ['LAB_ONLY','PROGRAM','ARCHIVED','ABSORBED'].includes(development.classification)
          ? 'RESEARCH_OR_GENEALOGY_NOT_EXECUTION' as const
          : 'CANDIDATE_NOT_EXECUTION' as const
        : reference ? 'SOURCE_REFERENCE_NOT_EXECUTION' as const : 'UNREGISTERED_REFERENCE' as const,
    };
  });
}

// Read-only reconciliation of the existing owners. Entries are not promoted;
// a declared lifecycle or a source symbol is not an observed runtime receipt.
export function readInstitutionalMethodInventory() {
  // A catalog cannot decide a particular measurement claim. Mark every source
  // identity as subject to the shared per-claim contractual gate, not certified.
  const identificationAdmission={
    status:'UNASSESSED_IN_INVENTORY' as const,
    requiredForEmpiricalClaims:true as const,
    empiricalCalibrationVerified:false as const,
    gateRef:'src/lab/experimentContract.ts#assessRealityGrounding',
  };
  const developments = SFI_RESOLVED_DEVELOPMENT_REGISTRY.map(entry => ({
    ...entry, identificationAdmission, sourceRef: 'src/core/institutional/developmentRegistry.ts#' + entry.id,
    runtimeReturn: 'NOT_OBSERVED_IN_THIS_PROJECTION' as const,
  }));
  const mihm = Object.values(MIHM_METHOD_REGISTRY).map(method => ({
    id: method.id, label: method.label, version: method.formulaVersion,
    source: method.formulaAuthority, inputs: method.primaryInputs, outputs: method.outputs,
    exclusions: method.exclusions, measurementPlan: method.measurementPlan, identificationAdmission, status: 'DEFINED_IN_CODE' as const,
  }));
  const lab = METHOD_LAB_PROTOCOLS.map(protocol => ({
    id: protocol.id, label: protocol.name, version: protocol.version,
    source: protocol.implementationPath, maximumValidationLevel: protocol.maximumValidationLevel,
    status: 'REGISTERED_SIMULATION_CONTRACT' as const,
    promotionRequiresRoot: protocol.promotionRequiresRoot, identificationAdmission,
  }));
  const mops = MOPS_PROTOCOLS.map(protocol => ({
    id: protocol.id, label: protocol.label, version: MOPS_CONTRACT_VERSION,
    status: protocol.status, prohibitions: protocol.prohibitions, identificationAdmission,
  }));
  // Documented or code-located items missing from the older development register.
  // These are reconciliation references, not additions to the canonical corpus.
  return {
    developments, mihm, lab, mops, additionalRefs: ADDITIONAL_METHOD_REFS.map(ref=>({...ref,identificationAdmission})),
    phiSymbols: Object.keys(MIHM_PHI_REGISTRY),
    realityPassportStages: [...REALITY_PASSPORT_STAGES],
    boundary: 'Source inventory only; actual evidence, authority, runtime, validation and RETURN must be checked per method. Distinct source records may refer to the same development.',
  };
}
