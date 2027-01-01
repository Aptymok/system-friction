import test from 'node:test';
import assert from 'node:assert/strict';
import { GET as rootResourceMetadata } from '../../app/.well-known/oauth-protected-resource/route';
import { GET as authenticatedResourceMetadata } from '../../app/.well-known/oauth-protected-resource/api/mcp/authenticated/route';

test('OAuth discovery paths identify the same canonical MCP resource on every deployment alias', async () => {
  for (const origin of ['https://www.systemfriction.org', 'https://system-friction.vercel.app']) {
    const root = await Reflect.apply(rootResourceMetadata, undefined, [new Request(`${origin}/.well-known/oauth-protected-resource`)]);
    const specific = await Reflect.apply(authenticatedResourceMetadata, undefined, [new Request(`${origin}/.well-known/oauth-protected-resource/api/mcp/authenticated`)]);
    assert.equal(root.status, 200);
    assert.equal(specific.status, 200);
    const expected = await root.json();
    const actual = await specific.json();
    assert.equal(actual.resource, `${origin}/api/mcp/authenticated`, 'OAuth resource must match the explicitly supported origin');
    assert.deepEqual(actual, expected, 'path discovery must not advertise an audience rejected by the canonical issuer');
  }
});

import {
  SFI_AUTHENTICATED_MACHINE_ADAPTER_CONTRACT,
  SFI_AUTHENTICATED_MACHINE_TOOLS,
  SFI_MACHINE_AUTHORIZATION_DENIED,
  SFI_MACHINE_AUTHORIZATION_RESERVED,
  SFI_MACHINE_EXECUTION_OBSERVED,
  dispatchAuthenticatedMachineRequest,
  type SfiAuthenticatedMachineDependencies,
  type SfiAuthenticatedMachineEventInput,
  type SfiAuthenticatedMachinePrincipal,
} from './authenticatedGovernedMachineAdapter';
import type { SfiCapabilityHistoryEntry, SfiCapabilityRequest } from '../../agents/runtime/capabilityBroker';
import type { SfiPublicCapabilityGrant } from '../../agents/runtime/capabilityGrant';
import {
  SFI_AUTHENTICATED_GATEWAY_TOOL_NAME,
  requiredScopeForAuthenticatedGatewayInvocation,
  authenticatedGatewayCatalog,
  buildAuthenticatedGatewayRequest,
  readGatewayOperation,
  SFI_AUTHENTICATED_MCP_SCOPES,
} from './authenticatedGatewayProjection';

const NOW = new Date('2026-09-07T01:00:00.000Z');

function principal(overrides: Partial<SfiAuthenticatedMachinePrincipal> = {}): SfiAuthenticatedMachinePrincipal {
  return {
    subjectId: 'user-1',
    actorId: 'institutional:user-1',
    clientId: 'client-1',
    tenantId: 'sfi',
    scopes: ['observe', 'execute'],
    authMethod: 'oauth',
    ...overrides,
  };
}

function request(overrides: Partial<SfiCapabilityRequest> = {}): SfiCapabilityRequest {
  return {
    requestId: 'request-1',
    trajectoryId: 'trajectory-1',
    parentStepId: 'step-1',
    requestedByCapabilityId: 'meta_orchestrator',
    requestedCapabilityId: 'risk_agent',
    reason: 'Bounded governed risk analysis is required.',
    requiredInputs: [],
    availableEvidenceRefs: [],
    requestedOutputs: ['RECOMMENDATION'],
    urgency: 'NORMAL',
    requestedAt: NOW.toISOString(),
    ...overrides,
  };
}

function grant(overrides: Partial<SfiPublicCapabilityGrant> = {}): SfiPublicCapabilityGrant {
  return {
    grantId: 'grant-1',
    principal: 'risk_agent',
    trajectoryId: 'trajectory-1',
    stepId: 'step-1',
    capabilityId: 'risk_agent',
    resource: 'trajectory:trajectory-1',
    allowedActions: ['INVOKE_CAPABILITY', 'REQUEST_CHILD_CAPABILITY'],
    authorityCeiling: 'RECOMMEND',
    issuedAt: new Date(NOW.getTime() - 60_000).toISOString(),
    expiresAt: new Date(NOW.getTime() + 300_000).toISOString(),
    confirmationRequired: false,
    sensitivity: 'INTERNAL',
    parentGrantId: null,
    state: 'ACTIVE',
    ...overrides,
  };
}

