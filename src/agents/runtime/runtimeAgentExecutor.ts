import { prepareAgentContinuity, type ContinuityReaderWriter, type AgentContinuity } from './agentContinuity';
import type { KernelContext } from './kernelContext';
import { captureAcceptanceInput } from './executionAcceptanceInput';
import { agentLlmAugmentationAllowed } from './llmAugmentationPolicy';
import { executeRegisteredAgent } from './agentExecutionMap';
import { emitGovernedProposalsFromAgentInsight } from './governedProposalEmitter';
import { recordAgentExecutionEvent, type PersistedEvent } from './eventPersistence';
import { augmentAgentWithLlm } from '@/integrations/ai/agentLlmClient';
import { evaluateAgentAiGovernance, SFI_AI_GOVERNANCE_POLICY } from '@/root/governance/aiGovernancePolicy';
import {
  observeRuntimeModelTelemetry,
  reserveRuntimeModelCall,
  runtimeControlSnapshot,
  runtimeExecutionPreflight,
} from './runtimeStopControls';

export interface AgentExecutionResult {
  agentId: string;
  executed: boolean;
  context: KernelContext;
  executedAt: string;
  receipt?: { eventId: string; eventName: string; occurredAt: string; acknowledgement: 'PERSISTED' } | null;
}

export type RuntimeAgentExecutorDependencies = {
  nowMs?: () => number;
  executeAgent?: typeof executeRegisteredAgent;
  augmentAgentWithLlm?: typeof augmentAgentWithLlm;
  emitGovernedProposals?: typeof emitGovernedProposalsFromAgentInsight;
  continuityStore?: ContinuityReaderWriter;
  readFounderAnswers?: typeof import("./agentQuestionResponse").readVerifiedFounderAnswers;
  recordExecutionEvent?: (agentId: string, eventType: string, payload: unknown, continuity?: AgentContinuity) => Promise<PersistedEvent | void>;
};

