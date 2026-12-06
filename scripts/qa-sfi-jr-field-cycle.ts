import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const read=(path:string)=>readFileSync(path,'utf8');

const temporal=read('src/lib/mihm/fieldTemporalPersistence.ts');
const phenomena=read('src/lib/mihm/distributedPhenomena.ts');
const scientificRuntime=read('src/lib/mihm/scientificMethodRuntime.ts');
const dispatch=read('src/lib/mihm/scientificMethodDispatch.ts');
const activeObservation=read('src/lib/mihm/activeObservationQueue.ts');
const perturbation=read('src/lib/mihm/perturbationReviewQueue.ts');
const returnReconciliation=read('src/lib/mihm/jrReturnReconciliation.ts');
const experimentContract=read('src/lib/method-lab/experimentContract.ts');
const experimentIds=read('src/lib/method-lab/experimentIds.ts');
const experimentPersistence=read('src/lib/method-lab/experimentPersistence.ts');
const methodReadModel=read('src/lib/method-lab/readModel.ts');
const jr=read('src/lib/mihm/jrFieldCycle.ts');
const world=read('src/app/api/external/v1/world/route.ts');
const cron=read('src/app/api/cron/world-observatory/route.ts');
const root=read('src/app/[scene]/page.tsx');
const rootView=read('src/components/sfi/RootNeuralGraphView.tsx');

for(const token of [
  'SFI-FIELD-TEMPORAL-EPOCH-1.0',
  'historicalRewriteAllowed: false',
  'database timestamps into observed-world time',
  'currentWeight',
  'previousWeight',
  'capacity: capacityObservation(node)',
]) assert.ok(temporal.includes(token),`temporal_epoch_contract_missing:${token}`);

for(const token of [
  'SFI-DISTRIBUTED-PHENOMENON-1.0',
  "phenomenonEstablished: false",
  'doesNotImplyCausality',
  'doesNotImplyAttractor',
  'doesNotImplyRegimeChange',
]) assert.ok(phenomena.includes(token),`distributed_phenomenon_boundary_missing:${token}`);

for(const token of [
  'SFI-SCIENTIFIC-METHOD-RUNTIME-1.0',
  "family:'CHANGE_POINT'",
  "family:'SURVIVAL_SOJOURN'",
  "family:'MARKOV_SEMI_MARKOV'",
  "family:'STATE_SPACE'",
  "family:'POINT_PROCESS'",
  "family:'DYNAMICAL_SYSTEMS'",
  "family:'NETWORK_SCIENCE'",
  "family:'ACTIVE_LEARNING'",
  "status:'ABSTAINED'",
  "epistemicClass:'derived'",
  'does not establish a regime change',
]) assert.ok(scientificRuntime.includes(token),`scientific_runtime_contract_missing:${token}`);

for(const token of [
  'PERSISTED_EVIDENCE_IDS_REQUIRED_BEFORE_EXECUTION',
  'persistMethodLabExperimentPreregistration',
  'persistMethodLabExperimentRun',
  "basis: 'PHENOMENON_CONDITION'",
  "status:'PENDING_RETURN'",
  'runMethodLabSimulation',
  "epistemicClass:'SIMULATED'",
  'materialPerturbationExecuted:false',
  'canonicalMutation:false',
]) assert.ok(dispatch.includes(token),`scientific_dispatch_boundary_missing:${token}`);

for(const token of [
  'SFI-ACTIVE-OBSERVATION-REQUEST-1.0',
  "epistemicClass:'proposed'",
  'noCalendarTimeoutInvented:true',
  'acquisitionPerformed:false',
  'materialPerturbation:false',
]) assert.ok(activeObservation.includes(token),`active_observation_boundary_missing:${token}`);

for(const token of [
  'SFI-PERTURBATION-REVIEW-CANDIDATE-1.0',
  'authorityRequired:true',
  "decisionOwner:'ROOT'",
  'executionPerformed:false',
  'safeOperatingLimitClaim:false',
]) assert.ok(perturbation.includes(token),`perturbation_review_boundary_missing:${token}`);