function admissionHistory(options: {
  grant?: SfiPublicCapabilityGrant;
  request?: SfiCapabilityRequest;
  extra?: SfiCapabilityHistoryEntry[];
} = {}): SfiCapabilityHistoryEntry[] {
  const req = options.request ?? request();
  const issuedGrant = options.grant ?? grant();
  return [
    {
      eventId: 'request-event-1',
      eventName: 'SFI_CAPABILITY_REQUESTED',
      payload: {
        request: req,
        requestHash: 'request-hash-1',
        authorizationAllowed: false,
      },
    },
    {
      eventId: 'admission-event-1',
      eventName: 'SFI_CAPABILITY_ADMITTED',
      payload: {
        requestId: req.requestId,
        requestHash: 'request-hash-1',
        disposition: 'ADMIT',
        executionAllowed: true,
        authorizationAllowedAtIssue: true,
        requestedByCapabilityId: req.requestedByCapabilityId,
        requestedCapabilityId: req.requestedCapabilityId,
        grantContract: 'SFI-CAPABILITY-GRANT-1.0',
        grant: issuedGrant,
      },
    },
    ...(options.extra ?? []),
  ];
}

function call(overrides: Record<string, unknown> = {}) {
  const base = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: {
      name: 'invoke_cognitive_capability',
      arguments: {
        authorization: {
          grantId: 'grant-1',
          principal: 'user-1',
          client: 'client-1',
          scope: 'execute',
          resource: 'trajectory:trajectory-1',
          action: 'INVOKE_CAPABILITY',
          capabilityId: 'risk_agent',
          trajectoryId: 'trajectory-1',
          stepId: 'step-1',
          confirmation: true,
          returnExpectation: 'PASSPORT',
        },
        execution: {
          agentId: 'risk_agent',
          purpose: 'Assess bounded risk.',
          anchors: [],
          targets: [],
        },
      },
    },
  };
  const params = base.params as Record<string, any>;
  const overrideParams = (overrides.params ?? {}) as Record<string, any>;
  const overrideArgs = (overrideParams.arguments ?? {}) as Record<string, any>;
  return {
    ...base,
    ...overrides,
    params: {
      ...params,
      ...overrideParams,
      arguments: {
        ...params.arguments,
        ...overrideArgs,
        authorization: {
          ...params.arguments.authorization,
          ...(overrideArgs.authorization ?? {}),
        },
        execution: {
          ...params.arguments.execution,
          ...(overrideArgs.execution ?? {}),
        },
      },
    },
  };
}

function harness(history: SfiCapabilityHistoryEntry[]) {
  const events: SfiAuthenticatedMachineEventInput[] = [];
  let executions = 0;
  const deps: SfiAuthenticatedMachineDependencies = {
    readHistory: async () => history,
    appendEvent: async (event) => {
      events.push(event);
      return { ok: true, eventId: event.eventId ?? `event-${events.length}` };
    },
    executeCognitive: async (execution) => {
      executions += 1;
      assert.equal(execution.agentId, 'risk_agent');
      assert.equal('authorization' in execution, false);
      return {
        status: 200,
        body: { ok: true, execution: { id: 'execution-1', executed: true } },
      };
    },
    now: () => NOW,
  };
  return { deps, events, executions: () => executions };
}

function errorReasons(body: Record<string, any>) {
  return (body.error?.data?.reasons ?? []) as string[];
}

function gatewayCall(operationId: string, body: Record<string, unknown> = {}, pathParams: Record<string, string> = {}) {
  return {
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: SFI_AUTHENTICATED_GATEWAY_TOOL_NAME,
      arguments: { operationId, body, pathParams },
    },
  };
}

test('ACTIVE grant + OAuth principal/client/scope binding executes once through injected canonical owner', async () => {
  const h = harness(admissionHistory());
  const result = await dispatchAuthenticatedMachineRequest(call(), principal(), h.deps);
  assert.equal(result.status, 200);
  assert.equal(h.executions(), 1);
  assert.deepEqual(h.events.map((event) => event.eventName), [SFI_MACHINE_AUTHORIZATION_RESERVED, SFI_MACHINE_EXECUTION_OBSERVED]);
  assert.equal(h.events[0]?.payload.rawNoncePersisted, false);
  assert.equal(h.events[1]?.payload.externalSideEffectExecuted, false);
  const machine = (result.body as any).result.structuredContent.machineAuthorization;
  assert.equal(machine.contract, SFI_AUTHENTICATED_MACHINE_ADAPTER_CONTRACT);
  assert.equal(machine.authorizationAllowed, true);
  assert.equal(machine.authorityExpansionAllowed, false);
});