function row(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function preserveRuntimeModelCallIdentity(context: KernelContext, callId: string | null) {
  if (!callId) return context;
  const llmRuntime = row(context.metadata?.llmRuntime);
  context.metadata = {
    ...context.metadata,
    llmRuntime: {
      ...llmRuntime,
      runtimeModelCallId: typeof llmRuntime.runtimeModelCallId === 'string' ? llmRuntime.runtimeModelCallId : callId,
      runtimeModelCallAccounting: llmRuntime.runtimeModelCallAccounting ?? 'PENDING',
      runtimeModelCallUsageDisposition: llmRuntime.runtimeModelCallUsageDisposition ?? null,
      runtimeModelCallAccountedId: llmRuntime.runtimeModelCallAccountedId ?? null,
    },
  };
  return context;
}

function compactExecutionMetadata(agentId: string, context: KernelContext) {
  const metadata = context.metadata ?? {};
  const insights = metadata.agentInsights && typeof metadata.agentInsights === 'object'
    ? metadata.agentInsights as Record<string, unknown>
    : {};
  const selectedInsightRaw = insights[agentId] && typeof insights[agentId] === 'object'
    ? insights[agentId]
    : null;
  // Do not retain raw provider transcript or private reasoning in a receipt.
  const insightRow=row(selectedInsightRaw);
  const {raw: _raw, ...structuredInsight}=insightRow;
  const selectedInsight=selectedInsightRaw?structuredInsight:null;
  const keys = [
    'executionId',
    'missionId',
    'executionContractVersion',
    'executionRequestSource',
    'capabilityBroker',
    'capabilityGrant',
    'actorId',
    'tenantId',
    'manualRootExecution',
    'objectKey',
    'objectHash',
    'signalType',
    'declaredFunction',
    'objective',
    'question',
    'targets',
    'anchors',
    'executionRequest',
    'contextCoverage',
    'epistemicBoundary',
    'materialEvidenceResolution',
    'governedProposalEmitter',
    'worldSnapshotId',
    'methods',
    'openCycleIds',
    'ctSnapshotId',
    'ctSnapshotHash',
    'ctSnapshotConsumed',
  ];
  const refs: Record<string, unknown> = {};
  for (const key of keys) {
    if (metadata[key] !== undefined) refs[key] = metadata[key];
  }
  // The orchestrator's actual deterministic deliverable must survive receipt
  // persistence. Keep only bounded planning identifiers; this is not dispatch.
  if(agentId==='meta_orchestrator'&&metadata.cognitivePlan){
    const plan=row(metadata.cognitivePlan);
    const boundedStrings=(value:unknown)=>Array.isArray(value)?value.filter((entry):entry is string=>typeof entry==='string').slice(0,32).map(entry=>entry.slice(0,200)):[];
    refs.cognitivePlan={executionOrder:boundedStrings(plan.executionOrder),missingInputs:boundedStrings(plan.missingInputs),selectionMode:plan.selectionMode,classification:'DERIVED_OPERATIONAL_PLAN_NOT_DISPATCHED'};
  }
  // Persist a bounded, numeric C07 outcome alongside the canonical receipt.
  // Never place private source bodies, URLs or full case claims in this global
  // compact ledger; the ROOT job-detail route enforces owner authorization.
  const caseSource = metadata.caseSourceInventory && typeof metadata.caseSourceInventory === 'object'
    ? metadata.caseSourceInventory as Record<string, unknown> : null;
  const hunter = metadata.evidenceHunter && typeof metadata.evidenceHunter === 'object'
    ? metadata.evidenceHunter as Record<string, unknown> : null;
  const bounded = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1_000, Math.trunc(value))) : null;
  if (caseSource) {
    refs.caseSourceInventory = {
      persistedObjectsRead: bounded(caseSource.persistedObjectsRead),
      sourcePointers: bounded(caseSource.sourcePointers),
      hypothesesDeclared: bounded(caseSource.hypothesesDeclared),
      unresolvedQuestions: bounded(caseSource.unresolvedQuestions),
      rawSourceContentsObserved: bounded(caseSource.rawSourceContentsObserved),
      sourceItemsFetched: bounded(caseSource.sourceItemsFetched),
      classification: 'REFERENCE_ONLY_UNVERIFIED',
    };
  }
  if (hunter) {
    refs.evidenceHunterSummary = {
      missingEvidenceDetected: bounded(hunter.missingEvidenceDetected),
      structuredMissingDetected: bounded(hunter.structuredMissingDetected),
      hypothesesChecked: bounded(hunter.hypothesesChecked),
      materialEvidenceResolved: bounded(hunter.materialEvidenceResolved),
      externalSourceClaimsAvailable: bounded(hunter.externalSourceClaimsAvailable),
      reuseStatus: typeof hunter.reuseStatus === 'string' ? hunter.reuseStatus.slice(0,90) : null,
    };
  }
  return {
    refs,
    aiGovernance: metadata.aiGovernance ?? null,
    llmRuntime: metadata.llmRuntime ?? null,
    runtimeControls: runtimeControlSnapshot(context),
    agentInsight: selectedInsight,
    governedProposalEmitter: metadata.governedProposalEmitter ?? null,
    metadataKeyCount: Object.keys(metadata).length,
    storagePolicy: 'COMPACT_TRACE',
  };
}

