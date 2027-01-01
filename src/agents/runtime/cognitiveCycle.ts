import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { materializeInstitutionalRuntimeCognitiveSpine } from '@/core/institution/cognitiveSpineRuntimeMaterializer';
import { resolveUniversalReturnCapability, SFI_UNIVERSAL_RETURN_CAPABILITY_CONTRACT } from '@/core/cycle/universalReturnCapabilityResolver';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import type { KernelContext, KernelEvidence } from './kernelContext';
import { parseExplicitUtcInstant } from '@/core/cycle/universalReturnContrastIdempotency';
import { agentScope, agentRunRevision, bindAgentRunRevision, verifyContinuityEvent } from './agentContinuity';
import { runCognitiveAgent } from './runtimeAgentExecutor';
import { restorePlannedAcceptanceContext } from './executionAcceptanceInput';
import {
  activeTaskGraphNodeForCapability,
  contextWithTaskGraph,
  evaluateAdaptiveStopInvariant,
  executeAdaptiveCapabilityRequestsForNode,
  finishRunningTaskGraphNode,
  markAdaptiveStop,
  resumeWaitingAdaptiveCapabilities,
  startPlannedTaskGraphNode,
  taskGraphFromContext,
  unresolvedRequiredCapabilityCount,
} from './adaptiveTaskGraphRuntime';

export const SFI_UNIVERSAL_COGNITIVE_CHECKPOINT = 'SFI_UNIVERSAL_COGNITIVE_CHECKPOINT' as const;
export const SFI_UNIVERSAL_RETURN_PLAN_RECORDED = 'SFI_UNIVERSAL_RETURN_PLAN_RECORDED' as const;

export interface CognitiveCycleResult {
  context: KernelContext;
  executedAgents: string[];
  missingAgents: string[];
  completed: boolean;
}

export interface CognitiveCycleOptions {
  maxAgentsPerInvocation?: number;
  continuationSource?: string;
}

type Row = Record<string, unknown>;

type DurableCheckpoint = {
  eventId: string | null;
  sequence: number;
  context: KernelContext;
  processedAgents: string[];
  executedAgents: string[];
  missingAgents: string[];
  completed: boolean;
};

function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function stringList(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim())
    : [];
}

function signalSnapshot(context: KernelContext): KernelContext {
  return {
    ...context,
    evidence: [...(context.evidence ?? [])],
    hypotheses: [...(context.hypotheses ?? [])],
    contradictions: [...(context.contradictions ?? [])],
    simulations: [...(context.simulations ?? [])],
    predictions: [...(context.predictions ?? [])],
    risks: [...(context.risks ?? [])],
    opportunities: [...(context.opportunities ?? [])],
    metadata: { ...context.metadata },
  };
}

async function ensureCognitiveSpineContext(context: KernelContext, source: string): Promise<KernelContext> {
  const metadata = row(context.metadata);
  if (metadata.cognitiveTwinContext && metadata.cognitiveSpine) return context;

  const createdAt = new Date().toISOString();
  const sourceCutoff = text(metadata.cognitiveSpineSourceCutoff) ?? createdAt;
  try {
    const materialized = await materializeInstitutionalRuntimeCognitiveSpine({
      sourceCutoff,
      executionId: context.cycleId,
      createdAt,
      consume: true,
      scopeContext:context,
      adaptiveScope:text(metadata.tenantId)&&text(metadata.actorId)?{tenantId:text(metadata.tenantId)!,actorId:text(metadata.actorId)!}:undefined,
    });
    return {
      ...context,
      metadata: {
        ...context.metadata,
        cognitiveSpine: materialized.runtimeProjection,
        cognitiveTwinContext: materialized.cognitiveTwinContext,
        cognitiveSpineSourceCutoff: sourceCutoff,
        ctSnapshotConsumed: true,
        ctSnapshotId: materialized.runtimeProjection.snapshotId,
        ctSnapshotHash: materialized.runtimeProjection.snapshotHash,
        aiGovernancePolicyId: 'SFI-AIMS-2026-08',
        authorityBoundary: 'SFI may autonomously observe, analyze, simulate, draft, report internally, propose, acquire authorized evidence and calibrate. Canon mutation, external irreversible action, publication, access grants and authority expansion remain governed.',
        cognitiveSpineWarnings: materialized.warnings,
        cognitiveSpineExecutionSource: source,
      },
    };
  } catch (error) {
    return {
      ...context,
      metadata: {
        ...context.metadata,
        cognitiveSpineSourceCutoff: sourceCutoff,
        ctSnapshotConsumed: false,
        cognitiveSpineWarnings: [
          ...stringList(metadata.cognitiveSpineWarnings),
          `COGNITIVE_SPINE_MATERIALIZATION_DEGRADED:${error instanceof Error ? error.message : String(error)}`,
        ],
        aiGovernancePolicyId: 'SFI-AIMS-2026-08',
        authorityBoundary: 'Cognitive Spine unavailability degrades context but never authorizes evidence fabrication, canon mutation or external irreversible action.',
      },
    };
  }
}

