import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { SFI_AGENT_EXECUTION_MAP } from '@/agents/runtime/agentExecutionMap';
import { COGNITIVE_TWIN_REENTRY } from '@/core/cognitive-twin/reentry/runtime';
import { METHOD_LAB_CONTRACT_VERSION, type MethodLabProtocolId, type MethodLabProtocolStatus } from './contracts';
import { METHOD_LAB_PROTOCOLS } from './registry';
import { evaluateMihmFoundationMissingness, evaluateMihmHistoricalSignalCalibration } from './mihmFoundationDiagnostic';
import { assertMethodLabExperimentPreregistration, projectMethodLabMethodResult, type MethodLabExperimentPreregistration, type MethodLabExperimentRun } from './experimentContract';
import { readUniversalLearningQuarantine } from '@/memory/amv/universalLearningQuarantine';
import { methodLabPreregistrationId } from './experimentPersistence';

type Row = Record<string, unknown>;
type DependencyState = { table: string; available: boolean; error: string | null };

const IMPLEMENTATION_GATES: Record<MethodLabProtocolId, () => boolean> = {
  mihm_foundation_diagnostic: () => typeof evaluateMihmFoundationMissingness === 'function',
  chronos_olympics: () => true,
  cognitive_relational_lab: () => true,
  ct_reentry: () => Boolean(COGNITIVE_TWIN_REENTRY.subjectId && COGNITIVE_TWIN_REENTRY.lineageId),
  sociotechnical_simulation: () => typeof SFI_AGENT_EXECUTION_MAP.social_field_simulator === 'function' && typeof SFI_AGENT_EXECUTION_MAP.friction_field_simulator === 'function',
  economic_simulation: () => typeof SFI_AGENT_EXECUTION_MAP.economic_field_simulator === 'function',
};

const PROTOCOL_DEPENDENCIES: Record<MethodLabProtocolId, string[]> = {
  mihm_foundation_diagnostic: ['root_evidence_entries', 'sfi_evidence_ledger', 'sfi_lab_analyses'],
  chronos_olympics: [],
  cognitive_relational_lab: ['sfi_cognitive_lab_sessions', 'sfi_cognitive_lab_events', 'sfi_cognitive_lab_analyses'],
  ct_reentry: ['sfi_amv_memory', 'sfi_cognitive_twin_decisions', 'sfi_cognitive_twin_model_registry', 'sfi_cognitive_twin_evaluations', 'sfi_cognitive_twin_runs'],
  sociotechnical_simulation: ['root_evidence_entries', 'epistemic_events', 'field_cases', 'graph_nodes'],
  economic_simulation: ['root_evidence_entries', 'epistemic_events', 'field_cases', 'world_source_observations'],
};

function text(value: unknown, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}
function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}
function numeric(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : [];
}

async function probeDependencies() {
  const db = createServiceSupabaseClient();
  const tables = [...new Set(Object.values(PROTOCOL_DEPENDENCIES).flat())];
  const results = await Promise.all(tables.map(async (table): Promise<DependencyState> => {
    const probe = await db.from(table).select('*', { count: 'exact', head: true });
    return { table, available: !probe.error, error: probe.error?.message ?? null };
  }));
  return new Map(results.map((item) => [item.table, item]));
}

function summarizeDecisionTransfer(item: Row) {
  const observed = row(item.observed_result);
  const evaluation = row(observed.evaluation ?? item.observed_result);
  const holdout = row(evaluation.holdout);
  const counterfactual = row(evaluation.counterfactual);
  const promotion = row(evaluation.promotion);
  const testKey = text(item.test_key);
  return {
    id: text(item.id),
    provider: text(item.provider, 'UNKNOWN'),
    model: text(item.model, 'UNKNOWN'),
    operationKey: text(observed.operationKey) || (testKey.startsWith('decision_transfer:') ? testKey.slice('decision_transfer:'.length) : testKey),
    testVersion: text(item.test_version),
    outcome: text(item.outcome, 'NOT_RUN'),
    executedAt: text(item.executed_at) || null,
    executor: text(item.executor) || null,
    evidenceRefs: strings(item.evidence_refs),
    decisionAccuracy: numeric(holdout.validatedDecisionAccuracy ?? holdout.decisionAccuracy),
    structuralFidelity: numeric(holdout.validatedMeanStructuralFidelity ?? holdout.meanStructuralFidelity),
    operationSimilarity: numeric(holdout.meanOperationJaccard),
    variableSimilarity: numeric(holdout.meanVariableJaccard),
    counterfactualAccuracy: numeric(counterfactual.validatedTargetDispositionAccuracy ?? counterfactual.targetDispositionAccuracy),
    validatedTraceCount: numeric(holdout.validatedTraceCount),
    validatedBoundarySwitchCount: numeric(counterfactual.validatedExpectedSwitchCount),
    maturity: text(promotion.maturity) || null,
    qualifyingSupportCount: numeric(promotion.qualifyingSupportCount),
    counterexampleCount: numeric(promotion.qualifyingCounterexampleCount),
    qualifyingDomains: strings(promotion.qualifyingDomains),
    mayAutoPromoteToRule: promotion.mayAutoPromoteToRule === true,
  };
}

