import {
  SFI_AUTHENTICATED_MACHINE_PROTOCOL_VERSION,
  SFI_AUTHENTICATED_MACHINE_SERVER_ID,
  dispatchAuthenticatedMachineRequest,
  type SfiAuthenticatedMachineEventInput,
  type SfiAuthenticatedMachinePrincipal,
} from '@/integrations/mcp/authenticatedGovernedMachineAdapter';
import { appendEpistemicEvent, streamRecentEpistemicEvents } from '@/memory/events/eventStore';
import { capabilityGrantNonceHash } from '@/agents/runtime/capabilityGrant';
import { executeManualCognitiveAgent } from '@/agents/runtime/manualExecution';
import { readObservedSfiCognitiveRuntime } from '@/agents/runtime/observedRuntime';
import { readUniversalOpenCycles } from '@/core/cycle/universalSignalCycle';
import { readContinuityDashboard } from '@/core/continuity/runtime';
import {
  authorizeExternalRequest,
  externalActor,
  externalAuthError,
  externalOAuthChallengeError,
} from '@/integrations/auth/externalAuth';
import {
  SFI_AUTHENTICATED_GATEWAY_TOOL_NAME,
  SFI_AUTHENTICATED_MCP_SCOPES,
  buildAuthenticatedGatewayRequest,
  requiredScopeForAuthenticatedGatewayInvocation,
  type SfiAuthenticatedGatewayInvocation,
} from '@/integrations/mcp/authenticatedGatewayProjection';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const LEGACY_MCP_PROTOCOL_VERSIONS = new Set(['2025-11-25', '2025-06-18', '2025-03-26']);
const INITIAL_OPERATIONAL_OAUTH_SCOPE = SFI_AUTHENTICATED_MCP_SCOPES
  .filter((scope) => scope !== 'governance:decide' && scope !== 'root:operate')
  .join(' ');

type JsonObject = Record<string, unknown>;

function row(value: unknown): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : {};
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function requestId(value: unknown): string | number | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const id = (value as Record<string, unknown>).id;
  return typeof id === 'string' || typeof id === 'number' || id === null ? id : null;
}

function method(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  const candidate = (value as Record<string, unknown>).method;
  return typeof candidate === 'string' ? candidate : '';
}

function requestedProtocol(value: unknown): string {
  const candidate = text(row(row(value).params).protocolVersion);
  return LEGACY_MCP_PROTOCOL_VERSIONS.has(candidate) ? candidate : SFI_AUTHENTICATED_MACHINE_PROTOCOL_VERSION;
}

function requestedGrantId(value: unknown) {
  const params = row(row(value).params);
  const args = row(params.arguments);
  return text(row(args.authorization).grantId);
}

function requestedScope(value: unknown) {
  if (method(value) !== 'tools/call') return 'observe';
  const params = row(row(value).params);
  const toolName = text(params.name);
  if (toolName === 'invoke_cognitive_capability') return 'execute';
  if (toolName === SFI_AUTHENTICATED_GATEWAY_TOOL_NAME) {
    const args = row(params.arguments);
    const invocation: SfiAuthenticatedGatewayInvocation = {
      operationId: text(args.operationId),
      body: args.body as SfiAuthenticatedGatewayInvocation['body'],
      query: row(args.query) as Record<string, string | number | boolean | null | undefined>,
      pathParams: row(args.pathParams) as Record<string, string>,
    };
    return requiredScopeForAuthenticatedGatewayInvocation(invocation) ?? 'observe';
  }
  return 'observe';
}

function responseHeaders(protocolVersion: string = SFI_AUTHENTICATED_MACHINE_PROTOCOL_VERSION) {
  return {
    'Cache-Control': 'no-store',
    'X-SFI-MCP-Server': SFI_AUTHENTICATED_MACHINE_SERVER_ID,
    'X-SFI-MCP-Protocol': protocolVersion,
  };
}

function errorResponse(
  id: string | number | null,
  code: number,
  message: string,
  data: Record<string, unknown>,
  status: number,
) {
  return Response.json({ jsonrpc: '2.0', id, error: { code, message, data } }, {
    status,
    headers: responseHeaders(),
  });
}

function oauthChallenge(request: Request, scope: string) {
  const origin = new URL(request.url).origin;
  return `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="${scope}"`;
}

function oauthRuntimeChallenge(request: Request, scope: string, error?: ReturnType<typeof externalOAuthChallengeError>) {
  return error ? `${oauthChallenge(request, scope)}, error="${error}"` : oauthChallenge(request, scope);
}