export async function runCognitiveAgent(
  agentId: string,
  context: KernelContext,
  dependencies: RuntimeAgentExecutorDependencies = {},
): Promise<AgentExecutionResult> {
  const nowMs = dependencies.nowMs ?? Date.now;
  const executeAgent = dependencies.executeAgent ?? executeRegisteredAgent;
  const augment = dependencies.augmentAgentWithLlm ?? augmentAgentWithLlm;
  const emitProposals = dependencies.emitGovernedProposals ?? emitGovernedProposalsFromAgentInsight;
  const recordExecution = dependencies.recordExecutionEvent ?? recordAgentExecutionEvent;
  const invocationStartedAt=nowMs();
  const continuity=await prepareAgentContinuity(agentId,context,invocationStartedAt,dependencies.continuityStore);
  // Never carry another agent's answer bodies into this invocation.
  context.metadata={...context.metadata,agentFounderResponses:null};
  if(continuity){
    context.metadata={...context.metadata,executionId:continuity.executionId,agentContinuity:continuity};
    if(continuity.scopeKind==='INSTITUTIONAL_SYSTEM'&&(!dependencies.continuityStore||dependencies.readFounderAnswers)){
      try {const {readVerifiedFounderAnswers}=await import('./agentQuestionResponse'); const answers=await (dependencies.readFounderAnswers??readVerifiedFounderAnswers)({identity:continuity.identity,cutoff:continuity.sourceCutoff,limit:3});
        context.metadata.agentFounderResponses={agentId,identity:continuity.identity,status:'VERIFIED_DECLARATIONS_AVAILABLE',answers:answers.map(a=>({...a,answer:a.answer.slice(0,500)}))};
      }catch{context.metadata.agentFounderResponses={agentId,identity:continuity.identity,status:'READ_UNAVAILABLE',answers:[]};}
    }
  }
  const acceptanceInput=captureAcceptanceInput(context,nowMs(),agentId);
  const beforeEvidence = context.evidence.length;
  const beforeMetadataKeys = Object.keys(context.metadata ?? {}).length;
  let updatedContext: KernelContext = context;
  let executed = false;
  let deterministicError: string | null = null;
  let llmError: string | null = null;
  let proposalEmitterError: string | null = null;
  const governance = evaluateAgentAiGovernance(agentId, context);
  const runtimePreflight = runtimeExecutionPreflight(context, agentId, nowMs());

  if (!runtimePreflight.allowed) {
    deterministicError = `RUNTIME_EXECUTION_BLOCKED:${runtimePreflight.reason}`;
  } else if (governance.disposition !== 'BLOCK') {
    try {
      updatedContext = executeAgent(agentId, context);
      executed = Boolean(updatedContext);
    } catch (error) {
      deterministicError = error instanceof Error ? error.message : String(error);
      updatedContext = context;
      executed = false;
    }
  } else {
    deterministicError = `AI_GOVERNANCE_BLOCK:${governance.reasons.join(',')}`;
  }

  updatedContext.metadata = {
    ...updatedContext.metadata,
    aiGovernance: {
      policyId: SFI_AI_GOVERNANCE_POLICY.id,
      managementSystem: SFI_AI_GOVERNANCE_POLICY.managementSystem,
      riskGuidance: SFI_AI_GOVERNANCE_POLICY.riskGuidance,
      euTransparencyBaseline: SFI_AI_GOVERNANCE_POLICY.euTransparencyBaseline,
      lastAgentId: agentId,
      disposition: governance.disposition,
      risk: governance.risk,
      reasons: governance.reasons,
      evaluatedAt: new Date().toISOString(),
    },
  };

  const llmRequested = executed && agentLlmAugmentationAllowed(agentId, updatedContext.metadata);
  if (llmRequested) {
    const reservation = reserveRuntimeModelCall(updatedContext, agentId, nowMs());
    if (!reservation.allowed) {
      llmError = `RUNTIME_MODEL_CALL_BLOCKED:${reservation.reason}`;
      updatedContext.metadata = {
        ...updatedContext.metadata,
        llmRuntime: {
          ...row(updatedContext.metadata?.llmRuntime),
          lastAgentId: agentId,
          lastStatus: 'BLOCKED',
          lastError: llmError,
          updatedAt: new Date().toISOString(),
        },
      };
    } else {
      const reservedCallId = typeof row(updatedContext.metadata?.llmRuntime).runtimeModelCallId === 'string'
        ? String(row(updatedContext.metadata?.llmRuntime).runtimeModelCallId)
        : null;
      const preModelAgentInsights = updatedContext.metadata?.agentInsights;
      try {
        updatedContext = await augment(agentId, updatedContext);
        preserveRuntimeModelCallIdentity(updatedContext, reservedCallId);
        const postModelPreflight = runtimeExecutionPreflight(updatedContext, agentId, nowMs());
        if (!postModelPreflight.allowed) {
          llmError = `RUNTIME_MODEL_RESULT_REJECTED:${postModelPreflight.reason}`;
          updatedContext.metadata = {
            ...updatedContext.metadata,
            agentInsights: preModelAgentInsights,
          };
          const observed = observeRuntimeModelTelemetry(updatedContext, agentId);
          if (!postModelPreflight.reason && observed.stopped) llmError = `RUNTIME_MODEL_TELEMETRY_STOP:${observed.reason}`;
        } else {
          const observed = observeRuntimeModelTelemetry(updatedContext, agentId);
          if (observed.stopped) llmError = `RUNTIME_MODEL_TELEMETRY_STOP:${observed.reason}`;
        }
      } catch (error) {
        llmError = error instanceof Error ? error.message : String(error);
        preserveRuntimeModelCallIdentity(updatedContext, reservedCallId);
        const failurePreflight = runtimeExecutionPreflight(updatedContext, agentId, nowMs());
        updatedContext.metadata = {
          ...updatedContext.metadata,
          llmRuntime: {
            ...row(updatedContext.metadata?.llmRuntime),
            lastAgentId: agentId,
            lastStatus: 'FAILED',
            lastError: llmError,
            updatedAt: new Date().toISOString(),
          },
        };
        const observed = observeRuntimeModelTelemetry(updatedContext, agentId);
        if (failurePreflight.allowed && observed.stopped) llmError = `RUNTIME_MODEL_TELEMETRY_STOP:${observed.reason}`;
      }
    }
  }

  if (llmRequested && !llmError) {
    try {
      updatedContext = await emitProposals(agentId, updatedContext);
    } catch (error) {
      proposalEmitterError = error instanceof Error ? error.message : String(error);
      updatedContext.metadata = {
        ...updatedContext.metadata,
        governedProposalEmitter: {
          ...(updatedContext.metadata?.governedProposalEmitter && typeof updatedContext.metadata.governedProposalEmitter === 'object'
            ? updatedContext.metadata.governedProposalEmitter as Record<string, unknown>
            : {}),
          agentId,
          persisted: [],
          skipped: true,
          reason: 'PROPOSAL_EMITTER_FAILED',
          error: proposalEmitterError,
          authorityBoundary: 'AGENT_EXECUTION_REMAINS_VALID; FAILED_PROPOSAL_PERSISTENCE_NEVER_AUTHORIZES_ACTION',
        },
      };
    }
  }

  const afterEvidence = updatedContext.evidence.length;
  const afterMetadataKeys = Object.keys(updatedContext.metadata ?? {}).length;
  const agentInsights = updatedContext.metadata?.agentInsights && typeof updatedContext.metadata.agentInsights === 'object'
    ? updatedContext.metadata.agentInsights as Record<string, unknown>
    : {};
  const insight = agentInsights[agentId] && typeof agentInsights[agentId] === 'object'
    ? agentInsights[agentId] as Record<string, unknown>
    : null;
  const metadata = updatedContext.metadata ?? {};
  const executionRequest = metadata.executionRequest && typeof metadata.executionRequest === 'object'
    ? metadata.executionRequest as Record<string, unknown>
    : null;

  const currentInsight=Boolean(continuity&&llmRequested&&!llmError&&insight?.status==='COMPLETE'&&insight.agentId===agentId&&typeof insight.generatedAt==='string'&&Date.parse(insight.generatedAt)>=invocationStartedAt);
  const boundedOutput=(v:unknown,keys:string[])=>{const r=row(v);return keys.every(k=>typeof r[k]==='string'&&String(r[k]).trim()&&String(r[k]).length<=500)?Object.fromEntries(keys.map(k=>[k,String(r[k]).trim()])):null;};
  const rawQuestion=currentInsight?boundedOutput(insight?.curiosityQuestion,['question','purpose','uncertainty']):null;
  const questionRefs=row(insight?.curiosityQuestion).evidenceRefs;
  const actualEvidence=new Set(updatedContext.evidence.map(e=>e.id));
  const question=rawQuestion&&Array.isArray(questionRefs)&&questionRefs.length<=8&&questionRefs.every(k=>typeof k==='string'&&actualEvidence.has(k))?{...rawQuestion,evidenceRefs:questionRefs}:null;
  const styleRevision=currentInsight?boundedOutput(insight?.proposedPersonalityRevision,['style','reason','scope']):null;
  const durableReceipt = await recordExecution(
    agentId,
    executed ? 'SFI_AGENT_EXECUTED' : 'SFI_AGENT_SKIPPED',
    {
      executionId: continuity?.executionId ?? metadata.executionId ?? null,
      executionContractVersion: metadata.executionContractVersion ?? null,
      requestSource: metadata.executionRequestSource ?? (metadata.manualRootExecution === true ? 'ROOT_MANUAL' : updatedContext.currentEvent),
      requestedBy: acceptanceInput.requestedBy,
      purpose: acceptanceInput.purpose,
      acceptanceInput,
      journal:{contract:'SFI-AGENT-OPERATIONAL-JOURNAL-1.0',recordedAt:new Date().toISOString(),
        action:executed?'REGISTERED_EXECUTOR_RAN':'REGISTERED_EXECUTOR_SKIPPED',purposeRef:acceptanceInput.purpose?'acceptanceInput.purpose':null,
        evidenceRef:'acceptanceInput.inputEvidence',outputRef:insight?.summary?'metadata.agentInsight.summary':null,
        alternativesRef:Array.isArray(insight?.rivalCauses)&&insight.rivalCauses.length?'metadata.agentInsight.rivalCauses':null,
        unresolvedRef:Array.isArray(insight?.missingEvidence)&&insight.missingEvidence.length?'metadata.agentInsight.missingEvidence':null,
        reflectionStatus:insight?.summary?'STRUCTURED_INFERENCE_RECORDED':'NOT_RECORDED',
        founderResponseRefs:Array.isArray(row(context.metadata.agentFounderResponses).answers)?(row(context.metadata.agentFounderResponses).answers as unknown[]).map(x=>row(x).eventId).filter(x=>typeof x==='string'):[],
        founderResponseDelivery:'AVAILABLE_IN_SCOPED_CONTEXT_NOT_PROOF_OF_MODEL_COMPREHENSION',
        curiosityQuestion:question,proposedPersonalityRevision:styleRevision,revisionStatus:styleRevision?'NONCANONICAL_SUGGESTION_REQUIRES_REVIEW':'NOT_RECORDED',
        boundary:'OPERATIONAL_SUMMARY_ONLY_NOT_PRIVATE_REASONING_OR_SELF_CERTIFICATION'},
      continuity:continuity??{status:'UNSCOPED_ROLE_ONLY',boundary:'NO_DURABLE_IDENTITY_OR_MEMORY_INHERITANCE'},
      anchors: executionRequest?.anchors ?? metadata.anchors ?? [],
      targets: executionRequest?.targets ?? metadata.targets ?? [],
      requestedOutputs: Array.isArray(executionRequest?.requestedOutputs) ? executionRequest.requestedOutputs : null,
      governanceContext: executionRequest?.governanceContext ?? null,
      epistemicBoundary: metadata.epistemicBoundary ?? null,
      logbookId: updatedContext.logbookId,
      cycleId: updatedContext.cycleId,
      currentEvent: updatedContext.currentEvent,
      evidenceBefore: beforeEvidence,
      evidenceAfter: afterEvidence,
      metadataBefore: beforeMetadataKeys,
      metadataAfter: afterMetadataKeys,
      deterministicError,
      aiGovernance: governance,
      aiGovernancePolicyId: SFI_AI_GOVERNANCE_POLICY.id,
      llmAugmentationRequested: llmRequested,
      llmAugmentationStatus: insight?.status ?? (llmError ? 'FAILED' : llmRequested ? 'NOT_AVAILABLE' : 'NOT_REQUESTED'),
      llmProvider: insight?.provider ?? null,
      llmModel: insight?.model ?? null,
      llmError,
      proposalEmitterError,
      governedProposalEmitter: metadata.governedProposalEmitter ?? null,
      runtimeControls: runtimeControlSnapshot(updatedContext),
      metadata: compactExecutionMetadata(agentId, updatedContext),
    },
    continuity??undefined,
  );

  if(continuity&&durableReceipt?.id!==continuity.receiptEventId)throw new Error('SFI_AGENT_CONTINUITY_TERMINAL_RECEIPT_MISSING');
  return {
    agentId,
    executed,
    context: updatedContext,
    executedAt: new Date().toISOString(),
    receipt: durableReceipt && typeof durableReceipt.id === 'string'
      ? { eventId: durableReceipt.id, eventName: durableReceipt.eventType,
          occurredAt: durableReceipt.createdAt, acknowledgement: 'PERSISTED' as const }
      : null,
  };
}