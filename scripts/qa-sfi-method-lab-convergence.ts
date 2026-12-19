import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,
  METHOD_LAB_EXPERIMENT_TYPES,
  assertMethodLabExperimentPreregistration,
  assertMethodLabExperimentRun,
  type MethodLabExperimentPreregistration,
  type MethodLabExperimentRun,
} from '../src/lib/method-lab/experimentContract';

function read(path: string) { return readFileSync(path, 'utf8'); }

const contracts = read('src/lib/method-lab/contracts.ts');
assert.match(contracts, /SFI-METHOD-LAB-RUN-1\.0/, 'Shared Method Lab contract version must remain explicit.');
assert.match(contracts, /epistemicClass: 'SIMULATED'/, 'Method Lab run contract must remain SIMULATED.');
assert.match(contracts, /promotionAllowed: false/, 'Method Lab runs must not self-promote.');
assert.match(contracts, /export \* from '\.\/experimentContract'/, 'General experiment contract must be exposed through the existing Method Lab contract owner.');

// SFI-METHOD-LAB-EXPERIMENT-CONTRACT-1.0 — R3 first-class experiment gate.
const methodLabReadModel = read('src/lib/method-lab/readModel.ts');
const rootScene = read('src/app/[scene]/page.tsx');
const neuralRootUi = read('src/components/sfi/RootNeuralGraphView.tsx');
const quarantine = read('src/lib/sfi/universalLearningQuarantine.ts');
assert.ok(methodLabReadModel.includes('readMethodLabFieldLearningStates'), 'ROOT field must read Method Lab learning governance without treating it as observation.');
assert.ok(methodLabReadModel.includes('LEARNING_STATE_IS_GOVERNANCE_NOT_OBSERVATION'), 'Learning state projection must preserve the governance/observation boundary.');
assert.ok(rootScene.includes('readMethodLabFieldLearningStates'), 'ROOT must project governed learning state on the same neural field node.');
assert.ok(neuralRootUi.includes('learningState?:') && neuralRootUi.includes('Learning: {displayLabel(selected.learningState?.state') && neuralRootUi.includes('selected.learningState?.boundary'), 'Neural field HUB must distinguish quarantine/promotion state from the underlying contrast.');
assert.ok(neuralRootUi.includes('mutatesHistoricalObservation') === false && neuralRootUi.includes('learningState?:'), 'ROOT presentation must not introduce a historical-observation mutation path.');
assert.ok(methodLabReadModel.includes('readMethodLabFieldMethodResults'), 'ROOT field must have a server-owned reader for persisted Method Lab results.');
assert.ok(methodLabReadModel.includes('projectMethodLabMethodResult'), 'Persisted runs must pass the Method Lab result contract before ROOT projection.');
assert.ok(rootScene.includes('readMethodLabFieldMethodResults'), 'ROOT must consume persisted Method Lab results without duplicating persistence.');
assert.ok(rootScene.includes('methodResult: methodResults.get(node.nodeId) ?? null'), 'ROOT nodes must expose a bounded method-result reading when one exists.');
assert.ok(neuralRootUi.includes('methodResult?:') && neuralRootUi.includes('Method contrast: {selected.methodResult?.contrastStatus') && neuralRootUi.includes("selected.methodResult?.epistemicClass ?? 'UNKNOWN'"), 'Neural field HUB must distinguish persisted Method Lab result presence without manufacturing execution.');

const experimentPersistence = read('src/lib/method-lab/experimentPersistence.ts');
for (const token of [
  'persistMethodLabRealityReturn',
  'recordMethodLabContrastLearningCandidate',
  "classification: 'OPERATIONAL_EVIDENCE'",
  "source: 'METHOD_LAB_CONTRAST'",
  'recordUniversalLearningCandidate',
  'methodLabReturnId',
  "mode: 'experiment_return_contrast'",
  "phase: 'CONTRAST_AVAILABLE'",
  "original.artifacts.CONTRAST.status !== 'PENDING_RETURN'",
  'the executed run is never rewritten',
]) assert.ok(experimentPersistence.includes(token), `method_lab_return_append_boundary_missing:${token}`);
assert.ok(methodLabReadModel.includes("mode.eq.experiment_return_contrast"), 'ROOT method-result reader must inspect immutable RETURN contrast records.');
assert.ok(methodLabReadModel.includes("text(item.mode) !== 'experiment_return_contrast'"), 'ROOT must prefer a valid RETURN contrast over its earlier pending run.');