function isPublicDiscoveryRequest(payload: unknown) {
  const requestMethod = method(payload);
  if (requestMethod === 'initialize' || requestMethod === 'tools/list' || requestMethod === 'resources/list') return true;
  if (requestMethod !== 'resources/read') return false;
  const uri = text(row(row(payload).params).uri);
  return uri === 'sfi://authenticated-machine/status'
    || uri === 'sfi://authenticated-machine/gateway-catalog';
}

async function dispatchPublicDiscovery(payload: unknown) {
  const discoveryPrincipal: SfiAuthenticatedMachinePrincipal = {
    subjectId: 'MCP_DISCOVERY_ONLY',
    actorId: 'MCP_DISCOVERY_ONLY',
    clientId: 'MCP_DISCOVERY_ONLY',
    tenantId: 'sfi',
    scopes: [],
    authMethod: 'oauth',
  };
  return dispatchAuthenticatedMachineRequest(payload, discoveryPrincipal, {
    readHistory: async () => [],
    appendEvent: async () => ({ ok: false as const, error: 'DISCOVERY_ONLY' }),
    executeCognitive: async () => ({ status: 403, body: { ok: false, error: 'DISCOVERY_ONLY' } }),
    now: () => new Date(),
  });
}

function authenticationRequiredToolResponse(
  request: Request,
  payload: unknown,
  scope: string,
  error?: ReturnType<typeof externalOAuthChallengeError>,
) {
  const challenge = oauthRuntimeChallenge(request, scope, error);
  return Response.json({
    jsonrpc: '2.0',
    id: requestId(payload),
    result: {
      content: [{
        type: 'text',
        text: `Authentication required. Authorize SYSTEM FRICTION INSTITUTE with scope ${scope} to continue.`,
      }],
      _meta: {
        'mcp/www_authenticate': [challenge],
      },
      isError: true,
    },
  }, {
    status: error === 'insufficient_scope' ? 403 : 401,
    headers: {
      ...responseHeaders(requestedProtocol(payload)),
      'WWW-Authenticate': challenge,
    },
  });
}

function negotiateLegacyInitialize(body: JsonObject, protocolVersion: string) {
  const result = row(body.result);
  if (!Object.keys(result).length) return body;
  return { ...body, result: { ...result, protocolVersion } };
}

export async function GET(request: Request) {
  return new Response(null, {
    status: 401,
    headers: {
      ...responseHeaders(),
      'WWW-Authenticate': oauthChallenge(request, INITIAL_OPERATIONAL_OAUTH_SCOPE),
    },
  });
}

