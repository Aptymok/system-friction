import type { KernelContext } from '../kernelContext';
import { buildTaskGraph } from '../taskGraphBuilder';
import { runtimeBoundOverridesFromContext } from '../runtimeStopControls';
import {
  selectCognitiveAutomations,
  type CognitiveAutomationSelectionMode,
} from '../automationSelector';

export interface CognitiveTaskPlan {
  taskId: string;
  requiredAgents: string[]; // compatibility name: these IDs now denote cognitive automations
  executionOrder: string[];
  missingInputs: string[];
  readiness: number;
  selectionMode: CognitiveAutomationSelectionMode;
  selectionReasons: Record<string, string[]>;
}

type Row = Record<string, unknown>;
function row(value: unknown): Row { return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {}; }
function rows(value: unknown): Row[] { return Array.isArray(value) ? value.filter((item): item is Row => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : []; }
function confidence(value: unknown, fallback = 0.6) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : fallback;
}

function materializeAcquiredSourceClaims(context: KernelContext) {
  const caseContext = row(context.metadata?.caseContext);
  const acquired = row(caseContext.acquiredWebEvidence);
  const sources = rows(acquired.sources);
  if (!sources.length) return 0;
  const existing = new Set(context.evidence.map((item) => item.id));
  let added = 0;
  for (const source of sources.slice(0, 24)) {
    const url = typeof source.url === 'string' ? source.url : null;
    const sourceId = typeof source.id === 'string' && source.id.trim()
      ? `web:${source.id.trim()}`
      : url
        ? `web:${url}`
        : null;
    if (!sourceId || existing.has(sourceId)) continue;
    context.evidence.push({
      id: sourceId,
      source: 'UniversalWebSourceClaim',
      confidence: confidence(source.reliability, 0.6),
      payload: {
        ...source,
        epistemicClass: 'source_claim',
        acquisitionEventId: acquired.eventId ?? null,
        acquisitionSatisfied: acquired.satisfied ?? null,
        epistemicBoundary: 'Imported web material is a SOURCE_CLAIM available for corroboration/contradiction. It is not accepted evidence or truth by acquisition alone.',
      },
    });
    existing.add(sourceId);
    added += 1;
  }
  return added;
}

/**
 * Complete in-process cognitive topology. Registry IDs are compatibility
 * identifiers for punctual cognitive automations, not autonomous institutional
 * actors. Automations mutate KernelContext and persist runtime traces only; they
 * do not publish, contact, spend, grant access or perform irreversible external
 * actions. Governed external action remains outside this cycle and subject to
 * the Cognitive Twin / ACP authority gate.
 *
 * The orchestration plan itself is operational metadata, never evidence. Public
 * sources already acquired by the evidence lane are materialized separately as
 * SOURCE_CLAIM evidence so all downstream agents can actually compare them.
 */
