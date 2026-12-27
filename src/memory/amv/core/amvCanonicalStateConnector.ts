import 'server-only';

import { readRootSystemState } from '@/root/sovereign/readers/readRootSystemState';
import { readRootEvidenceGraph } from '@/root/sovereign/readers/readRootEvidenceGraph';
import { readRootAmv } from '@/root/sovereign/readers/readRootAmv';
import { readRootExecution } from '@/root/sovereign/readers/readRootExecution';
import { readCognitiveTwinState } from '@/core/cognitive-twin/readState';
import { getPredictiveEngineHealth } from '@/methods/predictive-engine/service';
import type { AmvScopeState, AmvScopeStateError } from './amvScopeStateTypes';
import type { AmvDashboardSpec } from './dashboardSpecTypes';
import type { AmvEvidenceTrust } from './evidenceTypes';

type SourceClass = 'observed' | 'missing' | 'degraded';
type SourceEnvelope = { data: Record<string, unknown>; dataClass: SourceClass; observedAt: string | null; error: string | null; source: string };
type Bundle = {
  rootSystem: SourceEnvelope;
  rootGraph: SourceEnvelope;
  rootAmv: SourceEnvelope;
  rootExecution: SourceEnvelope;
  cognitiveTwin: Record<string, unknown> | null;
  cognitiveTwinError: string | null;
  predictiveHealth: Record<string, unknown> | null;
  predictiveHealthError: string | null;
};

const CACHE_MS = 10_000;
let bundleCache: { expiresAt: number; value: Bundle } | null = null;
let bundleInFlight: Promise<Bundle> | null = null;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function rows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item))) : [];
}
function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}
function validDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return undefined;
  return value;
}
function maxDate(values: Array<string | undefined>): string | undefined {
  return values.filter((value): value is string => Boolean(value)).sort((left, right) => Date.parse(left) - Date.parse(right)).at(-1);
}
function safeEnvelope(value: unknown, fallbackSource: string): SourceEnvelope {
  const item = record(value);
  return {
    data: record(item.data),
    dataClass: item.dataClass === 'observed' || item.dataClass === 'missing' ? item.dataClass : 'degraded',
    observedAt: validDate(item.observedAt) ?? null,
    error: text(item.error) || null,
    source: text(item.source, fallbackSource),
  };
}
async function safeRead<T>(label: string, task: () => Promise<T>): Promise<{ value: T | null; error: string | null }> {
  try { return { value: await task(), error: null }; }
  catch (error) { return { value: null, error: `${label}:${error instanceof Error ? error.message : String(error)}` }; }
}

async function readBundle(): Promise<Bundle> {
  const now = Date.now();
  if (bundleCache && bundleCache.expiresAt > now) return bundleCache.value;
  if (bundleInFlight) return bundleInFlight;
  bundleInFlight = (async () => {
    const [rootSystem, rootGraph, rootAmv, rootExecution, cognitiveTwin, predictiveHealth] = await Promise.all([
      safeRead('root_system_state', readRootSystemState),
      safeRead('root_evidence_graph', readRootEvidenceGraph),
      safeRead('root_amv_state', readRootAmv),
      safeRead('root_execution_state', readRootExecution),
      safeRead('cognitive_twin_state', readCognitiveTwinState),
      safeRead('predictive_engine_health', getPredictiveEngineHealth),
    ]);
    const value: Bundle = {
      rootSystem: rootSystem.value ? safeEnvelope(rootSystem.value, 'ROOT system state') : { data: {}, dataClass: 'degraded', observedAt: null, error: rootSystem.error, source: 'ROOT system state' },
      rootGraph: rootGraph.value ? safeEnvelope(rootGraph.value, 'ROOT evidence graph') : { data: {}, dataClass: 'degraded', observedAt: null, error: rootGraph.error, source: 'ROOT evidence graph' },
      rootAmv: rootAmv.value ? safeEnvelope(rootAmv.value, 'ROOT AMV memory') : { data: {}, dataClass: 'degraded', observedAt: null, error: rootAmv.error, source: 'ROOT AMV memory' },
      rootExecution: rootExecution.value ? safeEnvelope(rootExecution.value, 'ROOT execution') : { data: {}, dataClass: 'degraded', observedAt: null, error: rootExecution.error, source: 'ROOT execution' },
      cognitiveTwin: cognitiveTwin.value ? record(cognitiveTwin.value) : null,
      cognitiveTwinError: cognitiveTwin.error,
      predictiveHealth: predictiveHealth.value ? record(predictiveHealth.value) : null,
      predictiveHealthError: predictiveHealth.error,
    };
    bundleCache = { value, expiresAt: Date.now() + CACHE_MS };
    return value;
  })().finally(() => { bundleInFlight = null; });
  return bundleInFlight;
}