for(const token of [
  'SFI-JR-RETURN-RECONCILIATION-1.0',
  'MECHANICALLY_MATCHED_POST_T0_FIELD_EPOCH',
  'verifiedEvidenceRefs',
  "comparisonStatus:'RETURN_AVAILABLE_NOT_RESULT_VALIDATION'",
  "resultValidation:'NOT_ESTABLISHED_BY_MEASURE_PRESENCE_ALONE'",
]) assert.ok(returnReconciliation.includes(token),`return_reconciliation_boundary_missing:${token}`);

for(const token of [
  "'PHENOMENON_CONDITION'",
  "basis?: 'CHRONOLOGY' | 'PHENOMENON_CONDITION'",
  "condition?: string | null",
  'METHOD_LAB_EXPERIMENT_RETURN_WINDOW_CLOSE_REQUIRED',
]) assert.ok(experimentContract.includes(token),`method_lab_phenomenon_return_contract_missing:${token}`);

assert.ok(experimentIds.includes("deterministicAnalysisId(kind: 'preregistration'|'run'|'return'"),'method_lab_deterministic_ids_must_live_in_pure_id_module');
for(const token of [
  "export { methodLabPreregistrationId, methodLabRunId, methodLabReturnId } from './experimentIds'",
  'readInstitutionalMethodLabExperimentPreregistration',
  'persistInstitutionalMethodLabRealityReturn',
  'recordInstitutionalMethodLabContrastLearningCandidate',
]) assert.ok(experimentPersistence.includes(token),`method_lab_institutional_persistence_missing:${token}`);

assert.ok(methodReadModel.includes('methodLabPreregistrationId(experimentId)'), 'learning_state_must_resolve_canonical_method_lab_uuid');

for(const token of [
  "graph.sourceState === 'observed' && graph.readPlane === 'SUPABASE'",
  'persistFieldTemporalEpoch',
  'persistDistributedPhenomenonCandidate',
  'executeScientificMethodsForNode',
  'persistActiveObservationRequest',
  'persistPerturbationReviewCandidate',
  'dispatchScientificMethodToLab',
  'reconcileJrMethodLabReturns',
  "decision === 'REVIEW_PERTURBATION_CANDIDATE'",
  'materialPerturbationExecuted:false',
  'canonicalMutation:false',
  'returnFabricated:false',
]) assert.ok(jr.includes(token),`jr_field_cycle_boundary_missing:${token}`);

assert.ok(jr.includes("async function readJrCooldownState()"), 'jr_cooldown_must_be_enforced_inside_shared_cycle');
assert.ok(jr.includes(".eq('event_name', 'SFI_JR_FIELD_CYCLE_COMPLETED')"), 'jr_cooldown_must_read_persisted_cycle_receipt');
assert.ok(jr.includes("status: 'COOLDOWN_SKIPPED' as const"), 'jr_internal_callers_must_skip_inside_cooldown');
assert.ok(jr.includes("status: 'COOLDOWN_CHECK_FAILED' as const"), 'jr_cooldown_read_failure_must_fail_closed');
assert.ok(jr.indexOf("if (!cooldown.ok)") < jr.indexOf("const canonical = await readCanonicalGraphState"), 'jr_cooldown_read_failure_must_block_graph_execution');
assert.ok(jr.indexOf("if (cooldown.active)") < jr.indexOf("const canonical = await readCanonicalGraphState"), 'jr_cooldown_must_precede_all_graph_reads_and_writes');
assert.ok(jr.includes("const cycleReceiptFailed = cycleReceipt.ok !== true;"), 'jr_cycle_receipt_failure_must_block_complete');
assert.ok(jr.includes("&& !cycleReceiptFailed"), 'jr_return_requires_persisted_cycle_receipt');
assert.ok(jr.includes("status: complete ? 'COMPLETE' as const : 'DEGRADED' as const"), 'jr_cannot_report_complete_after_failed_append');

