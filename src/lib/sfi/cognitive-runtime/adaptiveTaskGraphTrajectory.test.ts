import assert from 'node:assert/strict';
import { test } from 'node:test';

import { requestCognitiveCapability } from './capabilityRuntime';
import type { SfiCapabilityRequest } from './capabilityBroker';
import {
  activeTaskGraphNodeForCapability,
  contextWithTaskGraph,
  executeAdaptiveCapabilityRequestsForNode,
  transitionTaskGraphNode,
  validateTaskGraphStructure,
} from './adaptiveTaskGraphRuntime';
import { buildTaskGraph } from './taskGraphBuilder';
import type { CognitiveTaskPlan } from './agents/metaOrchestrator';
import type { KernelContext } from './kernelContext';

function context(overrides: Partial<KernelContext> = {}): KernelContext {
  return {
    cycleId: 'trajectory-adaptive',
    logbookId: 'logbook-adaptive',
    taskId: 'task-adaptive',
    currentEvent: 'SFI_TASK_CREATED',
    evidence: [],
    hypotheses: [],
    contradictions: [],
    simulations: [],
    predictions: [],
    risks: [],
    opportunities: [],
    metadata: {},
    ...overrides,
  };
}

function plan(): CognitiveTaskPlan {
  return {
    taskId: 'task-adaptive',
    requiredAgents: [],
    executionOrder: ['meta_orchestrator'],
    missingInputs: [],
    readiness: 1,
    selectionMode: 'auto',
    selectionReasons: {},
  };
}

function request(requestedCapabilityId = 'risk_agent'): SfiCapabilityRequest {
  return {
    requestId: 'adaptive-trajectory-request',
    trajectoryId: 'trajectory-adaptive',
    parentStepId: null,
    requestedByCapabilityId: 'meta_orchestrator',
    requestedCapabilityId,
    reason: 'A bounded capability is required by the active task trajectory.',
    requiredInputs: [],
    availableEvidenceRefs: [],
    requestedOutputs: ['RECOMMENDATION'],
    urgency: 'NORMAL',
    requestedAt: '2026-09-06T15:10:00.000Z',
  };
}

function graphContext() {
  const graph = buildTaskGraph(plan());
  const root = activeTaskGraphNodeForCapability(graph, 'meta_orchestrator');
  assert.ok(root);
  transitionTaskGraphNode(graph, root.nodeId, 'ADMITTED');
  transitionTaskGraphNode(graph, root.nodeId, 'RUNNING');
  graph.invocationBudget.used = 1;
  graph.invocationBudget.remaining = graph.invocationBudget.max - 1;
  transitionTaskGraphNode(graph, root.nodeId, 'COMPLETED');
  return { graph, root, ctx: contextWithTaskGraph(context(), graph) };
}

function runtimeExecutor() {
  let eventCounter = 0;
  return async (input: Parameters<typeof requestCognitiveCapability>[0]) => requestCognitiveCapability(input, {
    readHistory: async () => [],
    appendEvent: async () => ({ ok: true as const, eventId: `trajectory-event-${++eventCounter}` }),
    executeAgent: async (agentId, ctx) => ({
      agentId,
      executed: true,
      context: ctx,
      executedAt: '2026-09-06T15:11:00.000Z',
    }),
  });
}

test('generated capability node retains its generation trajectory and validator rejects its absence', async () => {
  const { ctx, root } = graphContext();
  const req = request();
  const result = await executeAdaptiveCapabilityRequestsForNode({
    context: { ...ctx, metadata: { ...ctx.metadata, capabilityRequests: [req] } },
    parentNodeId: root.nodeId,
    parentCapabilityId: 'meta_orchestrator',
    requestCapability: runtimeExecutor(),
  });

  const child = result.graph.nodes.find((node) => node.requestId === req.requestId);
  assert.ok(child);
  assert.equal(child.trajectoryId, req.trajectoryId);
  assert.equal(child.parentNodeId, root.nodeId);
  assert.deepEqual(child.ancestorNodeIds, [root.nodeId]);
  assert.deepEqual(validateTaskGraphStructure(result.graph), []);

  child.trajectoryId = null;
  assert.ok(validateTaskGraphStructure(result.graph).includes(
    `CAPABILITY_GENERATION_TRAJECTORY_MISSING:${child.nodeId}`,
  ));
});

test('capability waiting for evidence still retains its generation trajectory', async () => {
  const { ctx, root } = graphContext();
  const req = request('reality_calibration');
  const result = await executeAdaptiveCapabilityRequestsForNode({
    context: { ...ctx, metadata: { ...ctx.metadata, capabilityRequests: [req] } },
    parentNodeId: root.nodeId,
    parentCapabilityId: 'meta_orchestrator',
    requestCapability: runtimeExecutor(),
  });

  const waiting = result.graph.nodes.find((node) => node.requestId === req.requestId);
  assert.ok(waiting);
  assert.equal(waiting.state, 'WAITING_EVIDENCE');
  assert.equal(waiting.trajectoryId, req.trajectoryId);
  assert.deepEqual(validateTaskGraphStructure(result.graph), []);
});