test('missing grant fails closed and persists denial without executing', async () => {
  const h = harness([]);
  const result = await dispatchAuthenticatedMachineRequest(call(), principal(), h.deps);
  assert.equal(result.status, 403);
  assert.ok(errorReasons(result.body as any).includes('ACTIVE_CAPABILITY_GRANT_REQUIRED'));
  assert.equal(h.executions(), 0);
  assert.equal(h.events[0]?.eventName, SFI_MACHINE_AUTHORIZATION_DENIED);
});

test('OAuth principal, client, scope and institutional tenant are independently fail-closed', async () => {
  for (const [payload, boundPrincipal, reason] of [
    [call({ params: { arguments: { authorization: { principal: 'other-user' } } } }), principal(), 'OAUTH_PRINCIPAL_MISMATCH'],
    [call({ params: { arguments: { authorization: { client: 'other-client' } } } }), principal(), 'OAUTH_CLIENT_MISMATCH'],
    [call(), principal({ scopes: ['observe'] }), 'OAUTH_SCOPE_MISMATCH'],
    [call(), principal({ tenantId: 'user:user-1' }), 'INSTITUTIONAL_TENANT_REQUIRED'],
  ] as const) {
    const h = harness(admissionHistory());
    const result = await dispatchAuthenticatedMachineRequest(payload, boundPrincipal, h.deps);
    assert.equal(result.status, 403);
    assert.ok(errorReasons(result.body as any).includes(reason));
    assert.equal(h.executions(), 0);
  }
});

test('resource, capability, trajectory and step must match the canonical grant lineage', async () => {
  for (const [authorization, execution, reason] of [
    [{ resource: 'trajectory:other' }, {}, 'GRANT_RESOURCE_MISMATCH'],
    [{ capabilityId: 'context_builder' }, {}, 'GRANT_CAPABILITY_MISMATCH'],
    [{}, { agentId: 'context_builder' }, 'EXECUTION_CAPABILITY_MISMATCH'],
    [{ trajectoryId: 'other' }, {}, 'GRANT_TRAJECTORY_MISMATCH'],
    [{ stepId: 'other' }, {}, 'GRANT_STEP_MISMATCH'],
  ] as const) {
    const h = harness(admissionHistory());
    const result = await dispatchAuthenticatedMachineRequest(call({ params: { arguments: { authorization, execution } } }), principal(), h.deps);
    assert.equal(result.status, 403);
    assert.ok(errorReasons(result.body as any).includes(reason));
    assert.equal(h.executions(), 0);
  }
});

test('expired and revoked grants are not ACTIVE', async () => {
  const expired = grant({ expiresAt: NOW.toISOString() });
  const expiredHarness = harness(admissionHistory({ grant: expired }));
  const expiredResult = await dispatchAuthenticatedMachineRequest(call(), principal(), expiredHarness.deps);
  assert.ok(errorReasons(expiredResult.body as any).includes('GRANT_NOT_ACTIVE:EXPIRED'));
  assert.equal(expiredHarness.executions(), 0);

  const revokedHarness = harness(admissionHistory({ extra: [{
    eventId: 'revoked-1',
    eventName: 'SFI_CAPABILITY_GRANT_REVOKED',
    payload: { grantId: 'grant-1', state: 'REVOKED' },
  }] }));
  const revokedResult = await dispatchAuthenticatedMachineRequest(call(), principal(), revokedHarness.deps);
  assert.ok(errorReasons(revokedResult.body as any).includes('GRANT_NOT_ACTIVE:REVOKED'));
  assert.equal(revokedHarness.executions(), 0);
});

test('replay is rejected from existing execution or machine reservation lineage', async () => {
  for (const replayEvent of [
    { eventId: 'machine-reserved', eventName: SFI_MACHINE_AUTHORIZATION_RESERVED, payload: { grantId: 'grant-1' } },
    { eventId: 'agent-executed', eventName: 'SFI_AGENT_EXECUTED', payload: { metadata: { refs: { capabilityGrant: { grantId: 'grant-1' } } } } },
  ]) {
    const h = harness(admissionHistory({ extra: [replayEvent] }));
    const result = await dispatchAuthenticatedMachineRequest(call(), principal(), h.deps);
    assert.equal(result.status, 409);
    assert.ok(errorReasons(result.body as any).includes('GRANT_REPLAY_DETECTED'));
    assert.equal(h.executions(), 0);
  }
});