export function MetaOrchestratorAgent(context: KernelContext): KernelContext {
  const importedSourceClaims = materializeAcquiredSourceClaims(context);
  const missingInputs: string[] = [];
  if (!context.evidence.length) missingInputs.push('evidence');
  if (!context.hypotheses.length && context.metadata?.studioAction === 'verify') missingInputs.push('hypothesis');

  const cognitiveSpine = row(context.metadata?.cognitiveSpine);
  const debt = row(cognitiveSpine.verificationDebt).absolute;
  const verificationDebt = cognitiveSpine.ctSnapshotConsumed === true
    && typeof debt === 'number' && Number.isFinite(debt) && debt > 0 ? debt : 0;
  if (verificationDebt > 0) missingInputs.push('cognitive_spine_verification_debt');

  const selection = selectCognitiveAutomations(context);
  if (verificationDebt > 0 && selection.automationIds.includes('evidence_hunter')) {
    selection.reasons.evidence_hunter = [
      ...(selection.reasons.evidence_hunter ?? []),
      'cognitive_spine_verification_debt',
    ];
  }
  const requiredAgents = selection.automationIds;
  const executionOrder = ['meta_orchestrator', ...requiredAgents];
  const plan: CognitiveTaskPlan = {
    taskId: context.taskId ?? crypto.randomUUID(),
    requiredAgents,
    executionOrder,
    missingInputs,
    readiness: 0,
    selectionMode: selection.mode,
    selectionReasons: selection.reasons,
  };

  const availableSignals = context.evidence.length + context.hypotheses.length + context.simulations.length + context.predictions.length;
  const minimumSignalTarget = Math.max(2, Math.min(8, requiredAgents.length));
  const readiness = Math.min(availableSignals / minimumSignalTarget, 1);
  plan.readiness = readiness;

  const runtimeLimits = runtimeBoundOverridesFromContext(context);
  const taskGraph = buildTaskGraph(plan, runtimeLimits);

  // A material temporal violation is a real operational reason to request
  // bounded risk review, even when generic intent selection did not plan it.
  // The agent requests; the canonical broker alone admits, denies or defers.
  // The request does NOT authorize execution, promote evidence, or spend.
  const material = row(context.metadata?.materialMeasurements);
  const temporalConsistency = rows(material.temporalConsistency);
  const observedTemporalViolations = temporalConsistency.filter((entry) =>
    typeof entry.violationShare === 'number'
    && Number.isFinite(entry.violationShare)
    && entry.violationShare > 0
    && typeof entry.violations === 'number'
    && Number.isFinite(entry.violations)
    && entry.violations > 0
  );
  const riskAlreadyPlanned = executionOrder.includes('risk_agent');
  const existingRequests = Array.isArray(context.metadata?.capabilityRequests)
    ? context.metadata.capabilityRequests : [];
  const rootNode = taskGraph.nodes.find((node) => node.capabilityId === 'meta_orchestrator');
  const riskReviewRequest = observedTemporalViolations.length > 0
    && !riskAlreadyPlanned && rootNode
    ? {
      requestId: crypto.randomUUID(),
      trajectoryId: context.cycleId,
      parentStepId: rootNode.nodeId,
      requestedByCapabilityId: 'meta_orchestrator',
      requestedCapabilityId: 'risk_agent',
      reason: 'Observed material temporal-order violations require bounded risk assessment before drawing operational conclusions.',
      requiredInputs: [],
      availableEvidenceRefs: context.evidence.map((item) => item.id).filter(Boolean).slice(0, 24),
      requestedOutputs: ['RECOMMENDATION'],
      urgency: 'NORMAL' as const,
      requestedAt: new Date().toISOString(),
    } : null;
  context.metadata = {
    ...context.metadata,
    cognitivePlan: plan,
    taskGraph,
    // Requests are generated from the actual measured anomaly, not from a
    // test fixture or a forced expected disposition. The broker may reject.
    capabilityRequests: riskReviewRequest
      ? [...existingRequests, riskReviewRequest] : existingRequests,
    metaOrchestrator: {
      executed: true,
      executionKind: 'cognitive_automation',
      epistemicClass: 'DERIVED_OPERATIONAL_PLAN',
      selectionMode: selection.mode,
      selectionReasons: selection.reasons,
      readiness,
      missingInputs,
      cognitiveSpineVerificationDebt: verificationDebt,
      selectedAutomations: executionOrder.length,
      importedSourceClaimsMaterialized: importedSourceClaims,
      riskReviewCapabilityRequested: Boolean(riskReviewRequest),
      observedTemporalViolationKinds: observedTemporalViolations.length,
      taskGraphNodes: taskGraph.nodes.length,
      taskGraphEdges: taskGraph.edges.length,
      runtimeControlsContract: taskGraph.runtimeControls.contract,
      externalExecutionAllowed: false,
      authorityEscalationAllowed: false,
      orchestrationPlanAddedAsEvidence: false,
      epistemicBoundary: 'The orchestration plan is derived operational metadata and is not evidence. Only previously acquired external sources are materialized as SOURCE_CLAIM for downstream comparison.',
      executedAt: new Date().toISOString(),
    },
  };

  return context;
}