function plannedAgents(context: KernelContext) {
  const plan = context.metadata?.cognitivePlan;
  const required = plan && typeof plan === 'object' && !Array.isArray(plan)
    ? (plan as Record<string, unknown>).requiredAgents
    : null;
  return Array.isArray(required)
    ? required.filter((item): item is string => typeof item === 'string' && item.length > 0)
    : [];
}

function mergeEvidence(base: KernelEvidence[], checkpoint: KernelEvidence[]) {
  const merged = new Map<string, KernelEvidence>();
  for (const item of [...base, ...checkpoint]) {
    if (item && typeof item.id === 'string' && item.id) merged.set(item.id, item);
  }
  return [...merged.values()];
}

export function mergeCheckpointContext(base: KernelContext, checkpoint: KernelContext): KernelContext {
  if(base.cycleId!==checkpoint.cycleId||base.logbookId!==checkpoint.logbookId)throw new Error('SFI_CHECKPOINT_CYCLE_MISMATCH');
  const baseScope=agentScope(base), storedScope=agentScope(checkpoint);
  // Institutional trust is a nonserializable mark on the live server context.
  // The checkpoint projection stores only its scope discriminator.
  const projectedScope=row(checkpoint.metadata).agentCheckpointScope;
  const scopeKey=(v:unknown)=>{const r=row(v);return JSON.stringify([r.kind,r.tenantId??null,r.namespace??null,r.ownerId]);};
  if(baseScope?.kind==='TENANT_OWNER'&&!projectedScope&&(checkpoint.metadata.tenantId!==baseScope.tenantId||checkpoint.metadata.actorId!==baseScope.ownerId))throw new Error('SFI_CHECKPOINT_LEGACY_SCOPE_UNVERIFIED');
  if(baseScope?.kind==='INSTITUTIONAL_SYSTEM'&&storedScope?.kind==='TENANT_OWNER')throw new Error('SFI_CHECKPOINT_SCOPE_MISMATCH');
  if(!baseScope&&storedScope)throw new Error('SFI_CHECKPOINT_SCOPE_MISMATCH');
  if(projectedScope&&scopeKey(projectedScope)!==scopeKey(baseScope))throw new Error('SFI_CHECKPOINT_SCOPE_MISMATCH');
  if(projectedScope&&base.taskId&&checkpoint.taskId&&base.taskId!==checkpoint.taskId)throw new Error('SFI_CHECKPOINT_TASK_MISMATCH');
  const merged: KernelContext = {
    ...base,
    ...checkpoint,
    cycleId: base.cycleId,
    logbookId: base.logbookId,
    taskId: base.taskId ?? checkpoint.taskId,
    evidence: mergeEvidence(base.evidence ?? [], checkpoint.evidence ?? []),
    hypotheses: checkpoint.hypotheses ?? base.hypotheses,
    contradictions: checkpoint.contradictions ?? base.contradictions,
    simulations: checkpoint.simulations ?? base.simulations,
    predictions: checkpoint.predictions ?? base.predictions,
    risks: checkpoint.risks ?? base.risks,
    opportunities: checkpoint.opportunities ?? base.opportunities,
    metadata: {
      ...base.metadata,
      ...checkpoint.metadata,
      // Never restore actor/tenant/owner from persisted context.
      actorId: base.metadata.actorId, tenantId: base.metadata.tenantId, executionOwnerId: base.metadata.executionOwnerId,
      returnPolicy:base.metadata.returnPolicy??checkpoint.metadata.returnPolicy,
      capabilityGrant:base.metadata.capabilityGrant,capabilityBroker:base.metadata.capabilityBroker,
      aiGovernance:base.metadata.aiGovernance,aiGovernancePolicyId:base.metadata.aiGovernancePolicyId,
      authorityBoundary:base.metadata.authorityBoundary,executionAllowed:base.metadata.executionAllowed,
      externalExecutionRequested:base.metadata.externalExecutionRequested,canonicalPromotionAllowed:base.metadata.canonicalPromotionAllowed,
      publishRequested:base.metadata.publishRequested,contactRequested:base.metadata.contactRequested,
      executionRequest:base.metadata.executionRequest,executionRequestSource:base.metadata.executionRequestSource,
      llmAugmentation:base.metadata.llmAugmentation,llmAugmentationAgents:base.metadata.llmAugmentationAgents,
      manualRootExecution:base.metadata.manualRootExecution,selectedAgentId:base.metadata.selectedAgentId,
      durableContinuation: {
        restored: true,
        continuityStatus: projectedScope?'SCOPED_CHECKPOINT':'LEGACY_UNVERIFIED_ROLE_STATE',
        restoredAt: new Date().toISOString(),
        rule: 'Continue the same cycle from the latest unfinalized checkpoint; never promote checkpoint state to observed truth.',
      },
    },
  };
  // Old scoped checkpoints used the pre-revision invocation hash. Preserve it
  // rather than minting a new identity for a partially executed run.
  const checkpointRevision=text(checkpoint.metadata.agentRunRevision);
  if(checkpointRevision&&checkpointRevision!==agentRunRevision(base))throw new Error('SFI_CHECKPOINT_RUN_REVISION_MISMATCH');
  taskGraphFromContext(merged);
  return bindAgentRunRevision(merged,checkpointRevision);
}