test('grant authority is revalidated against requester and requested Cognitive Passports', async () => {
  const expanded = grant({ authorityCeiling: 'WRITE_INTERNAL' });
  const h = harness(admissionHistory({ grant: expanded }));
  const result = await dispatchAuthenticatedMachineRequest(call(), principal(), h.deps);
  const reasons = errorReasons(result.body as any);
  assert.ok(reasons.includes('GRANT_EXCEEDS_REQUESTER_PASSPORT_AUTHORITY'));
  assert.ok(reasons.includes('GRANT_EXCEEDS_REQUESTED_PASSPORT_AUTHORITY'));
  assert.equal(h.executions(), 0);
});

test('child grant cannot exceed an ACTIVE parent grant', async () => {
  const child = grant({ parentGrantId: 'parent-grant' });
  const parent = grant({
    grantId: 'parent-grant',
    principal: 'meta_orchestrator',
    capabilityId: 'meta_orchestrator',
    stepId: 'parent-step',
    authorityCeiling: 'READ',
    allowedActions: ['INVOKE_CAPABILITY', 'REQUEST_CHILD_CAPABILITY'],
    parentGrantId: null,
  });
  const history = admissionHistory({ grant: child, extra: [{
    eventId: 'parent-admission',
    eventName: 'SFI_CAPABILITY_ADMITTED',
    payload: {
      disposition: 'ADMIT',
      executionAllowed: true,
      authorizationAllowedAtIssue: true,
      grantContract: 'SFI-CAPABILITY-GRANT-1.0',
      grant: parent,
    },
  }] });
  const h = harness(history);
  const result = await dispatchAuthenticatedMachineRequest(call(), principal(), h.deps);
  assert.ok(errorReasons(result.body as any).includes('CHILD_AUTHORITY_EXPANSION'));
  assert.equal(h.executions(), 0);
});

test('confirmation requirement fails closed until explicitly satisfied', async () => {
  const h = harness(admissionHistory({ grant: grant({ confirmationRequired: true }) }));
  const denied = await dispatchAuthenticatedMachineRequest(call({ params: { arguments: { authorization: { confirmation: false } } } }), principal(), h.deps);
  assert.ok(errorReasons(denied.body as any).includes('UNSATISFIED_GRANT_CONFIRMATION'));
  assert.equal(h.executions(), 0);
});

test('raw nonce and credential-shaped fields are rejected before model/runtime context', async () => {
  const h = harness(admissionHistory());
  const result = await dispatchAuthenticatedMachineRequest(call({
    params: { arguments: { execution: { parameters: { nonce: 'raw-one-time-secret' } } } },
  }), principal(), h.deps);
  assert.ok(errorReasons(result.body as any).includes('SECRET_OR_RAW_NONCE_IN_MACHINE_PAYLOAD'));
  assert.equal(h.executions(), 0);
});

test('model/provider metadata does not influence authority and does not block an otherwise valid grant', async () => {
  const h = harness(admissionHistory());
  const result = await dispatchAuthenticatedMachineRequest(call({
    params: { arguments: { execution: { parameters: { model: 'provider-model-name', reasoning: 'high' } } } },
  }), principal(), h.deps);
  assert.equal(result.status, 200);
  assert.equal(h.executions(), 1);
});

test('reservation persistence failure fails closed before execution', async () => {
  const h = harness(admissionHistory());
  h.deps.appendEvent = async (event) => event.eventName === SFI_MACHINE_AUTHORIZATION_RESERVED
    ? { ok: false, error: 'duplicate_or_store_unavailable' }
    : { ok: true, eventId: 'other' };
  const result = await dispatchAuthenticatedMachineRequest(call(), principal(), h.deps);
  assert.equal(result.status, 409);
  assert.equal(h.executions(), 0);
  assert.equal((result.body as any).error.message, 'GrantReservationFailedClosed');
});