export async function readMethodLabFieldMethodResults(systemRefs: string[]) {
  const refs = new Set(systemRefs.map((value) => value.trim()).filter(Boolean));
  const results = new Map<string, ReturnType<typeof projectMethodLabMethodResult>>();
  if (!refs.size) return results;
  const db = createServiceSupabaseClient();
  const rows = await db.from('sfi_lab_analyses')
    .select('id,mode,source,raw_analysis,created_at')
    .or('mode.eq.experiment_preregistration,mode.like.experiment_run:%,mode.eq.experiment_return_contrast')
    .order('created_at', { ascending: false })
    .limit(500);
  if (rows.error) return results;
  const all = (rows.data ?? []) as Row[];
  const preregByRef = new Map<string, MethodLabExperimentPreregistration>();
  const systemByPrereg = new Map<string, string>();
  for (const item of all) {
    if (text(item.mode) !== 'experiment_preregistration') continue;
    const raw = row(item.raw_analysis);
    try {
      const preregistration = assertMethodLabExperimentPreregistration(raw.preregistration as MethodLabExperimentPreregistration);
      const systemRef = preregistration.POPULATION_SYSTEM.ref.trim();
      if (!refs.has(systemRef)) continue;
      const preregRef = text(item.id);
      preregByRef.set(preregRef, preregistration);
      systemByPrereg.set(preregRef, systemRef);
    } catch { /* malformed/legacy rows cannot become ROOT method results */ }
  }
  for (const item of all) {
    if (text(item.mode) !== 'experiment_return_contrast') continue;
    const raw = row(item.raw_analysis);
    const preregRef = text(raw.preregistrationRef);
    const preregistration = preregByRef.get(preregRef);
    const systemRef = systemByPrereg.get(preregRef);
    if (!preregistration || !systemRef || results.has(systemRef)) continue;
    try {
      results.set(systemRef, projectMethodLabMethodResult(preregistration, row(raw.run) as MethodLabExperimentRun));
    } catch { /* only contract-valid immutable RETURN contrasts are projected */ }
  }
  for (const item of all) {
    if (!text(item.mode).startsWith('experiment_run:')) continue;
    const preregRef = text(item.source);
    const preregistration = preregByRef.get(preregRef);
    const systemRef = systemByPrereg.get(preregRef);
    if (!preregistration || !systemRef || results.has(systemRef)) continue;
    const raw = row(item.raw_analysis);
    try {
      results.set(systemRef, projectMethodLabMethodResult(preregistration, row(raw.run) as MethodLabExperimentRun));
    } catch { /* only contract-valid persisted runs are projected into ROOT */ }
  }
  return results;
}