export function checkpointContextProjection(context: KernelContext): KernelContext {
  taskGraphFromContext(context);
  const signalType = text(context.metadata?.signalType)?.toLowerCase() ?? '';
  const tabular = ['dataset', 'csv'].includes(signalType);
  const evidence = (context.evidence ?? []).map((item) => {
    if (!tabular || item.source !== 'UniversalSignalGateway') return item;
    const payload = row(item.payload);
    if (!('materialContent' in payload)) return item;
    return {
      ...item,
      payload: {
        ...payload,
        materialContent: null,
        materialContentBoundary: 'OMITTED_FROM_DURABLE_CHECKPOINT_RAW_TABULAR_MATERIAL_NOT_PERSISTED',
      },
    };
  });
  const metadata = tabular
    ? {
        ...context.metadata,
        declaredExtraction: null,
        checkpointOmissions: [
          ...stringList(context.metadata?.checkpointOmissions),
          'RAW_TABULAR_MATERIAL',
          'CALLER_DECLARED_EXTRACTION_PAYLOAD',
        ],
      }
    : context.metadata;
  const insights=row(metadata.agentInsights);
  const structuredInsights=Object.fromEntries(Object.entries(insights).map(([key,value])=>{const {raw:_raw,...summary}=row(value);return [key,summary];}));
  return { ...context, evidence, metadata:{...metadata,...(metadata.agentInsights?{agentInsights:structuredInsights}:{}),agentFounderResponses:null,agentCheckpointScope:agentScope(context),agentRunRevision:agentRunRevision(context)} };
}