test('authenticated gateway projection resolves bounded scopes without authority expansion', async () => {
  assert.equal(requiredScopeForAuthenticatedGatewayInvocation({ operationId: 'readSfiConsole' }), 'observe');
  assert.equal(requiredScopeForAuthenticatedGatewayInvocation({ operationId: 'operateSfiLab', body: { operation: 'state' } }), 'lab:read');
  assert.equal(requiredScopeForAuthenticatedGatewayInvocation({ operationId: 'operateSfiLab', body: { operation: 'persist' } }), 'lab:write');
  assert.equal(requiredScopeForAuthenticatedGatewayInvocation({ operationId: 'operateSfiLab', body: { operation: 'promote' } }), 'lab:write');
  assert.equal(requiredScopeForAuthenticatedGatewayInvocation({ operationId: 'operateSfiLab', body: { operation: 'run' } }), 'lab:run');
  assert.equal(requiredScopeForAuthenticatedGatewayInvocation({ operationId: 'operateSfiCaseWorkspace', body: { operation: 'list' } }), 'cases:read');
  assert.equal(requiredScopeForAuthenticatedGatewayInvocation({ operationId: 'operateSfiCaseWorkspace', body: { operation: 'transition' } }), 'cases:write');
  assert.equal(requiredScopeForAuthenticatedGatewayInvocation({ operationId: 'decideSfiGovernanceProposal', pathParams: { proposalId: 'proposal-1' } }), 'governance:decide');
  assert.equal(requiredScopeForAuthenticatedGatewayInvocation({ operationId: 'arbitraryUrl' }), null);
});

test('gateway tool delegates only when the OAuth principal already has the operation scope', async () => {
  const h = harness([]);
  let invoked = 0;
  h.deps.invokeGateway = async (invocation) => {
    invoked += 1;
    assert.equal(invocation.operationId, 'readSfiConsole');
    return { status: 200, body: { ok: true, source: 'canonical_gateway' } };
  };
  const result = await dispatchAuthenticatedMachineRequest(gatewayCall('readSfiConsole'), principal(), h.deps);
  assert.equal(result.status, 200);
  assert.equal(invoked, 1);
  const gateway = (result.body as any).result.structuredContent.machineGateway;
  assert.equal(gateway.requiredScope, 'observe');
  assert.equal(gateway.canonicalGatewayReused, true);
  assert.equal(gateway.arbitraryUrlAllowed, false);
  assert.equal(gateway.authorityExpansionAllowed, false);
});

test('project delivery read is discoverable and delegates its exact GET query only with observe scope', async () => {
  const tool = SFI_AUTHENTICATED_MACHINE_TOOLS.find((item) => item.name === SFI_AUTHENTICATED_GATEWAY_TOOL_NAME) as any;
  assert.ok(tool.inputSchema.properties.operationId.enum.includes('readSfiProjectDeliverables'));
  const query = { projectId: 'project-1', limit: 5 };
  const request = buildAuthenticatedGatewayRequest({ operationId: 'readSfiProjectDeliverables', query });
  assert.deepEqual({ method: request.method, path: request.path, scope: request.scope, query: request.query }, {
    method: 'GET', path: '/api/external/v1/result', scope: 'observe', query,
  });
  const h = harness([]);
  const call = { jsonrpc: '2.0', id: 2, method: 'tools/call', params: {
    name: SFI_AUTHENTICATED_GATEWAY_TOOL_NAME,
    arguments: { operationId: 'readSfiProjectDeliverables', query },
  } };
  let delegated = 0;
  h.deps.invokeGateway = async (invocation) => {
    delegated += 1;
    assert.equal(invocation.operationId, 'readSfiProjectDeliverables');
    assert.deepEqual(invocation.query, query);
    return { status: 200, body: { ok: true, projectId: 'project-1', deliverables: [], workIntents: [], deliverableReturns: [] } };
  };
  const denied = await dispatchAuthenticatedMachineRequest(call, principal({ scopes: ['lab:write'] }), h.deps);
  assert.equal(denied.status, 403);
  assert.equal(delegated, 0);
  const allowed = await dispatchAuthenticatedMachineRequest(call, principal({ scopes: ['observe'] }), h.deps);
  assert.equal(allowed.status, 200);
  assert.equal(delegated, 1);
  assert.equal((allowed.body as any).result.structuredContent.machineGateway.requiredScope, 'observe');
  assert.equal((allowed.body as any).result.structuredContent.machineGateway.authorityExpansionAllowed, false);
  assert.deepEqual(h.events, []);
});