export async function readMethodLabFieldLearningStates(systemRefs: string[]) {
  const refs = new Set(systemRefs.map((value) => value.trim()).filter(Boolean));
  const states = new Map<string, { candidateEventId: string; cycleId: string | null; classification: string | null; state: 'QUARANTINED' | 'ELIGIBLE_FOR_ROOT_PROMOTION' | 'PROMOTED' | 'REJECTED'; assessmentClass: string | null; boundary: 'LEARNING_STATE_IS_GOVERNANCE_NOT_OBSERVATION' }>();
  if (!refs.size) return states;
  const quarantine = await readUniversalLearningQuarantine(240);
  if (!quarantine.ok) return states;
  const all = [...quarantine.candidates, ...quarantine.promotions, ...quarantine.rejections];
  for (const event of all) {
    const p = row(event.payload);
    const learning = row(p.learning);
    const candidateLearning = row(learning.learningCandidate);
    if (text(candidateLearning.source) !== 'METHOD_LAB_CONTRAST') continue;
    const experimentId = text(candidateLearning.experimentId);
    const runId = text(candidateLearning.runId);
    if (!experimentId || !runId) continue;
    const cycleId = text(p.cycleId);
    const systemRef = cycleId?.startsWith('method-lab:') ? null : null;
    void systemRef;
    const preregRef = methodLabPreregistrationId(experimentId);
    const db = createServiceSupabaseClient();
    const prereg = await db.from('sfi_lab_analyses').select('raw_analysis').eq('id', preregRef).maybeSingle();
    if (prereg.error || !prereg.data) continue;
    const raw = row(prereg.data.raw_analysis);
    const preregistration = row(raw.preregistration);
    const population = row(preregistration.POPULATION_SYSTEM);
    const ref = text(population.ref);
    if (!ref || !refs.has(ref) || states.has(ref)) continue;
    const eventName = text(event.event_name);
    const state = eventName === 'SFI_UNIVERSAL_LEARNING_PROMOTED' ? 'PROMOTED'
      : eventName === 'SFI_UNIVERSAL_LEARNING_REJECTED' ? 'REJECTED'
        : p.eligibleForRootPromotion === true ? 'ELIGIBLE_FOR_ROOT_PROMOTION' : 'QUARANTINED';
    states.set(ref, {
      candidateEventId: text(p.candidateEventId) ?? text(event.event_id) ?? '',
      cycleId,
      classification: text(p.classification),
      state,
      assessmentClass: text(p.assessmentClass),
      boundary: 'LEARNING_STATE_IS_GOVERNANCE_NOT_OBSERVATION',
    });
  }
  return states;
}

function readArchivedSignalCalibration(){
  try{
    const bytes=readFileSync(join(process.cwd(),'docs/research/evidence/MIHM-MANHATTAN-365D-2025-10-2026-09.json'));
    const receipt=JSON.parse(readFileSync(join(process.cwd(),'docs/research/evidence/MIHM-FOUNDATION-T0-CALIBRATION-2026-10-29.json'),'utf8'));
    return evaluateMihmHistoricalSignalCalibration(bytes,receipt.sourceArchiveSHA256);
  }catch{
    return {...evaluateMihmHistoricalSignalCalibration(Buffer.alloc(0),''),reason:'ARCHIVE_OR_RECEIPT_UNAVAILABLE'};
  }
}