async function readLatestUnfinalizedCheckpoint(context: KernelContext): Promise<DurableCheckpoint | null> {
  const db = createServiceSupabaseClient();
  const latest = await db.from('epistemic_events')
    .select('*')
    .eq('event_name', SFI_UNIVERSAL_COGNITIVE_CHECKPOINT)
    .eq('payload->>cycleId',context.cycleId)
    .eq('logbook_id', context.logbookId)
    .order('sequence', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error) throw new Error('SFI_COGNITIVE_CHECKPOINT_READ_FAILED:' + latest.error.message);
  if (!latest.data) return null;

  if(!verifyContinuityEvent(latest.data))throw new Error('SFI_COGNITIVE_CHECKPOINT_HASH_UNVERIFIED');
  if([latest.data.created_at,latest.data.occurred_at].some(v=>{const t=parseExplicitUtcInstant(v);return !t||t.microseconds>BigInt(Date.now())*1000n;}))throw new Error('SFI_COGNITIVE_CHECKPOINT_AVAILABILITY_UNVERIFIED');
  const sequence = Number(latest.data.sequence ?? 0);
  const payload = row(latest.data.payload);
  if (text(payload.cycleId) !== context.cycleId) return null;

  const finalized = await db.from('epistemic_events')
    .select('*')
    .eq('event_name', 'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED')
    .eq('logbook_id', context.logbookId)
    .gt('sequence', sequence)
    .order('sequence', { ascending: false })
    .limit(10);
  if (finalized.error) throw new Error('SFI_COGNITIVE_FINALIZATION_READ_FAILED:' + finalized.error.message);
  const completedFinalizations=(finalized.data??[]).filter(item=>row(item.payload).completed===true);
  if(completedFinalizations.some(item=>!verifyContinuityEvent(item)||row(item.payload).cycleId!==context.cycleId||row(item.payload).taskId!==context.taskId))throw new Error('SFI_COGNITIVE_FINALIZATION_UNVERIFIED');
  const hasCompletedFinalization=completedFinalizations.length>0;
  if (hasCompletedFinalization) return null;

  const storedContext = row(payload.context) as unknown as KernelContext;
  if (!storedContext || storedContext.cycleId !== context.cycleId) return null;
  return {
    eventId: text(latest.data.event_id),
    sequence,
    context: storedContext,
    processedAgents: stringList(payload.processedAgents),
    executedAgents: stringList(payload.executedAgents),
    missingAgents: stringList(payload.missingAgents),
    completed: payload.completed === true,
  };
}

function returnPlan(context: KernelContext) {
  const requirement=row(context.metadata?.returnPolicy);
  const explicit=requirement.contract==='SFI-RETURN-REQUIREMENT-1.0';
  const optional=explicit&&requirement.closureClass==='DESCRIPTIVE_DELIMITED'&&requirement.required===false;
  const required=explicit&&requirement.required===true;
  const observation=row(requirement.observation);
  const expectedSignals = [...new Set(context.predictions.flatMap((item) => item.expectedSignals ?? []))];
  const contradictionSignals = [...new Set(context.predictions.flatMap((item) => item.contradictionSignals ?? []))];
  const observationWindows = [...new Set(context.predictions.map((item) => item.observationWindow).filter((item): item is string => typeof item === 'string' && item.length > 0))];
  const unresolved = context.metadata?.materialUnresolved ?? null;
  const hasPrediction = context.predictions.length > 0;

  return {
    contract: 'SFI-UNIVERSAL-RETURN-PLAN-1.1',
    cycleId: context.cycleId,
    status: optional?'RETURN_OPTIONAL':required||hasPrediction?'RETURN_REQUIRED':'RETURN_REQUIREMENT_UNDETERMINED',
    acquisitionState: optional?'NOT_REQUIRED_FOR_CLOSURE':hasPrediction?'CAPABILITY_RESOLUTION_REQUIRED':'MISSING_DISCRIMINATING_PREDICTION',
    declaredObservation:explicit?observation:null,
    responsibility: 'SFI',
    humanInputRequired: false,
    humanEscalationRule: 'Ask the operator only when the required source, credential, authorization or material observation cannot be obtained through an already-authorized SFI capability.',
    expectedSignals:required?stringList(observation.expectedSignals):expectedSignals,
    contradictionSignals:required?stringList(observation.contradictionSignals):contradictionSignals,
    observationWindows:required?[String(observation.opensAt)+' / '+String(observation.closesAt)]:observationWindows,
    unresolved,
    sourceRequirement: 'Use an authoritative or directly observed source appropriate to the persisted prediction. Do not manufacture RETURN from model output.',
    next: optional?'Complete the descriptive work; any later outcome is optional and separately recorded.':hasPrediction
      ? 'Resolve the minimum governed acquisition capability, obtain the observation, persist RETURN, then CONTRAST.'
      : 'Do not fabricate RETURN. Resolve missing evidence or a discriminating prediction first.',
  };
}

export type CognitiveCheckpointWriteInput = {
  context: KernelContext;
  processedAgents: string[];
  executedAgents: string[];
  missingAgents: string[];
  completed: boolean;
  source: string;
};