test('gateway tool fails closed before delegation when ROOT decision scope is absent', async () => {
  const h = harness([]);
  let invoked = 0;
  h.deps.invokeGateway = async () => {
    invoked += 1;
    return { status: 200, body: { ok: true } };
  };
  const denied = await dispatchAuthenticatedMachineRequest(
    gatewayCall('decideSfiGovernanceProposal', { decision: 'accept' }, { proposalId: 'proposal-1' }),
    principal({ scopes: ['observe', 'execute', 'propose'] }),
    h.deps,
  );
  assert.equal(denied.status, 403);
  assert.equal(invoked, 0);
  assert.ok(errorReasons(denied.body as any).includes('OAUTH_SCOPE_REQUIRED:governance:decide'));
});

test('gateway tool rejects unknown operation ids and never accepts arbitrary paths', async () => {
  const h = harness([]);
  h.deps.invokeGateway = async () => ({ status: 200, body: { ok: true } });
  const result = await dispatchAuthenticatedMachineRequest(gatewayCall('https://example.com/root'), principal(), h.deps);
  assert.equal(result.status, 400);
  assert.equal((result.body as any).error.message, 'InvalidGatewayInvocation');
});

test('canonical Lab validation failures remain readable MCP tool results', async () => {
  const h = harness([]);
  h.deps.invokeGateway = async () => ({ status: 400, body: { ok: false, error: 'title_and_content_required' } });
  const result = await dispatchAuthenticatedMachineRequest(
    gatewayCall('operateSfiLab', { operation: 'persist' }), principal({ scopes: ['lab:write'] }), h.deps,
  );
  assert.equal(result.status, 200);
  const tool = (result.body as any).result;
  assert.equal(tool.isError, true);
  assert.equal(tool.structuredContent.error, 'title_and_content_required');
  assert.equal(tool.structuredContent.machineGateway.httpStatus, 400);
});

test('Lab persistence preserves structured provenance and canonical creation receipt through MCP', async () => {
  const h = harness([]);
  const body = { operation: 'persist', title: 'External method', content: 'Source-derived record', commandId: 'qa-command', metadata: { origin: 'outside_sfi_method_lab', conductedAt: '2026-09-21', canonicalPromotion: false } };
  h.deps.invokeGateway = async (invocation) => {
    assert.deepEqual(invocation.body, body);
    return { status: 201, body: { ok: true, event: { event_id: 'persisted-event' } } };
  };
  const result = await dispatchAuthenticatedMachineRequest(gatewayCall('operateSfiLab', body), principal({ scopes: ['lab:write'] }), h.deps);
  assert.equal(result.status, 200);
  assert.equal((result.body as any).result.isError, false);
  assert.equal((result.body as any).result.structuredContent.machineGateway.httpStatus, 201);
  assert.equal((result.body as any).result.structuredContent.event.event_id, 'persisted-event');
});


test('authenticated MCP tool catalog advertises OAuth security schemes for ChatGPT linking', () => {
  const cognitive = SFI_AUTHENTICATED_MACHINE_TOOLS.find((tool) => tool.name === 'invoke_cognitive_capability') as any;
  const gateway = SFI_AUTHENTICATED_MACHINE_TOOLS.find((tool) => tool.name === SFI_AUTHENTICATED_GATEWAY_TOOL_NAME) as any;
  assert.deepEqual(cognitive.securitySchemes, [{ type: 'oauth2', scopes: ['execute'] }]);
  assert.deepEqual(cognitive._meta.securitySchemes, cognitive.securitySchemes);
  assert.ok(Array.isArray(gateway.securitySchemes));
  assert.ok(gateway.securitySchemes[0].scopes.includes('observe'));
  assert.ok(gateway.securitySchemes[0].scopes.includes('governance:decide'));
  assert.ok(gateway.securitySchemes[0].scopes.includes('cases:write'));
  assert.ok(gateway.securitySchemes[0].scopes.includes('lab:run'));
  assert.deepEqual(gateway._meta.securitySchemes, gateway.securitySchemes);
});