const experimentContract = read('src/lib/method-lab/experimentContract.ts');
assert.equal(METHOD_LAB_EXPERIMENT_CONTRACT_VERSION, 'SFI-METHOD-LAB-EXPERIMENT-1.0');
for (const type of [
  'SIMULATION',
  'REPLAY',
  'REENTRY',
  'COUNTERFACTUAL',
  'MODEL_COMPARISON',
  'PASSPORT_COMPARISON',
  'TWIN_COMPARISON',
  'INTERVENTION_DESIGN',
  'OBSERVATIONAL',
] as const) assert.ok(METHOD_LAB_EXPERIMENT_TYPES.includes(type), `method_lab_experiment_type_missing:${type}`);
for (const field of ['METHOD', 'HYPOTHESIS', 'T0', 'POPULATION_SYSTEM', 'INPUTS', 'CONTROL', 'VARIANTS', 'EXPECTED_SIGNAL', 'FALSIFICATION', 'STOPPING_RULE', 'RETURN_WINDOW']) {
  assert.ok(experimentContract.includes(field), `method_lab_preregistration_field_missing:${field}`);
}
for (const artifact of ['PREREGISTERED', 'EXECUTED', 'RESULT', 'CONTRAST', 'LIMITATIONS', 'REPRODUCIBILITY_RECEIPT']) {
  assert.ok(experimentContract.includes(artifact), `method_lab_run_artifact_missing:${artifact}`);
}
assert.match(experimentContract, /SIMULATION_NEVER_INHERITS_OBSERVED/);
assert.match(experimentContract, /METHOD_LAB_EXPERIMENT_SIMULATION_CANNOT_BECOME_OBSERVED/);
assert.match(experimentContract, /METHOD_LAB_EXPERIMENT_RETURN_MUST_COME_FROM_REALITY/);

const qaPreregistration: MethodLabExperimentPreregistration = {
  contractVersion: METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,
  experimentId: 'qa-experiment-1',
  experimentType: 'SIMULATION',
  METHOD: { methodId: 'qa-method', version: '1.0', description: 'Deterministic contract QA.' },
  HYPOTHESIS: { statement: 'Variant A changes the declared signal.', nullStatement: 'Variant A does not change the declared signal.' },
  T0: { cutoff: '2026-09-05T12:00:00.000Z', timezone: 'UTC', frozenInputRefs: ['evidence:t0:1'] },
  POPULATION_SYSTEM: { kind: 'SYSTEM', ref: 'system:qa', description: 'QA system.' },
  INPUTS: [{ ref: 'evidence:t0:1', role: 'EVIDENCE', epistemicClass: 'OBSERVED' }],
  CONTROL: { kind: 'CONTROL', description: 'Baseline configuration.', inputRefs: ['evidence:t0:1'] },
  VARIANTS: [{ variantId: 'variant-a', description: 'One bounded parameter change.', changes: { parameter: 1 } }],
  EXPECTED_SIGNAL: { description: 'A bounded measurable delta.', measures: ['delta'] },
  FALSIFICATION: { condition: 'No declared delta is observed in the return window.', requiredEvidence: ['return:delta'] },
  STOPPING_RULE: { condition: 'One deterministic execution.', maxExecutions: 1 },
  RETURN_WINDOW: { opensAt: '2026-09-06T00:00:00.000Z', closesAt: '2026-09-07T00:00:00.000Z', required: true },
  preregisteredAt: '2026-09-05T11:59:00.000Z',
  preregisteredBy: 'qa',
  canonicalMutation: false,
};
assert.doesNotThrow(() => assertMethodLabExperimentPreregistration(qaPreregistration));