assert.ok(world.includes("eventName: stagesComplete ? 'external.world.daily_cycle.completed' : 'external.world.daily_cycle.partial'"), 'world_must_not_mint_complete_cycle_receipt_when_downstream_failed');
assert.ok(world.includes("latestPartialCycleReceipt: partialReceipt.data ?? null"), 'world_state_must_report_failed_cycle_receipts_without_relabeling');
for(const invariant of [
  "latestHypothesisResumeReceipt: hypothesisResumeReceipt.data ?? null",
  "const lastAttemptAt=Math.max(",
  "const priorRetryFailed=",
  "(priorRetryFailed ? 4 : 1)",
  "completedAt,partialAt,resumedAt",
  "lastAttemptReceiptAt:new Date(lastAttemptAt).toISOString()",
  "const latestWasPartial=",
  "const alreadyResumed=",
  "if(latestWasPartial){",
  "getLlmProviderStatus()",
  "status:'PROVIDERS_UNAVAILABLE'",
  "const hypothesis=await runWorldHypothesisCycle()",
  "eventName:resumed?'external.world.hypothesis_resume.completed':'external.world.hypothesis_resume.partial'",
  "status:resumed && receipt.ok?'HYPOTHESIS_STAGE_RESUMED':'HYPOTHESIS_STAGE_STILL_PARTIAL'",
  "A hypothesis-stage retry is not a complete World daily cycle.",
]) assert.ok(world.includes(invariant),`partial_world_resume_contract_missing:${invariant}`);
assert.ok(world.indexOf("if(lastAttemptAt > 0") < world.indexOf("const worldSignalObserver = await executeWorldSignalObserverAgent()"),
 'world_cooldown_must_run_before_any_new_source_collection');
assert.ok(world.indexOf("if(latestWasPartial){") < world.indexOf("const worldSignalObserver = await executeWorldSignalObserverAgent()"),
 'hypothesis_resume_must_reuse_source_without_recollecting');

assert.ok(world.includes("jrReceipt: jrFieldCycle.ok === true"), 'world_completion_must_require_jr_verified_receipt');
assert.ok(world.includes("const ok = stagesComplete && receipt.ok === true"), 'world_success_requires_both_verified_stages_and_receipt');

assert.ok(world.includes('runJrFieldCycle'), 'world_mcp_must_continue_into_jr');
assert.ok(cron.includes('runJrFieldCycle'), 'world_cron_must_continue_into_jr');
for(const requirement of [
  "partialAt>completedAt && sourcesLive && !resumeAlreadyCompleted",
  "eventName:resumed?'external.world.hypothesis_resume.completed':'external.world.hypothesis_resume.partial'",
  "status:resumed&&receipt.ok?'HYPOTHESIS_STAGE_RESUMED':'HYPOTHESIS_STAGE_STILL_PARTIAL'",
  "const priorRetryFailed=",
  "(priorRetryFailed?4:1)",
  "status:'COOLDOWN_SKIPPED'",
  "status:'PROVIDERS_UNAVAILABLE'",
  "const hypothesis=await runWorldHypothesisCycle()",
  "sourcePartialEventId:partial.data?.event_id",
  "No new collection, JR, instrument sweep",
]) assert.ok(cron.includes(requirement),`world_cron_recovery_contract_missing:${requirement}`);
assert.ok(cron.indexOf("if(resumeOnly){")<cron.indexOf('const worldSignalObserver = await executeWorldSignalObserverAgent()'),
  'world_cron_must_resume_from_persisted_sources_before_any_recollection');
assert.ok(world.includes("'external.world.hypothesis_resume.partial'") &&
  cron.includes("'external.world.hypothesis_resume.partial'"),
  'user_bound_world_and_scheduled_cron_must_share_persisted_retry_receipts');