export async function POST(request: Request) {
  // ChatGPT and other MCP clients may omit or vary the Content-Type header during
  // tool discovery. Parse the JSON-RPC body first and fail on invalid JSON rather
  // than rejecting a valid MCP request at the media-type layer.
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(null, -32700, 'Parse error', { reason: 'INVALID_JSON' }, 400);
  }

  const requestMethod = method(payload);

  if (requestMethod === 'notifications/initialized') {
    return new Response(null, { status: 202, headers: responseHeaders(requestedProtocol(payload)) });
  }
  if (requestMethod === 'ping') {
    return Response.json({ jsonrpc: '2.0', id: requestId(payload), result: {} }, {
      status: 200,
      headers: responseHeaders(requestedProtocol(payload)),
    });
  }
  if (isPublicDiscoveryRequest(payload)) {
    const discovery = await dispatchPublicDiscovery(payload);
    const protocolVersion = requestMethod === 'initialize'
      ? requestedProtocol(payload)
      : SFI_AUTHENTICATED_MACHINE_PROTOCOL_VERSION;
    const body = requestMethod === 'initialize'
      ? negotiateLegacyInitialize(discovery.body, protocolVersion)
      : discovery.body;
    return Response.json(body, {
      status: discovery.status,
      headers: responseHeaders(protocolVersion),
    });
  }

  const requiredScope = requestedScope(payload);
  const auth = authorizeExternalRequest(request, requiredScope);
  const credential = auth.credential;
  if (!credential) {
    if (requestMethod === 'tools/call') {
      return authenticationRequiredToolResponse(request, payload, requiredScope, externalOAuthChallengeError(auth));
    }
    return Response.json(externalAuthError(auth, requiredScope), {
      status: auth.oauthScopeDenied ? 403 : 401,
      headers: {
        'Cache-Control': 'no-store',
        'WWW-Authenticate': oauthRuntimeChallenge(request, requiredScope, externalOAuthChallengeError(auth)),
      },
    });
  }

  if (
    credential.authMethod !== 'oauth'
    || !credential.subjectId
    || !credential.clientId
  ) {
    return errorResponse(requestId(payload), -32041, 'OAuthClientBindingRequired', {
      reason: 'USER_BOUND_OAUTH_WITH_CLIENT_ID_REQUIRED',
      staticTokenExecutionAllowed: false,
    }, 403);
  }

  const principal: SfiAuthenticatedMachinePrincipal = {
    subjectId: credential.subjectId,
    actorId: externalActor(credential),
    clientId: credential.clientId,
    tenantId: credential.tenantId ?? 'sfi',
    scopes: credential.scopes ?? [],
    authMethod: 'oauth',
  };

  // The raw ephemeral grant nonce is accepted only as a transient machine header.
  // Hash it immediately, never place it in the JSON envelope, event payload, browser
  // state, execution context, or model context. If proof does not match the persisted
  // nonceHash for the requested grant, that admission is invisible to authorization
  // and the canonical adapter fails closed with its normal denial receipt.
  const targetGrantId = requestMethod === 'tools/call' ? requestedGrantId(payload) : '';
  const rawGrantNonce = requestMethod === 'tools/call'
    ? request.headers.get('x-sfi-capability-grant-nonce')?.trim() ?? ''
    : '';
  const presentedGrantNonceHash = rawGrantNonce ? capabilityGrantNonceHash(rawGrantNonce) : null;

  const result = await dispatchAuthenticatedMachineRequest(payload, principal, {
    readHistory: async () => {
      const history = await streamRecentEpistemicEvents(500);
      const entries = (history.data ?? []).map((entry) => ({
        eventId: typeof entry.event_id === 'string' ? entry.event_id : null,
        eventName: typeof entry.event_name === 'string' ? entry.event_name : '',
        payload: entry.payload,
      }));

      if (!targetGrantId) return entries;
      return entries.filter((entry) => {
        if (entry.eventName !== 'SFI_CAPABILITY_ADMITTED') return true;
        const eventPayload = row(entry.payload);
        const eventGrantId = text(row(eventPayload.grant).grantId);
        if (eventGrantId !== targetGrantId) return true;
        const persistedNonceHash = text(eventPayload.nonceHash);
        return Boolean(presentedGrantNonceHash && persistedNonceHash && persistedNonceHash === presentedGrantNonceHash);
      });
    },
    appendEvent: async (event: SfiAuthenticatedMachineEventInput) => {
      const persisted = await appendEpistemicEvent(event);
      if (!persisted.ok) return { ok: false as const, error: persisted.error };
      return { ok: true as const, eventId: String(persisted.data.event_id) };
    },
    executeCognitive: async (execution, boundPrincipal) => executeManualCognitiveAgent(execution, {
      userId: boundPrincipal.subjectId,
      actorId: boundPrincipal.actorId,
      tenantId: boundPrincipal.tenantId,
      requestSource: 'EXTERNAL_API',
      allowLegacyCompatibility: false,
    }),
    invokeGateway: async (invocation) => {
      const spec = buildAuthenticatedGatewayRequest(invocation);
      const origin = new URL(request.url).origin;
      const target = new URL(spec.path, origin);
      for (const [key, value] of Object.entries(spec.query)) {
        if (value === undefined || value === null) continue;
        target.searchParams.set(key, String(value));
      }
      const authorization = request.headers.get('authorization')?.trim() ?? '';
      if (!authorization) {
        return { status: 401, body: { ok: false, error: 'oauth_bearer_missing_for_gateway_projection' } };
      }
      try {
        const forwarded = await fetch(target, {
          method: spec.method,
          headers: {
            Authorization: authorization,
            Accept: 'application/json',
            ...(spec.method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
          },
          body: spec.method === 'POST' ? JSON.stringify(spec.body) : undefined,
          cache: 'no-store',
          redirect: 'manual',
        });
        const raw = await forwarded.text();
        let parsed: unknown;
        try { parsed = JSON.parse(raw); } catch { parsed = null; }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return { status: forwarded.ok ? 502 : forwarded.status, body: {
            ok: false, error: 'canonical_gateway_response_not_json_object',
            upstreamHttpStatus: forwarded.status, executionObserved: false,
          } };
        }
        return { status: forwarded.status, body: parsed as JsonObject };
      } catch {
        // Never auto-retry a potentially effectful request after transport failure.
        return { status: 503, body: { ok: false, error: 'canonical_gateway_transport_unavailable', executionObserved: false, outcome: 'UNKNOWN_REREAD_CANONICAL_STATE' } };
      }
    },
    readInstitutionalContext: async () => {
      const [continuity, cognitive, cycles, recent] = await Promise.all([
        readContinuityDashboard(),
        readObservedSfiCognitiveRuntime(),
        readUniversalOpenCycles(24),
        streamRecentEpistemicEvents(80),
      ]);
      const recentRows = (recent.data ?? []) as Array<Record<string, unknown>>;
      const compactEvent = (entry: Record<string, unknown>) => ({
        eventId: typeof entry.event_id === 'string' ? entry.event_id : null,
        eventName: typeof entry.event_name === 'string' ? entry.event_name : null,
        epistemicClass: typeof entry.epistemic_class === 'string' ? entry.epistemic_class : null,
        occurredAt: typeof entry.occurred_at === 'string' ? entry.occurred_at : null,
        source: entry.source && typeof entry.source === 'object' && !Array.isArray(entry.source) ? entry.source : null,
      });
      const state = row(continuity.state);
      const latestRun = row(Array.isArray(continuity.runs) ? continuity.runs[0] : null);
      const universalCycles = Array.isArray(cycles.universal) ? cycles.universal : [];
      return {
        generatedAt: new Date().toISOString(),
        contract: 'SFI-CHATGPT-INSTITUTIONAL-CONTEXT-1.0',
        source: 'PERSISTED_SFI_STATE',
        principal: {
          subjectId: principal.subjectId,
          actorId: principal.actorId,
          clientId: principal.clientId,
          tenantId: principal.tenantId,
          scopes: principal.scopes,
        },
        continuity: {
          mode: state.mode ?? null,
          lastHeartbeatAt: state.last_heartbeat_at ?? null,
          lastSuccessfulRunAt: state.last_successful_run_at ?? null,
          latestRun: Object.keys(latestRun).length ? {
            id: latestRun.id ?? null,
            status: latestRun.status ?? null,
            startedAt: latestRun.started_at ?? null,
            completedAt: latestRun.completed_at ?? null,
            healthyCount: latestRun.healthy_count ?? null,
            degradedCount: latestRun.degraded_count ?? null,
            failedCount: latestRun.failed_count ?? null,
          } : null,
          openIncidentCount: Array.isArray(continuity.incidents) ? continuity.incidents.length : 0,
          pendingFounderDecisionCount: Array.isArray(continuity.decisions) ? continuity.decisions.length : 0,
          errors: Array.isArray(continuity.errors) ? continuity.errors : [],
        },
        cognitiveRuntime: {
          status: cognitive.status,
          summary: cognitive.summary,
          contract: cognitive.contract,
          layers: cognitive.layers.map((layer) => ({ id: layer.id, status: layer.status, agents: layer.agents })),
          agents: cognitive.agents.map((agent) => ({ id: agent.id, layer: agent.layer, status: agent.status, authorityLevel: agent.authorityLevel })),
        },
        cycles: {
          universalCount: universalCycles.length,
          pendingProposalCount: Array.isArray(cycles.pendingProposals) ? cycles.pendingProposals.length : 0,
          worldHypothesisCount: Array.isArray(cycles.worldHypotheses) ? cycles.worldHypotheses.length : 0,
          recent: universalCycles.slice(0, 8).map((cycle) => {
            const item = row(cycle);
            return {
              cycleId: item.cycleId ?? item.id ?? item.logbookId ?? null,
              objectKey: item.objectKey ?? null,
              status: item.status ?? null,
              nextExpectedEvent: item.nextExpectedEvent ?? null,
              updatedAt: item.updatedAt ?? item.occurredAt ?? null,
            };
          }),
        },
        recentReturns: recentRows
          .filter((entry) => typeof entry.event_name === 'string' && entry.event_name.includes('RETURN_RECORDED'))
          .slice(0, 12)
          .map(compactEvent),
        recentMachineExecutions: recentRows
          .filter((entry) => entry.event_name === 'SFI_MACHINE_EXECUTION_OBSERVED' || entry.event_name === 'SFI_AGENT_EXECUTED')
          .slice(0, 12)
          .map(compactEvent),
        epistemicBoundary: 'Persisted operational state and observed event receipts are exposed as context. A resource read grants no new authority, does not fabricate RETURN, and does not promote institutional learning or canon.',
      };
    },
    now: () => new Date(),
  });

  const protocolVersion: string = requestMethod === 'initialize'
    ? requestedProtocol(payload)
    : SFI_AUTHENTICATED_MACHINE_PROTOCOL_VERSION;
  const body = requestMethod === 'initialize'
    ? negotiateLegacyInitialize(result.body, protocolVersion)
    : result.body;

  return Response.json(body, {
    status: result.status,
    headers: responseHeaders(protocolVersion),
  });
}