const qaRun: MethodLabExperimentRun = {
  contractVersion: METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,
  canonicalMutation: false,
  observationBoundary: 'SIMULATION_NEVER_INHERITS_OBSERVED',
  artifacts: {
    PREREGISTERED: { preregistrationRef: 'method-lab:prereg:qa-experiment-1', preregistrationHash: 'prereg-hash' },
    EXECUTED: {
      runId: 'qa-run-1', experimentId: 'qa-experiment-1', experimentType: 'SIMULATION',
      startedAt: '2026-09-05T12:01:00.000Z', finishedAt: '2026-09-05T12:02:00.000Z',
      provider: 'deterministic:qa', model: 'qa-model', passportRef: null, twinStateRef: null, seed: 1,
    },
    RESULT: { epistemicClass: 'SIMULATED', payload: { delta: 0.2 }, evidenceRefs: ['evidence:t0:1'], resultHash: 'result-hash' },
    CONTRAST: { status: 'PENDING_RETURN', payload: null, realityReturn: null },
    LIMITATIONS: ['Simulation output is not observation.'],
    REPRODUCIBILITY_RECEIPT: {
      contractVersion: METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,
      codeRef: 'commit:qa', preregistrationHash: 'prereg-hash', inputHash: 'input-hash', resultHash: 'result-hash',
      executorRefs: ['executor:qa'], createdAt: '2026-09-05T12:02:01.000Z',
    },
  },
};
assert.doesNotThrow(() => assertMethodLabExperimentRun(qaPreregistration, qaRun));
const illegalObservedRun: MethodLabExperimentRun = {
  ...qaRun,
  artifacts: { ...qaRun.artifacts, RESULT: { ...qaRun.artifacts.RESULT, epistemicClass: 'OBSERVED' } },
};
assert.throws(() => assertMethodLabExperimentRun(qaPreregistration, illegalObservedRun), /METHOD_LAB_EXPERIMENT_SIMULATION_CANNOT_BECOME_OBSERVED/);
const returnRun: MethodLabExperimentRun = {
  ...qaRun,
  artifacts: {
    ...qaRun.artifacts,
    CONTRAST: {
      status: 'AVAILABLE',
      payload: { delta: -0.1 },
      realityReturn: { source: 'REALITY', observedAt: '2026-09-06T12:00:00.000Z', evidenceRefs: ['return:delta'], outcome: { delta: 0.1 } },
    },
  },
};
assert.doesNotThrow(() => assertMethodLabExperimentRun(qaPreregistration, returnRun));
const missingRealityReturn: MethodLabExperimentRun = {
  ...qaRun,
  artifacts: { ...qaRun.artifacts, CONTRAST: { status: 'AVAILABLE', payload: {}, realityReturn: null } },
};
assert.throws(() => assertMethodLabExperimentRun(qaPreregistration, missingRealityReturn), /METHOD_LAB_EXPERIMENT_RETURN_REQUIRED_FOR_CONTRAST/);