export function cognitiveCheckpointEventInput(input: CognitiveCheckpointWriteInput) {
  return {
    eventName: SFI_UNIVERSAL_COGNITIVE_CHECKPOINT,
    epistemicClass: 'derived' as const,
    confidence: 1,
    occurredAt: new Date().toISOString(),
    source: { sourceId: input.source, sourceType: 'cognitive_runtime_checkpoint' },
    logbookId: input.context.logbookId,
    lineage: [input.context.cycleId],
    payload: {
      cycleId: input.context.cycleId,
      taskId: input.context.taskId ?? null,
      processedAgents: input.processedAgents,
      executedAgents: input.executedAgents,
      missingAgents: input.missingAgents,
      completed: input.completed,
      context: checkpointContextProjection(input.context),
      storagePolicy: 'DURABLE_COGNITIVE_STATE_NO_RAW_SOURCE_ROWS',
      epistemicBoundary: 'Checkpoint persistence preserves execution continuity only. It does not promote derived, inferred or simulated content to observed evidence.',
    },
  };
}

async function persistCheckpoint(input: CognitiveCheckpointWriteInput) {
  const result = await appendEpistemicEvent(cognitiveCheckpointEventInput(input));
  if (!result.ok || !result.data || typeof result.data.event_id !== 'string') {
    throw new Error('SFI_COGNITIVE_CHECKPOINT_WRITE_FAILED:' + (result.ok ? 'MISSING_RECEIPT' : result.error));
  }
  return result.data.event_id;
}

async function persistReturnPlan(context: KernelContext, source: string) {
  const db = createServiceSupabaseClient();
  const latest = await db.from('epistemic_events')
    .select('event_id,payload')
    .eq('event_name', SFI_UNIVERSAL_RETURN_PLAN_RECORDED)
    .eq('logbook_id', context.logbookId)
    .order('sequence', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error) throw new Error('SFI_RETURN_PLAN_READ_FAILED:' + latest.error.message);
  const latestPayload = latest.data ? row(latest.data.payload) : {};
  const latestTaskId = text(latestPayload.taskId);
  const latestPlan = row(latestPayload.plan);
  const latestCapability = row(latestPlan.capabilityResolution);
  const alreadyAiResolved = text(latestCapability.contract) === SFI_UNIVERSAL_RETURN_CAPABILITY_CONTRACT;
  if (!latest.error && latestTaskId && latestTaskId === (context.taskId ?? null) && alreadyAiResolved) {
    context.metadata = { ...context.metadata, returnPlan: latestPlan };
    return;
  }

  const basePlan = returnPlan(context);
  let plan: Row = basePlan;
  if (basePlan.acquisitionState === 'CAPABILITY_RESOLUTION_REQUIRED') {
    const capability = await resolveUniversalReturnCapability(basePlan, context);
    plan = {
      ...basePlan,
      acquisitionState: capability.decision,
      responsibility: capability.humanInputRequired ? 'ROOT_OR_AUTHORIZED_OPERATOR' : 'SFI',
      humanInputRequired: capability.humanInputRequired,
      requiredHumanInput: capability.requiredHumanInput,
      capabilityResolution: capability,
      resolvedAt: new Date().toISOString(),
      next: capability.decision === 'SFI_CAN_ACQUIRE'
        ? `Acquire the observation through ${capability.capabilityId}, persist an evidence-linked RETURN, then CONTRAST.`
        : 'Obtain only the minimum source/access/observation listed in requiredHumanInput, persist an evidence-linked RETURN, then CONTRAST.',
    };
  }
  context.metadata = { ...context.metadata, returnPlan: plan };
  const supersededEventId = latest.data ? text(latest.data.event_id) : null;
  const recordedReturnPlan = await appendEpistemicEvent({
    eventName: SFI_UNIVERSAL_RETURN_PLAN_RECORDED,
    epistemicClass: 'derived',
    confidence: 1,
    occurredAt: new Date().toISOString(),
    source: { sourceId: source, sourceType: 'ai_governed_return_requirement_resolver' },
    logbookId: context.logbookId,
    lineage: [context.cycleId, supersededEventId].filter((value): value is string => Boolean(value)),
    payload: {
      cycleId: context.cycleId,
      taskId: context.taskId ?? null,
      plan,
      supersedesReturnPlanEventId: supersededEventId,
      canonicalPromotionAllowed: false,
      epistemicBoundary: 'AI capability resolution allocates execution responsibility only. It cannot create RETURN, evidence acceptance, CONTRAST, closure, learning or canon.',
    },
  });
  if (!recordedReturnPlan.ok || !recordedReturnPlan.data || typeof recordedReturnPlan.data.event_id !== 'string') {
    throw new Error('SFI_RETURN_PLAN_WRITE_FAILED:' + (recordedReturnPlan.ok ? 'MISSING_RECEIPT' : recordedReturnPlan.error));
  }
}