export async function readMethodLabState() {
  const db = createServiceSupabaseClient();
  const [analyses, decisionTransferEvaluations, dependencyState] = await Promise.all([
    // Use '*' here intentionally. PostgREST can parse a column literally named `mode`
    // as the PostgreSQL ordered-set aggregate when aggregate parsing is enabled,
    // yielding: "WITHIN GROUP is required for ordered-set aggregate mode".
    // Selecting the row projection avoids that parser ambiguity while preserving
    // the exact persisted Method Lab record used below.
    db.from('sfi_lab_analyses')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    db.from('sfi_cognitive_twin_evaluations')
      .select('id,provider,model,test_key,test_version,outcome,observed_result,evidence_refs,executed_at,executor')
      .like('test_key', 'decision_transfer:%')
      .order('executed_at', { ascending: false })
      .limit(100),
    probeDependencies(),
  ]);

  const tableWarning = analyses.error ? analyses.error.message : null;
  const decisionTransferWarning = decisionTransferEvaluations.error ? decisionTransferEvaluations.error.message : null;
  const rows = (analyses.data ?? []) as Row[];
  const protocols = METHOD_LAB_PROTOCOLS.map((definition) => {
    const relevant = rows.filter((item) => text(item.mode) === definition.id);
    const latest = relevant[0] ?? null;
    const raw = row(latest?.raw_analysis);
    const dependencies = PROTOCOL_DEPENDENCIES[definition.id].map((table) => dependencyState.get(table) ?? { table, available: false, error: 'dependency_not_probed' });
    const missingDependencies = dependencies.filter((item) => !item.available);
    const implemented = IMPLEMENTATION_GATES[definition.id]();
    const warnings = [
      ...(Array.isArray(latest?.limitations) ? latest.limitations.map(String) : []),
      ...missingDependencies.map((item) => `${item.table}:${item.error ?? 'unavailable'}`),
      ...(definition.id === 'ct_reentry' ? ['CT reentry is implemented as governed longitudinal provenance. AVAILABLE means the instrument can be exercised even when no qualifying Method Lab evaluation has yet been observed; it does not mean individuation is demonstrated. Decision Transfer PASS remains a DERIVED measurement and does not imply subjective experience or automatic rule promotion.'] : []),
      ...(definition.id === 'cognitive_relational_lab' ? ['CRL protocol-specific migration remains experimental; persisted session state is not canonical memory or proof of individuation.'] : []),
      ...(tableWarning ? [`sfi_lab_analyses:${tableWarning}`] : []),
    ];
    let status: MethodLabProtocolStatus;
    if (tableWarning) status = 'DEGRADED';
    else if (!implemented) status = 'REGISTERED';
    else if (missingDependencies.length) status = 'DEGRADED';
    else if (latest) status = 'OPERATIONAL';
    else status = 'AVAILABLE';
    return {
      ...definition,
      status,
      runCount: relevant.length,
      lastRunAt: text(latest?.created_at) || null,
      lastRunId: text(latest?.id) || null,
      lastValidationLevel: text(raw.validationLevel) || text(raw.epistemicClass) || null,
      lastResultHash: text(raw.resultHash) || text(raw.inputHash) || null,
      dependencies,
      missingDependencies: missingDependencies.map((item) => item.table),
      warnings,
    };
  });

  const decisionTransferRows = ((decisionTransferEvaluations.data ?? []) as Row[]).map(summarizeDecisionTransfer);
  const decisionTransfer = {
    status: decisionTransferWarning ? 'DEGRADED' as const : decisionTransferRows.length ? 'OBSERVED' as const : 'NOT_OBSERVED' as const,
    totalEvaluations: decisionTransferRows.length,
    passCount: decisionTransferRows.filter((item) => item.outcome === 'PASS').length,
    failCount: decisionTransferRows.filter((item) => item.outcome === 'FAIL').length,
    blockedCount: decisionTransferRows.filter((item) => item.outcome === 'BLOCKED').length,
    latest: decisionTransferRows[0] ?? null,
    recent: decisionTransferRows.slice(0, 12),
    warning: decisionTransferWarning,
    validationRule: 'Only OBSERVED / VERIFIED_CONTRAST traces and observed/verified decision-boundary switches can satisfy validation gates. SIMULATED / DERIVED results remain diagnostic.',
    authorityRule: 'PASS is an evaluation outcome, not a RULE, canon mutation, memory promotion or authority grant.',
  };


  return {
    generatedAt: new Date().toISOString(),
    contractVersion: METHOD_LAB_CONTRACT_VERSION,
    status: tableWarning || decisionTransferWarning || protocols.some((item) => item.status === 'DEGRADED')
      ? 'DEGRADED'
      : protocols.some((item) => item.status === 'OPERATIONAL')
        ? 'OPERATIONAL'
        : 'AVAILABLE',
    sharedPersistence: 'sfi_lab_analyses + governed protocol stores',
    epistemicRule: 'Every laboratory output preserves its epistemic class. Simulation may exercise an instrument but cannot validate its own claim.',
    promotionRule: 'No protocol can mutate canonical state or promote its own result; ROOT/ACP evaluates promotion requests.',
    modelAccess: {
      transport: 'MCP' as const,
      endpoint: '/api/mcp/authenticated',
      operationId: 'operateSfiLab',
      scope: 'lab:run',
      authentication: 'OAUTH_USER_BOUND',
      localProviderCredentialsRequired: false,
      modelSelectionOwner: 'MCP_CLIENT',
      executionOwner: 'METHOD_LAB',
      status: 'DECLARED_AVAILABLE' as const,
      boundary: 'External models participate through the authenticated MCP gateway. Model capability does not expand Method Lab authority, convert SIMULATED output into OBSERVED evidence, or promote canon.',
    },
    protocols,
    decisionTransfer,
    historicalSignalCalibration: readArchivedSignalCalibration(),
    warnings: [
      ...(tableWarning ? [`sfi_lab_analyses:${tableWarning}`] : []),
      ...(decisionTransferWarning ? [`sfi_cognitive_twin_evaluations:${decisionTransferWarning}`] : []),
      ...protocols.flatMap((item) => item.missingDependencies.map((table) => `${item.id}:${table}`)),
    ],
  };
}

export type MethodLabState = Awaited<ReturnType<typeof readMethodLabState>>;