assert.ok(root.includes('projectDistributedPhenomenaForRoot'), 'root_must_project_distributed_phenomena');
assert.ok(root.includes('readFieldEpochHistories'), 'root_must_hydrate_persisted_field_epochs');
assert.ok(root.includes('fieldHistory: fieldHistorySummaries.get(node.nodeId)'), 'root_must_bind_epoch_history_to_field_node');
assert.ok(rootView.includes('PERSISTED EPOCHS'), 'root_hub_must_expose_persisted_epoch_count');
assert.ok(rootView.includes('FIELD HISTORY'), 'root_hub_must_expose_recent_field_history');
assert.ok(rootView.includes("closesAt: string | null"), 'root_method_result_must_support_phenomenon_conditioned_return');

assert.equal(/runGovernedExecutionRouter|transitionOperationalCase|governanceDecision/.test(jr),false,'jr_must_not_execute_governed_or_material_actions');
assert.equal(/\.from\('graph_nodes'\).*insert|\.from\('graph_edges'\).*insert/.test(jr),false,'jr_must_not_mutate_canonical_graph_store_directly');
assert.equal(/materialPerturbationExecuted:true|executionPerformed:true/.test(jr+perturbation+activeObservation),false,'jr_must_not_claim_material_execution');


 
// Exact native response replay: GitHub Actions run 40498295996, job 122169254233,
// 2026-10-27T11:44:30Z. Fixture is the recorded HTTP 207 response, not a mock.
// The classifier is extracted from the actual workflow, so CI detects drift.
const worldCronWorkflow = read('.github/workflows/worldspect-cron.yml');
const observatoryStep = worldCronWorkflow
  .split('      - name: Execute World Observatory Observation Hypothesis Calibration Cycle\n')[1]
  ?.split('      - name: Execute SFI Institutional Cognitive Cycle')[0];
assert.ok(observatoryStep, 'world_observatory_step_missing');
const classifierMatch = observatoryStep.match(/node - <<'NODE'\r?\n([\s\S]*?)\r?\n          NODE/);
assert.ok(classifierMatch, 'world_observatory_embedded_classifier_missing');
const recordedRetry = JSON.parse(read('scripts/fixtures/sfi-world-observatory-hypothesis-retry-20261027.json'));
assert.equal(recordedRetry.receipt?.event_name, 'external.world.hypothesis_resume.partial');
assert.equal(recordedRetry.retryOnly, true);
assert.equal(recordedRetry.hypothesis?.created, 0);
const runClassifier = (body: Record<string, unknown>) => spawnSync(
  process.execPath, ['-e', classifierMatch[1]], {
    encoding: 'utf8',
    env: { ...process.env, BODY: JSON.stringify(body) },
    timeout: 10000,
  },
);
const replay = runClassifier(recordedRetry);
assert.equal(replay.status, 0, `recorded_world_retry_must_be_recognized: ${replay.stderr}`);
assert.equal(replay.stdout, 'HYPOTHESIS_RECOVERY_PARTIAL',
  'recorded_retry_must_not_be_misclassified_as_full_execution');
const negativeControl = structuredClone(recordedRetry);
delete negativeControl.receipt;
const rejected = runClassifier(negativeControl);
assert.equal(rejected.status, 2,
  'negative_control_without_persisted_receipt_must_fail_closed');

console.log(JSON.stringify({
  ok:true,
  contract:'SFI-JR-FIELD-CYCLE-QA-1.2',
  appendOnlyTemporalEpochs:true,
  distributedPhenomenonCandidate:true,
  boundedScientificRuntime:true,
  formalMethodLabPreregistration:true,
  phenomenonConditionedReturn:true,
  activeObservationRequest:true,
  perturbationRequiresRootReview:true,
  mechanicalReturnMatchOnly:true,
  learningReentersRoot:true,
  materialPerturbationExecution:false,
  canonicalMutation:false,
  fabricatedReturn:false,
  rootSingleFieldProjection:true,
  worldContinuation:true,
  jrCooldownEnforcedAtSharedCycleBoundary:true,
  jrCooldownReadFailureFailsClosed:true,
},null,2));