export async function executeCognitiveCycle(
  context: KernelContext,
  options: CognitiveCycleOptions = {},
): Promise<CognitiveCycleResult> {
  const originalInvocationMetadata={...context.metadata};
  const source = options.continuationSource ?? 'sfi_cognitive_runtime';
  const checkpoint = await readLatestUnfinalizedCheckpoint(context);
  let currentContext = checkpoint ? mergeCheckpointContext(context, checkpoint.context) : context;
  currentContext = await ensureCognitiveSpineContext(currentContext, source);
  const executedAgents: string[] = checkpoint ? [...checkpoint.executedAgents] : [];
  const processedAgents = new Set<string>(checkpoint?.processedAgents ?? []);

  const restoredGraph = taskGraphFromContext(currentContext);
  if (checkpoint?.completed && (!restoredGraph || unresolvedRequiredCapabilityCount(restoredGraph) === 0)) {
    const missingAgents = plannedAgents(currentContext).filter((agentId) => !executedAgents.includes(agentId));
    await persistReturnPlan(currentContext, source);
    return { context: currentContext, executedAgents, missingAgents, completed: missingAgents.length === 0 && executedAgents.includes('meta_orchestrator') };
  }

  if (restoredGraph && unresolvedRequiredCapabilityCount(restoredGraph) > 0) {
    const resumed = await resumeWaitingAdaptiveCapabilities({ context: currentContext });
    currentContext = resumed.context;
    for (const capabilityId of resumed.executedCapabilityIds) {
      if (!executedAgents.includes(capabilityId)) executedAgents.push(capabilityId);
    }
  }

  const queue: string[] = processedAgents.has('meta_orchestrator')
    ? stringList(currentContext.metadata?.cognitivePlan && typeof currentContext.metadata.cognitivePlan === 'object'
        ? (currentContext.metadata.cognitivePlan as Record<string, unknown>).executionOrder
        : null)
    : ['meta_orchestrator'];
  let processedThisInvocation = 0;
  const continuationConfig = row(row(currentContext.metadata?.caseContext).durableContinuation);
  const configuredBudget = Number(continuationConfig.maxAgentsPerInvocation);
  const defaultBudget = Number.isFinite(configuredBudget) && configuredBudget > 0 ? configuredBudget : 25;
  const maxAgents = Math.max(1, Math.min(25, options.maxAgentsPerInvocation ?? defaultBudget));

  while (queue.length > 0 && processedThisInvocation < maxAgents) {
    const agentId = queue.shift()!;
    if (processedAgents.has(agentId)) continue;

    let graph = taskGraphFromContext(currentContext);
    let graphNode = graph ? activeTaskGraphNodeForCapability(graph, agentId) : null;
    if (graph && graphNode?.state === 'PLANNED') {
      if (!startPlannedTaskGraphNode(graph, graphNode.nodeId)) {
        currentContext = contextWithTaskGraph(currentContext, graph);
        break;
      }
      currentContext = contextWithTaskGraph(currentContext, graph);
    }

    currentContext=restorePlannedAcceptanceContext(currentContext,originalInvocationMetadata);
    processedAgents.add(agentId);
    processedThisInvocation += 1;
    const beforeAgent = signalSnapshot(currentContext);
    const result = await runCognitiveAgent(agentId, currentContext);
    currentContext = result.context;
    if (result.executed && !executedAgents.includes(agentId)) executedAgents.push(agentId);

    graph = taskGraphFromContext(currentContext);
    graphNode = graph ? activeTaskGraphNodeForCapability(graph, agentId) : null;
    if (graph && graphNode) {
      if (graphNode.state === 'PLANNED') {
        if (!startPlannedTaskGraphNode(graph, graphNode.nodeId)) {
          currentContext = contextWithTaskGraph(currentContext, graph);
          break;
        }
      }
      if (graphNode.state === 'RUNNING') {
        finishRunningTaskGraphNode({
          graph,
          nodeId: graphNode.nodeId,
          before: beforeAgent,
          after: currentContext,
          executed: result.executed,
        });
      }
      currentContext = contextWithTaskGraph(currentContext, graph);

      // STOP is terminal for new trajectory mutation. Finalize the already-started node,
      // then never enter capability negotiation once a bound has stopped the graph.
      if (result.executed && !graph.stop.stopped) {
        const adaptive = await executeAdaptiveCapabilityRequestsForNode({
          context: currentContext,
          parentNodeId: graphNode.nodeId,
          parentCapabilityId: agentId,
        });
        currentContext = adaptive.context;
        graph = adaptive.graph;
        for (const capabilityId of adaptive.executedCapabilityIds) {
          if (!executedAgents.includes(capabilityId)) executedAgents.push(capabilityId);
        }
      }
    }

    const executionOrder = currentContext.metadata?.cognitivePlan?.executionOrder;
    if (Array.isArray(executionOrder)) {
      for (const nextAgent of executionOrder) {
        if (typeof nextAgent === 'string' && !processedAgents.has(nextAgent) && !queue.includes(nextAgent)) queue.push(nextAgent);
      }
    }

    const requiredNow = plannedAgents(currentContext);
    const missingNow = requiredNow.filter((id) => !executedAgents.includes(id));
    await persistCheckpoint({
      context: currentContext,
      processedAgents: [...processedAgents],
      executedAgents,
      missingAgents: missingNow,
      completed: false,
      source,
    });

    const currentGraph = taskGraphFromContext(currentContext);
    if (currentGraph?.stop.stopped) break;
  }

  const requiredAgents = plannedAgents(currentContext);
  const missingAgents = requiredAgents.filter((agentId) => !executedAgents.includes(agentId));
  const metaExecuted = executedAgents.includes('meta_orchestrator');
  const queueExhausted = queue.length === 0;
  const graph = taskGraphFromContext(currentContext);
  const unresolvedAdaptive = graph ? unresolvedRequiredCapabilityCount(graph) : 0;
  const completed = metaExecuted && missingAgents.length === 0 && queueExhausted && unresolvedAdaptive === 0 && !graph?.stop.stopped;
  const paused = !completed && !queueExhausted && processedThisInvocation >= maxAgents;

  if (completed) {
    currentContext.metadata = { ...currentContext.metadata, returnPlan: returnPlan(currentContext) };
  }

  if (graph) {
    if (completed) {
      const stop = evaluateAdaptiveStopInvariant({
        informationChanged: false,
        stateChanged: false,
        unresolvedRequiredCapabilities: 0,
      });
      if (stop.stop && stop.reason) markAdaptiveStop(graph, stop.reason);
      graph.status = 'completed';
    } else if (graph.stop.stopped) {
      graph.status = 'stopped';
    } else if (unresolvedAdaptive > 0) {
      graph.status = 'waiting';
    } else if (paused) {
      graph.status = 'paused';
    } else {
      graph.status = 'degraded';
    }
    currentContext = contextWithTaskGraph(currentContext, graph);
  }

  currentContext.metadata = {
    ...currentContext.metadata,
    taskGraphExecution: {
      status: completed ? 'completed' : graph?.stop.stopped ? 'stopped' : unresolvedAdaptive > 0 ? 'waiting' : paused ? 'paused' : 'degraded',
      executedAgents,
      missingAgents,
      processedAgents: [...processedAgents],
      unresolvedAdaptiveCapabilities: unresolvedAdaptive,
      invocationBudget: graph?.invocationBudget ?? null,
      checkpointed: true,
      completedAt: completed ? new Date().toISOString() : null,
    },
    cognitiveCycle: {
      completed,
      paused,
      executedAgents,
      missingAgents,
      processedAgents: [...processedAgents],
      unresolvedAdaptiveCapabilities: unresolvedAdaptive,
      finishedAt: new Date().toISOString(),
    },
  };

  await persistCheckpoint({
    context: currentContext,
    processedAgents: [...processedAgents],
    executedAgents,
    missingAgents,
    completed,
    source,
  });
  if (completed) await persistReturnPlan(currentContext, source);

  return { context: currentContext, executedAgents, missingAgents, completed };
}