assert.match(experimentPersistence, /\.from\('sfi_lab_analyses'\)/, 'General experiments must reuse the converged Method Lab store.');
assert.match(experimentPersistence, /\.insert\(/, 'Preregistrations and runs must append to the converged Method Lab store.');
assert.doesNotMatch(experimentPersistence, /\.update\(|\.upsert\(|\.delete\(/, 'Experiment persistence must not silently rewrite preregistration or run history.');
assert.match(experimentPersistence, /METHOD_LAB_PREREGISTRATION_IMMUTABILITY_CHECK_FAILED/);
assert.match(experimentPersistence, /No OSF or other external registration receipt is claimed/);
assert.match(experimentPersistence, /SIMULATION != OBSERVATION/);
assert.match(experimentPersistence, /RETURN comes from observable reality/);

const registry = read('src/lib/method-lab/registry.ts');
for (const protocol of ['chronos_olympics', 'cognitive_relational_lab', 'ct_reentry', 'sociotechnical_simulation', 'economic_simulation']) {
  assert.ok(registry.includes(`id: '${protocol}'`), `Missing Method Lab protocol: ${protocol}`);
}

const readModel = read('src/lib/method-lab/readModel.ts');
assert.match(readModel, /ct_reentry: \(\) => Boolean\(COGNITIVE_TWIN_REENTRY\.subjectId/, 'CT reentry implementation gate must bind to the reintroduced longitudinal runtime.');
assert.match(readModel, /AVAILABLE means the instrument can be exercised even when no qualifying Method Lab evaluation has yet been observed/, 'Implemented CT reentry must remain available without pretending it is validated.');
assert.match(readModel, /it does not mean individuation is demonstrated/, 'Method Lab must not promote reentry implementation into an individuation claim.');
assert.match(readModel, /CRL protocol-specific migration remains experimental/, 'CRL persistence governance conflict must remain visible.');
assert.match(readModel, /missingDependencies/, 'Protocol dependency health must be observable.');

const olympicsManifest = read('scripts/cognitive-olympics/lib/manifest.mjs');
assert.match(olympicsManifest, /METHOD_LAB_CONTRACT_VERSION = 'SFI-METHOD-LAB-RUN-1\.0'/, 'CHRONOS must bind to the shared Method Lab contract.');
assert.match(olympicsManifest, /METHOD_LAB_PROTOCOL_ID = 'chronos_olympics'/, 'CHRONOS protocol ID mismatch.');
assert.match(olympicsManifest, /epistemicClass: 'SIMULATED'/, 'CHRONOS output must remain SIMULATED.');
assert.match(olympicsManifest, /promotionAllowed: false/, 'CHRONOS must not self-promote.');

const crlContrast = read('src/app/api/root/cognitive-lab/sessions/[id]/contrast/route.ts');
assert.match(crlContrast, /mode: 'cognitive_relational_lab'/, 'CRL contrast must write a shared Method Lab summary.');
assert.match(crlContrast, /data_mode: 'SIMULATED'/, 'CRL contrast must remain SIMULATED.');
assert.match(crlContrast, /METHOD_LAB_CONTRACT_VERSION/, 'CRL summary must carry the shared Method Lab contract.');

const scenes = read('src/components/sfi/scenes.ts');
const liveUi = read('src/components/sfi/SfiConsole.tsx');
const authMenu = read('src/components/sfi/AuthenticatedSfiMenu.tsx');
const rootUi = read('src/components/sfi/SfiRootWorkspace.tsx');
const operatingUi = read('src/components/sfi/SfiOperatingWorkspace.tsx');
const governanceUi = read('src/components/sfi/SfiGovernanceWorkspace.tsx');
const rootWorkboard = read('src/app/api/root/workboard/route.ts');
assert.ok(scenes.includes("root:{key:'root'"), 'ROOT live scene must remain canonical.');
assert.ok(scenes.includes("governance:{key:'governance'"), 'GOVERNANCE live scene must remain canonical.');
assert.ok(scenes.includes("twin:{key:'twin'"), 'TWIN live scene must remain canonical and independently observable.');
assert.match(scenes, /LEGACY_INTERNAL_SCENES=.*'models','genai'/, 'MODELS and GENAI must remain explicitly absorbed legacy surfaces, not disappear silently.');
assert.match(rootWorkboard, /getLlmProviderStatus/, 'Converged ROOT workboard must preserve model/provider observability.');
assert.match(rootWorkboard, /providerHealthBoundary/, 'Converged ROOT workboard must preserve the configured-vs-healthy model boundary.');
assert.ok(operatingUi.includes("surface==='twin'") && operatingUi.includes('CognitiveSpineAnatomy'), 'Twin proposals/state must remain observable through the canonical Twin operating scene.');
assert.ok(authMenu.includes("href:'/root?reading=CURRENT_STATE'") && authMenu.includes("href:'/governance'"), 'Canonical authenticated navigation must route sovereign readings to ROOT and runtime operation to Governance.');
assert.ok(rootUi.includes('ACCEPT') && rootUi.includes('DENY') && rootUi.includes('REQUEST EVIDENCE'), 'ROOT must retain sovereign decision and non-terminal evidence-defer controls.');
assert.doesNotMatch(governanceUi, /ACEPTAR|DENEGAR|PEDIR EVIDENCIA|SOLICITAR EVIDENCIA/, 'Governance runtime must not duplicate sovereign decision controls.');

const methodLabPage = read('src/app/method-lab/page.tsx');
const methodLabHub = read('src/components/sfi/MethodLabNativeHub.tsx');
const methodLabWorkbench = read('src/components/sfi/MethodLabExperimentWorkbench.tsx');
const methodLabInstrumentRoom = read('src/components/sfi/MethodLabInstrumentRoom.tsx');
const methodLabInstrumentCss = read('src/components/sfi/MethodLabInstrumentRoom.module.css');
assert.match(methodLabPage, /canObserveRoot\(role, account\.user\.email, hasVerifiedEmail\(account\.user\)\)/, 'Method Lab must apply the ROOT observer gate to the already verified request identity.');
assert.doesNotMatch(methodLabPage, /requireRootObserverPage\(/, 'Method Lab must not resolve the auth provider a second time after authenticating the request.');
assert.match(methodLabPage, /readMethodLabState/, 'Method Lab native hub must read canonical protocol state.');
assert.match(methodLabPage, /readMethodLabEvidenceOptions/, 'Method Lab native hub must expose persisted evidence through a server-owned reader.');
assert.match(methodLabPage, /MethodLabNativeHub/, 'Method Lab declared execution surface must render its native hub.');
assert.doesNotMatch(methodLabPage, /createServiceSupabaseClient|\.from\(/, 'Method Lab page must not bypass interface persistence boundaries.');
assert.ok(methodLabHub.includes('/api/root/method-lab/simulate'), 'Method Lab simplified hub must preserve the bounded simulation execution route.');
assert.ok(methodLabHub.includes('WHAT DO YOU WANT TO TEST?') && methodLabHub.includes('RUN EXPERIMENT'), 'Method Lab must expose one clear automatic execution path.');
assert.ok(methodLabHub.includes('AUTO_EVIDENCE_SELECTION') && methodLabHub.includes('chooseProtocol'), 'Method Lab must automate protocol/evidence preparation when the user does not override it.');
assert.ok(methodLabHub.includes('SIMULATED ≠ OBSERVED'), 'Method Lab native hub must state its epistemic boundary.');
assert.ok(methodLabHub.includes('MODEL ACCESS · MCP') && methodLabHub.includes('/api/mcp/authenticated') === false, 'MCP endpoint ownership must come from the server read model rather than a duplicated client literal.');
assert.match(readModel, /endpoint: '\/api\/mcp\/authenticated'/, 'Method Lab model access must use authenticated MCP.');
assert.match(readModel, /localProviderCredentialsRequired: false/, 'Method Lab must not wait on local model-provider credentials.');
assert.doesNotMatch(readModel, /getLlmProviderStatus/, 'Method Lab read state must not be gated by local provider configuration.');
assert.doesNotMatch(read('src/lib/method-lab/contracts.ts'), /\| 'GATED'/, 'GATED must not remain a Method Lab protocol availability state.');

assert.ok(methodLabWorkbench.includes('<MethodLabInstrumentRoom'), 'instrument_room_must_be_mounted_on_existing_method_lab_surface');
for (const token of [
  'P5 · LABORATORY INSTRUMENT ROOM',
  'REPRODUCIBILITY DOSSIER',
  'DEFINITION HASH',
  'PREREGISTRATION HASH',
  'INPUT HASH',
  'RESULT HASH',
  'SEED',
  'REPLAY SPEC COMPLETE',
  'REPLAY SPEC ≠ REPLAY EXECUTION ≠ OBSERVED RETURN',
  'HASH MATCH ≠ CAUSAL VALIDATION',
  'NO PERSISTED EXPERIMENT RUN IN THIS OWNER SCOPE',
]) assert.ok(methodLabInstrumentRoom.includes(token), `method_lab_instrument_room_contract_missing:${token}`);
assert.ok(methodLabInstrumentRoom.includes("data-run-state={selected?'PERSISTED_RUN_SELECTED':'NO_PERSISTED_RUN'}"), 'instrument_room_run_state_must_be_explicit');
assert.ok(methodLabInstrumentRoom.includes("definitionHash") && methodLabInstrumentRoom.includes("frozenInputRefs"), 'instrument_room_must_project_persisted_preregistration_inputs');
assert.ok(methodLabInstrumentRoom.includes("receipt.codeRef") && methodLabInstrumentRoom.includes("receipt.inputHash") && methodLabInstrumentRoom.includes("receipt.resultHash"), 'instrument_room_must_project_reproducibility_receipt');
assert.ok(methodLabInstrumentRoom.includes("successful replay has NOT been asserted"), 'instrument_room_must_not_claim_replay_success_from_spec');
assert.ok(methodLabInstrumentRoom.includes("successful reproduction remain unobserved"), 'instrument_room_must_not_claim_reproduction_from_replay_spec');
assert.doesNotMatch(methodLabInstrumentRoom, /fetch\(|createServiceSupabaseClient|\.from\(|\.insert\(|\.update\(|\.upsert\(/, 'instrument_room_must_remain_a_projection_not_a_data_owner');
assert.ok(methodLabInstrumentCss.includes('prefers-reduced-motion'), 'instrument_room_reduced_motion_boundary_missing');

const externalLab = read('src/app/api/external/v1/lab/route.ts');
assert.match(externalLab, /persistEventId\(commandId: string\)/, 'External Method Lab persist must derive a deterministic event id from commandId.');
assert.match(externalLab, /\.contains\('payload', \{ commandId \}\)/, 'External Method Lab persist must reread prior commandId records before appending.');
assert.match(externalLab, /idempotent: true/, 'External Method Lab persist must expose idempotent reuse explicitly.');
assert.match(externalLab, /eventId: commandId \? persistEventId\(commandId\) : undefined/, 'Database UNIQUE(event_id) must back commandId idempotency under races.');

const bridgeWorkflow = read('.github/workflows/sfi-github-lab-bridge.yml');
assert.match(bridgeWorkflow, /push:\s*\n\s*branches:\s*\n\s*- main\s*\n\s*paths:/, 'GitHub Method Lab write-triggered push must be restricted to main.');
assert.match(bridgeWorkflow, /pull_request:[\s\S]*\{"operation":"state"\}/, 'Pull-request bridge verification must remain read-only.');
assert.match(bridgeWorkflow, /https:\/\/www\.systemfriction\.org/, 'Authenticated bridge calls must normalize the known SFI canonical host before sending Authorization.');

for (const token of [
  'MethodLabMethodResult',
  'projectMethodLabMethodResult',
  'METHOD_RESULT_IS_NOT_OBSERVATION_OR_CANON',
  "nextState: 'WAIT_RETURN' | 'CONTRAST_AVAILABLE' | 'COMPLETE_WITHOUT_RETURN'",
  "checked.artifacts.CONTRAST.status === 'PENDING_RETURN' ? 'WAIT_RETURN'",
  'falsificationCondition: preregistration.FALSIFICATION.condition',
  'stoppingCondition: preregistration.STOPPING_RULE.condition',
]) assert.ok(experimentContract.includes(token), `method_lab_method_result_boundary_missing:${token}`);

const runner = read('src/lib/method-lab/simulationRun.ts');
assert.match(runner, /executeRegisteredAgent/, 'Method Lab simulations must use isolated registered executors rather than productive runtime event emission.');
assert.match(runner, /METHOD_LAB_SIMULATION_CONTAMINATED_EVIDENCE/, 'Method Lab must abort if a simulator mutates observed evidence.');
assert.match(runner, /sfi_lab_analyses/, 'Method Lab simulation summaries must persist in the shared lab ledger.');

const legacySimulation = read('src/app/api/root/simulation/route.ts');
assert.match(legacySimulation, /runMethodLabSimulation/, 'Legacy ROOT simulation route must delegate to Method Lab.');
assert.match(legacySimulation, /protocolId: 'sociotechnical_simulation'/, 'Legacy simulation adapter must resolve to the sociotechnical protocol.');

for (const path of [
  'src/lib/sfi/cognitive-runtime/agents/economicFieldSimulator.ts',
  'src/lib/sfi/cognitive-runtime/agents/frictionFieldSimulator.ts',
  'src/lib/sfi/cognitive-runtime/agents/crossImpact.ts',
  'src/lib/sfi/cognitive-runtime/agents/culturalFieldSimulator.ts',
  'src/lib/sfi/cognitive-runtime/agents/policyFieldSimulator.ts',
  'src/lib/sfi/cognitive-runtime/agents/psychologicalFieldSimulator.ts',
  'src/lib/sfi/cognitive-runtime/agents/multiStakeholderBootstrap.ts',
  'src/lib/sfi/cognitive-runtime/agents/entropyRedistribution.ts',
]) {
  const source = read(path);
  assert.doesNotMatch(source, /context\.evidence\.push\(/, `${path} must not append simulated output to observed evidence.`);
  assert.match(source, /epistemicClass: 'SIMULATED'/, `${path} must label its simulated output.`);
}

const vercel = JSON.parse(read('vercel.json')) as { crons?: Array<{ path?: string }> };
const methodLabCrons = (vercel.crons ?? []).filter((item) => item.path?.includes('method-lab'));
assert.equal(methodLabCrons.length, 0, 'Method Lab convergence must not own or add Vercel cron jobs.');
assert.equal(vercel.crons?.filter((item) => item.path === '/api/cron/continuity-report').length, 1, 'Existing continuity cron must remain singular.');

const spineSources = read('src/lib/institution/cognitiveSpineAdditionalSources.ts');
for (const token of [
  'projectPromotedLearningForReentry',
  "promotionState) !== 'PROMOTED'",
  "classification) !== 'CALIBRATED_RETURN'",
  "assessmentClass) !== 'VERIFIED_CONTRAST'",
  'reentersFutureSnapshots: records.length > 0',
  'mutatesHistoricalObservation: false',
]) assert.ok(spineSources.includes(token), `method_lab_learning_reentry_missing:${token}`);

const endToEndChain = [
  'experiment_preregistration',
  'experiment_run:',
  'experiment_return_contrast',
  'recordUniversalLearningCandidate',
  'SFI_UNIVERSAL_LEARNING_PROMOTED',
  'projectPromotedLearningForReentry',
];
const endToEndSources = [experimentPersistence, methodLabReadModel, quarantine, spineSources].join('\n');
for (const token of endToEndChain) assert.ok(endToEndSources.includes(token), `method_lab_end_to_end_chain_missing:${token}`);

console.log(JSON.stringify({
  ok: true,
  gates: ['SFI-METHOD-LAB-EXPERIMENT-CONTRACT-1.0'],
  invariants: [
    'one shared Method Lab contract',
    'general experiment contract supports nine first-class types without replacing existing protocol implementations',
    'preregistration is immutable and insert-only in the existing sfi_lab_analyses owner',
    'non-observational runs cannot inherit OBSERVED and RETURN must originate from REALITY with evidence refs',
    'every first-class run carries PREREGISTERED/EXECUTED/RESULT/CONTRAST/LIMITATIONS/REPRODUCIBILITY_RECEIPT artifacts',
    'method results remain non-canonical and carry frozen falsification, stopping and RETURN transition state',
    'observed RETURN contrast is append-only and never rewrites the executed Method Lab run',
    'Method Lab RETURN may enter learning quarantine as OPERATIONAL_EVIDENCE but cannot self-promote as CALIBRATED_RETURN',
    'CHRONOS and CRL are protocols, not parallel labs',
    'CT reentry implementation is distinct from Method Lab validation and individuation claims',
    'sociotechnical/economic runs use isolated executors',
    'simulators cannot append SIMULATED output to observed evidence',
    'ROOT owns sovereign decisions, Governance remains runtime-only, and Twin remains independently observable',
    'Method Lab protocol controls use governed APIs and server-owned evidence readers rather than direct interface persistence',
    'GitHub Method Lab branch PRs are read-only; write-triggered pushes execute only on main',
    'external Method Lab persist is idempotent by commandId and database-unique deterministic event id',
    'Method Lab owns no Vercel cron',
    'P5 Instrument Room projects persisted preregistration/run receipts without claiming replay execution or observed RETURN',
  ],
}, null, 2));