function evidenceClassCounts(items: Record<string, unknown>[]) {
  const result = { verified: 0, declared: 0, derived: 0, sandbox: 0, audit: 0, unclassified: 0 };
  for (const item of items) {
    const klass = [item.epistemicClass, item.epistemic_class, item.sourceTrust, item.source_trust, item.trust_level, item.trust].map((value) => text(value)).find(Boolean)?.toLowerCase() ?? '';
    if (klass === 'observed' || klass === 'verified') result.verified += 1;
    else if (klass === 'declared') result.declared += 1;
    else if (klass === 'derived' || klass === 'inferred') result.derived += 1;
    else if (klass === 'simulated' || klass === 'sandbox') result.sandbox += 1;
    else if (klass === 'audit') result.audit += 1;
    else result.unclassified += 1;
  }
  return result;
}

function evidenceTrustForItem(item: Record<string, unknown>): AmvEvidenceTrust {
  const klass = [item.epistemicClass, item.epistemic_class, item.sourceTrust, item.source_trust, item.trust_level, item.trust]
    .map((value) => text(value)).find(Boolean)?.toLowerCase() ?? '';
  if (klass === 'observed' || klass === 'verified') return 'verified';
  if (klass === 'declared') return 'declared';
  if (klass === 'derived' || klass === 'inferred') return 'inferred';
  if (klass === 'simulated' || klass === 'sandbox') return 'sandbox';
  if (klass === 'audit') return 'audit';
  return 'unknown';
}

function aggregateEvidenceTrust(input: {
  count: number;
  verified?: number;
  declared?: number;
  derived?: number;
  sandbox?: number;
  audit?: number;
  unclassified?: number;
}): AmvEvidenceTrust {
  if (input.count <= 0 || (input.unclassified ?? 0) > 0) return 'unknown';
  const classes = [
    { count: input.verified ?? 0, trust: 'verified' as const },
    { count: input.declared ?? 0, trust: 'declared' as const },
    { count: input.derived ?? 0, trust: 'inferred' as const },
    { count: input.sandbox ?? 0, trust: 'sandbox' as const },
    { count: input.audit ?? 0, trust: 'audit' as const },
  ];
  if (classes.reduce((sum, item) => sum + item.count, 0) !== input.count) return 'unknown';
  const populated = classes.filter((item) => item.count > 0);
  return populated.length === 1 ? populated[0].trust : 'unknown';
}

function makeState(input: {
  scope: string;
  dashboardSpec?: AmvDashboardSpec;
  sources: SourceEnvelope[];
  count: number;
  verified?: number;
  declared?: number;
  derived?: number;
  sandbox?: number;
  audit?: number;
  unclassified?: number;
  latestAt?: string | null;
  label: string;
  summary: string;
  recentEvents?: Array<{ id?: string; label: string; occurredAt?: string; trust: AmvEvidenceTrust; summary?: string }>;
  selectedContext: unknown;
  warnings?: string[];
  livingObservatoryCount?: number;
  canFeedRegime?: boolean;
  canSupportAttractor?: boolean;
}): AmvScopeState {
  const successful = input.sources.filter((source) => source.dataClass === 'observed').length;
  const failed = input.sources.filter((source) => source.dataClass !== 'observed').length;
  const errors = input.sources.map((source) => source.error).filter((value): value is string => Boolean(value));
  const state = successful > 0 ? 'live' : errors.length ? 'degraded' : 'missing';
  const warnings = [...new Set([...(input.warnings ?? []), ...errors, ...(state === 'missing' ? ['canonical_state_missing'] : [])])];
  const sourceTrust = state === 'live' && errors.length === 0 ? 'observed' : state === 'live' ? 'derived' : 'degraded';
  const latestAt = input.latestAt ?? maxDate(input.sources.map((source) => source.observedAt ?? undefined)) ?? undefined;
  const evidenceSummary = {
    count: input.count,
    verified: input.verified ?? 0,
    declared: input.declared ?? 0,
    derived: input.derived ?? 0,
    degraded: failed,
    sandbox: input.sandbox ?? 0,
    audit: input.audit ?? 0,
    unclassified: input.unclassified ?? 0,
    sourceCoverage: input.sources.length ? successful / input.sources.length : 0,
    latestObservedAt: latestAt,
  };
  return {
    ok: true,
    scope: input.scope,
    label: input.dashboardSpec?.title ?? input.label,
    state,
    dashboardSpec: input.dashboardSpec,
    latestReading: state === 'live' ? {
      label: input.label,
      summary: input.summary,
      trust: aggregateEvidenceTrust(input),
      observedAt: latestAt,
      source: input.sources.map((source) => source.source).join(' + '),
      payload: { count: input.count, sourceCoverage: evidenceSummary.sourceCoverage },
    } : null,
    sourceTrust,
    evidenceSummary,
    recentEvents: (input.recentEvents ?? []).slice(0, 12),
    archiveLayerSummary: [
      { layer: 'technical_audit', count: input.count, canFeedRegime: false },
      { layer: 'living_observatory', count: input.livingObservatoryCount ?? 0, canFeedRegime: Boolean(input.canFeedRegime) },
      { layer: 'sandbox', count: input.sandbox ?? 0, canFeedRegime: false },
    ],
    warnings,
    canFeedRegime: Boolean(input.canFeedRegime),
    canSupportAttractor: Boolean(input.canSupportAttractor),
    selectedContext: input.selectedContext,
  };
}