test('all 35 governed suboperations use the same scope and operation in MCP and the HTTP owner', async () => {
  const expected = {
    processSfiSignal: { status:'observe', intake:'lab:write', run:'lab:write', return:'lab:write', close:'lab:write' },
    operateSfiLab: { state:'lab:read', report:'lab:read', persist:'lab:write', promote:'lab:write', export_hub_package:'execute', pending_hub_publications:'execute', verify_hub_delivery:'execute', run:'lab:run' },
    operateSfiWorld: { state:'world:read', run:'world:run', measure_worldspect:'world:run', recover_worldspect_history:'world:run', close_hypotheses:'world:run', regenerate_world_vector:'world:run' },
    operateSfiJr: { state:'jr:read', run:'jr:run' },
    operateSfiCaseWorkspace: { list:'cases:read', read:'cases:read', reports:'cases:read', intake_plan:'cases:read', reconstruct_episode:'cases:read', rebuild_episode:'cases:read', deposit_episode_source:'cases:write', read_episode_source:'cases:read', create:'cases:write', add_source:'cases:write', add_object:'cases:write', transition:'cases:write', generate_report:'cases:write', close_documentary_case:'cases:write' },
  } as const;
  let count = 0;
  for (const id of Object.keys(expected) as Array<keyof typeof expected>) {
    assert.deepEqual(authenticatedGatewayCatalog().find(item => item.operationId === id)?.operationScopes, expected[id]);
    for (const [operation, scope] of Object.entries(expected[id])) {
      count++;
      const body = { operation: ' ' + operation + ' ' };
      assert.equal(buildAuthenticatedGatewayRequest({ operationId: id, body }).scope, scope);
      const selection = await readGatewayOperation(new Request('https://example.invalid', {method:'POST',body:JSON.stringify(body)}), id);
      assert.equal(selection?.operation, operation);
      assert.equal(selection?.scope, scope);
      assert.ok(SFI_AUTHENTICATED_MCP_SCOPES.includes(scope as typeof SFI_AUTHENTICATED_MCP_SCOPES[number]));
      const h = harness([]);
      let calls = 0;
      h.deps.invokeGateway = async () => { calls++; return {status:200,body:{ok:true}}; };
      const denied = await dispatchAuthenticatedMachineRequest(gatewayCall(id, body), principal({scopes:[]}), h.deps);
      assert.equal(denied.status, 403);
      assert.equal(calls, 0);
      const allowed = await dispatchAuthenticatedMachineRequest(gatewayCall(id, body), principal({scopes:[scope]}), h.deps);
      assert.equal(allowed.status, 200);
      assert.equal((allowed.body as any).result.isError, false);
      assert.equal(calls, 1);
    }
  }
  assert.equal(count, 35);
});

test('malformed explicit operations and malformed request bodies never select a default or delegate', async () => {
  const id = 'processSfiSignal';
  const allowed = await readGatewayOperation(new Request('https://example.invalid',{method:'POST',body:'{}'}),id);
  assert.equal(allowed?.operation,'intake');
  assert.equal(requiredScopeForAuthenticatedGatewayInvocation({operationId:id}), 'lab:write');
  const h = harness([]);
  h.deps.invokeGateway = async () => { assert.fail('invalid requests must not be delegated'); };
  for (const operation of [null, false, 0, '', ' ', ['run'], {}, 'toString', 'unknown']) {
    const body = {operation};
    assert.equal(requiredScopeForAuthenticatedGatewayInvocation({operationId:id,body}),null);
    assert.equal(await readGatewayOperation(new Request('https://example.invalid',{method:'POST',body:JSON.stringify(body)}),id),null);
    const result = await dispatchAuthenticatedMachineRequest(gatewayCall(id,body),principal({scopes:['lab:write']}),h.deps);
    assert.equal(result.status,400);
  }
  for (const body of [null, false, [], 'run']) {
    const result = await dispatchAuthenticatedMachineRequest(gatewayCall(id,body as any),principal({scopes:['lab:write']}),h.deps);
    assert.equal(result.status,400);
    assert.equal(await readGatewayOperation(new Request('https://example.invalid',{method:'POST',body:JSON.stringify(body)}),id),null);
  }
  assert.equal(await readGatewayOperation(new Request('https://example.invalid',{method:'POST',body:'{'}),id),null);
});

test('a 2xx transport response without explicit owner success is not a successful gateway operation', async () => {
  for (const body of [{}, {ok:false}, {ok:'true'}, {error:'unknown'}]) {
    const h = harness([]);
    h.deps.invokeGateway = async () => ({status:200,body});
    const result = await dispatchAuthenticatedMachineRequest(gatewayCall('readSfiConsole'),principal(),h.deps);
    assert.equal((result.body as any).result.isError,true);
    assert.equal((result.body as any).result.structuredContent.machineGateway.explicitOwnerSuccess,false);
  }
});