export async function buildAmvCanonicalScopeState(scope: string, dashboardSpec?: AmvDashboardSpec): Promise<AmvScopeState | AmvScopeStateError> {
  const bundle = await readBundle();
  const systemData = bundle.rootSystem.data;
  const graphData = bundle.rootGraph.data;
  const amvData = bundle.rootAmv.data;
  const executionData = bundle.rootExecution.data;

  if (scope === 'root') {
    const evidenceObjects = rows(graphData.objects);
    const graphNodes = rows(graphData.nodes);
    const graphEdges = rows(graphData.edges);
    const memories = rows(amvData.memories);
    const attractors = rows(amvData.attractors);
    const ejectors = rows(amvData.ejectors);
    const events = [record(systemData.latestEpistemicEvent), record(systemData.latestAudit), ...rows(executionData.recentActions)].filter((item) => Object.keys(item).length > 0);
    const countValue = evidenceObjects.length + graphNodes.length + graphEdges.length + memories.length + attractors.length + ejectors.length;
    const classCounts = evidenceClassCounts([...evidenceObjects, ...graphNodes, ...graphEdges, ...memories, ...attractors, ...ejectors]);
    return makeState({
      scope, dashboardSpec, label: 'ROOT institutional state',
      sources: [bundle.rootSystem, bundle.rootGraph, bundle.rootAmv, bundle.rootExecution],
      count: countValue, ...classCounts,
      latestAt: maxDate([bundle.rootSystem.observedAt ?? undefined, bundle.rootGraph.observedAt ?? undefined, bundle.rootAmv.observedAt ?? undefined, bundle.rootExecution.observedAt ?? undefined]),
      summary: `${evidenceObjects.length} canonical evidence objects, ${graphNodes.length} graph nodes, ${graphEdges.length} graph edges, ${memories.length} AMV memories, ${attractors.length} attractors and ${ejectors.length} ejectors.`,
      recentEvents: events.map((item) => ({ id: text(item.event_id ?? item.id) || undefined, label: text(item.event_name ?? item.action ?? item.title, 'ROOT event'), occurredAt: validDate(item.occurred_at ?? item.created_at), trust: evidenceTrustForItem(item), summary: text(item.summary ?? item.target) || undefined })),
      selectedContext: { system: systemData, graph: { nodeCount: graphNodes.length, edgeCount: graphEdges.length, evidenceObjectCount: evidenceObjects.length }, amv: { memoryCount: memories.length, attractorCount: attractors.length, ejectorCount: ejectors.length }, execution: { recentActionCount: rows(executionData.recentActions).length } },
    });
  }

  if (scope === 'governance-reality') {
    const governance = record(systemData.governance);
    const actions = rows(executionData.recentActions);
    const audit = record(systemData.latestAudit);
    const proposals = rows(governance.pendingProposals ?? governance.proposals ?? governance.items);
    const events = [audit, ...actions].filter((item) => Object.keys(item).length > 0);
    return makeState({
      scope, dashboardSpec, label: 'Governance and reality closure',
      sources: [bundle.rootSystem, bundle.rootExecution],
      count: proposals.length + actions.length,
      derived: proposals.length + actions.length,
      latestAt: maxDate([bundle.rootSystem.observedAt ?? undefined, bundle.rootExecution.observedAt ?? undefined]),
      summary: `${proposals.length} pending governance items and ${actions.length} recent ROOT actions; decision/action/RETURN remain separate.`,
      recentEvents: events.map((item) => ({ id: text(item.id) || undefined, label: text(item.action ?? item.title, 'Governance event'), occurredAt: validDate(item.created_at), trust: 'inferred', summary: text(item.target) || undefined })),
      selectedContext: { governance, latestAudit: audit, recentActions: actions.slice(0, 12) },
    });
  }

  if (scope === 'cluster-atlas') {
    const objects = rows(graphData.objects);
    const nodes = rows(graphData.nodes);
    const edges = rows(graphData.edges);
    const classCounts = evidenceClassCounts([...objects, ...nodes, ...edges]);
    return makeState({
      scope, dashboardSpec, label: 'Cluster Atlas canonical graph',
      sources: [bundle.rootGraph],
      count: objects.length + nodes.length + edges.length,
      ...classCounts,
      latestAt: bundle.rootGraph.observedAt,
      summary: `${objects.length} evidence objects, ${nodes.length} graph nodes and ${edges.length} edges available for structural comparison.`,
      recentEvents: nodes.slice(0, 8).map((item) => ({ id: text(item.id ?? item.node_id) || undefined, label: text(item.label, 'Graph node'), occurredAt: validDate(item.created_at), trust: evidenceTrustForItem(item) })),
      selectedContext: { objectCount: objects.length, nodes: nodes.slice(0, 40), edges: edges.slice(0, 80), evidenceObjects: objects.slice(0, 40) },
    });
  }

  if (scope === 'signal-vane') {
    // ROOT currently exposes only native context and archived vector receipts.
    // Older envelopes may contain raw worldVector values; they are not admitted
    // and must not become an operative dominant signal or regime input.
    const historical=record(systemData.archivedWorldVector);
    const legacy=record(systemData.worldVector);
    const receipt=Object.keys(historical).length?historical:legacy;
    const archivedWorldVector=text(receipt.id)?{archiveOnly:true,id:receipt.id,cycle_id:receipt.cycle_id??null,source_snapshot_id:receipt.source_snapshot_id??null,observed_at:receipt.observed_at??null,created_at:receipt.created_at??null,recordedStatus:receipt.recordedStatus??receipt.status??null}:null;
    const native=record(systemData.worldNativeContext);
    const hasNativeReceipt=native.status==='RECORDED_NATIVE_CONTEXT_ONLY'&&Boolean(text(native.snapshotId));
    const latestEvent=record(systemData.latestEpistemicEvent);
    const hasEvent=Object.keys(latestEvent).length>0;
    const archivalCount=Number(Boolean(archivedWorldVector))+Number(hasNativeReceipt);
    const summary=archivalCount
      ? `${archivedWorldVector?'Archived World Vector receipt available. ':''}${hasNativeReceipt?'Primary native-context receipt available. ':''}Pressure admission withheld; neither receipt establishes an operative World Vector pressure reading.`
      : 'A persisted World Vector receipt was not retrieved; this does not establish its absence. Pressure admission withheld.';
    return makeState({
      scope,dashboardSpec,label:'Signal Vane world observation',sources:[bundle.rootSystem],
      count:archivalCount+Number(hasEvent),derived:Number(hasEvent),unclassified:archivalCount,
      latestAt:bundle.rootSystem.observedAt,summary,
      recentEvents:hasEvent?[{id:text(latestEvent.event_id??latestEvent.id)||undefined,label:text(latestEvent.event_name,'Epistemic event'),occurredAt:validDate(latestEvent.occurred_at),trust:evidenceTrustForItem(latestEvent)}]:[],
      selectedContext:{worldVector:null,archivedWorldVector,worldNativeContext:Object.keys(native).length?{status:native.status??null,reason:native.reason??null,cutoff:native.cutoff??null,snapshotId:native.snapshotId??null,snapshotHash:native.snapshotHash??null,observedAt:native.observedAt??null,createdAt:native.createdAt??null,sources:hasNativeReceipt?rows(native.sources):[],pressure:null,transfer:null,providerBytesIndependentlyVerified:false,versionAvailabilityIndependentlyVerified:false,snapshotContentVersionAsOfCutoff:'NOT_ESTABLISHED'}:null,pressureAdmission:'WITHHELD_NO_ADMITTED_INPUT',latestEpistemicEvent:hasEvent?latestEvent:null},
      warnings:['worldspect_pressure_admission_withheld'],livingObservatoryCount:0,canFeedRegime:false,canSupportAttractor:false,
    });
  }

  if (scope === 'cognitive-twin-engine') {
    const twin = record(bundle.cognitiveTwin);
    const implementation = record(twin.implementation);
    const counts = record(twin.counts);
    const recentRuns = rows(twin.recentRuns);
    const recentMemory = rows(twin.recentMemory);
    const recentDecisions = rows(twin.recentDecisions);
    const recentEvaluations = rows(twin.recentEvaluations);
    const total = recentRuns.length + recentDecisions.length + recentEvaluations.length + recentMemory.length;
    const latestAt = maxDate([
      ...recentRuns.map((item) => validDate(item.created_at)),
      ...recentDecisions.map((item) => validDate(item.created_at)),
      ...recentEvaluations.map((item) => validDate(item.executed_at)),
      ...recentMemory.map((item) => validDate(item.created_at)),
    ]);
    const available = Boolean(implementation.databaseReady);
    return makeState({
      scope, dashboardSpec, label: 'Cognitive Twin persisted runtime',
      sources: [{
        data: twin,
        dataClass: available ? 'observed' : 'degraded',
        observedAt: latestAt ?? null,
        error: bundle.cognitiveTwinError ?? (available ? null : 'cognitive_twin_database_not_ready'),
        source: 'Cognitive Twin read model',
      }],
      count: total,
      derived: total,
      latestAt,
      summary: `${recentRuns.length} runs, ${recentDecisions.length} decisions, ${recentEvaluations.length} evaluations and ${recentMemory.length} memory items in the bounded read window.`,
      recentEvents: [...recentRuns.slice(0, 5), ...recentDecisions.slice(0, 5)].slice(0, 8).map((item) => ({ id: text(item.id) || undefined, label: text(item.status ?? item.decision_type, 'Cognitive Twin event'), occurredAt: validDate(item.created_at), trust: 'inferred' })),
      selectedContext: { implementation, readPlanes: twin.readPlanes, counts, recentRuns: recentRuns.slice(0, 12), recentDecisions: recentDecisions.slice(0, 8), recentEvaluations: recentEvaluations.slice(0, 8), recentMemory: recentMemory.slice(0, 12), warnings: twin.warnings },
    });
  }

  if (scope === 'predictive-engine') {
    const health = record(bundle.predictiveHealth);
    const ok = health.ok === true;
    const calibration = rows(health.calibration);
    const models = Number(health.models ?? 0);
    const runs = Number(health.runs ?? 0);
    const verifiedOutcomes = Number(health.verifiedOutcomes ?? 0);
    const appliedLearning = Number(health.appliedLearningEvents ?? 0);
    return makeState({
      scope, dashboardSpec, label: 'Predictive Engine governed health',
      sources: [{
        data: health,
        dataClass: ok ? 'observed' : 'degraded',
        observedAt: null,
        error: bundle.predictiveHealthError ?? (ok ? null : 'predictive_engine_health_degraded'),
        source: 'Predictive Engine health read model',
      }],
      count: models + runs + verifiedOutcomes + appliedLearning,
      verified: verifiedOutcomes,
      derived: models + runs + appliedLearning,
      summary: `${models} models, ${runs} runs, ${verifiedOutcomes} verified outcomes and ${appliedLearning} applied learning events.`,
      recentEvents: calibration.slice(0, 8).map((item) => ({ label: text(item.modelKey, 'Predictive model'), trust: 'inferred', summary: text(item.status) || undefined })),
      selectedContext: { models, runs, dueRuns: Number(health.dueRuns ?? 0), verifiedOutcomes, appliedLearningEvents: appliedLearning, calibration, warnings: rows(health.warnings).map((item) => text(item)) },
    });
  }

  return { ok: false, error: 'canonical_state_connector_not_found' };
}
