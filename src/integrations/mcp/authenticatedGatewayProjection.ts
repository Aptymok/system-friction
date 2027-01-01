export const SFI_AUTHENTICATED_GATEWAY_PROJECTION_CONTRACT = 'SFI-AUTHENTICATED-GATEWAY-PROJECTION-1.0' as const;
export const SFI_AUTHENTICATED_GATEWAY_TOOL_NAME = 'invoke_sfi_gateway_operation' as const;
export const SFI_AUTHENTICATED_MCP_SCOPES = Object.freeze([
  'observe',
  'propose',
  'execute',
  'governance:decide',
  'root:operate',
  'world:read',
  'world:run',
  'jr:read',
  'jr:run',
  'cases:read',
  'cases:write',
  'lab:read',
  'lab:write',
  'lab:run',
] as const);

type HttpMethod = 'GET' | 'POST';
type JsonObject = Record<string, unknown>;

export type SfiAuthenticatedGatewayInvocation = {
  operationId: string;
  body?: JsonObject;
  query?: Record<string, string | number | boolean | null | undefined>;
  pathParams?: Record<string, string>;
};

type GatewayOperationDefinition = {
  operationId: string;
  method: HttpMethod;
  path: string;
  scope: string | ((input: SfiAuthenticatedGatewayInvocation) => string | null);
  summary: string;
};

// Shared by the gateway projection and the existing canonical route owners.
// Scope resolution never substitutes for tenant, ROOT, grant or effect checks.
const OPERATION_SCOPES = {
  processSfiSignal: { defaultOperation: 'intake', scopes: {
    status:'observe', intake:'lab:write', run:'lab:write', return:'lab:write', close:'lab:write',
  } },
  operateSfiLab: { defaultOperation: 'state', scopes: {
    state:'lab:read', report:'lab:read', persist:'lab:write', promote:'lab:write', export_hub_package:'execute', pending_hub_publications:'execute', verify_hub_delivery:'execute', run:'lab:run',
  } },
  operateSfiWorld: { defaultOperation: 'state', scopes: {
    state:'world:read', run:'world:run', measure_worldspect:'world:run',
    recover_worldspect_history:'world:run', close_hypotheses:'world:run', regenerate_world_vector:'world:run',
  } },
  operateSfiJr: { defaultOperation:'state', scopes:{state:'jr:read',run:'jr:run'} },
  operateSfiCaseWorkspace: { defaultOperation:null, scopes:{
    list:'cases:read', read:'cases:read', reports:'cases:read', intake_plan:'cases:read',
    reconstruct_episode:'cases:read', rebuild_episode:'cases:read', deposit_episode_source:'cases:write', read_episode_source:'cases:read',
    create:'cases:write', add_source:'cases:write', add_object:'cases:write', transition:'cases:write', generate_report:'cases:write', close_documentary_case:'cases:write',
  } },
} as const satisfies Record<string, { defaultOperation: string | null; scopes: Record<string, string> }>;

type ScopedGatewayId = keyof typeof OPERATION_SCOPES;
export type GatewaySuboperation<Id extends ScopedGatewayId> = keyof (typeof OPERATION_SCOPES)[Id]['scopes'] & string;

export function gatewaySuboperations(id: ScopedGatewayId) {
  return Object.keys(OPERATION_SCOPES[id].scopes);
}

// An omitted operation may use the published default; malformed explicit
// values must never silently become a different (possibly effectful) operation.
export function resolveGatewayOperation<Id extends ScopedGatewayId>(id: Id, operation: unknown) {
  const rule = OPERATION_SCOPES[id];
  const selected = operation === undefined ? rule.defaultOperation : typeof operation === 'string' ? operation.trim() : null;
  if (!selected || !Object.prototype.hasOwnProperty.call(rule.scopes, selected)) return null;
  return { operation: selected as GatewaySuboperation<Id>, scope: (rule.scopes as Record<string, string>)[selected] };
}

export function isGatewayJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function readGatewayOperation<Id extends ScopedGatewayId>(request: Request, id: Id) {
  const body: unknown = await request.json().catch(() => null);
  if (!isGatewayJsonObject(body)) return null;
  const resolved = resolveGatewayOperation(id, body.operation);
  return resolved ? { body, ...resolved } : null;
}

const scoped = (id: ScopedGatewayId) => (input: SfiAuthenticatedGatewayInvocation) => resolveGatewayOperation(id, input.body?.operation)?.scope ?? null;

const DEFINITIONS = [
  { operationId: 'getSfiManifest', method: 'GET', path: '/api/external/v1/manifest', scope: 'observe', summary: 'Discover the current SFI gateway, OAuth and machine-interface contract.' },
  { operationId: 'readSfiConsole', method: 'GET', path: '/api/external/v1/console', scope: 'observe', summary: 'Read the compact governed SFI machine console.' },
  { operationId: 'getSfiExecutionContract', method: 'POST', path: '/api/external/v1/execution-contract', scope: 'observe', summary: 'Negotiate work intent, verified project, proposed or declared RETURN, evidence requirements, missing items and next MCP call. Supply workIntent and optional projectId; no execution authority.' },
  { operationId: 'persistSfiStructuredResult', method: 'POST', path: '/api/external/v1/result', scope: 'lab:write', summary: 'Persist project-bound analysis (CYCLE_LINKED or PRE_CYCLE), or PROJECT_WORK_INTENT, PROJECT_DELIVERABLE with output checks, and PROJECT_DELIVERABLE_RETURN for later observed feedback; no research cycle required for operational work.' },
  { operationId: 'readSfiProjectDeliverables', method: 'GET', path: '/api/external/v1/result', scope: 'observe', summary: 'Read project-bound completed work receipts by projectId. No RETURN or research claim implied.' },
  { operationId: 'readSfiOpenCycles', method: 'GET', path: '/api/external/v1/signal', scope: 'observe', summary: 'Read universal open cycles or one cycle history.' },
  { operationId: 'processSfiSignal', method: 'POST', path: '/api/external/v1/signal', scope: scoped('processSfiSignal'), summary: 'Run or advance one governed signal cycle.' },
  { operationId: 'observeSfi', method: 'POST', path: '/api/external/v1/observe', scope: 'observe', summary: 'Read one allowlisted governed SFI state surface.' },
  { operationId: 'proposeSfiAction', method: 'POST', path: '/api/external/v1/propose', scope: 'propose', summary: 'Submit a governed institutional action proposal.' },
  { operationId: 'proposeSfiEvidenceCandidate', method: 'POST', path: '/api/external/v1/evidence-candidates', scope: 'propose', summary: 'Register a traceable working source candidate.' },
  { operationId: 'executeAuthorizedSfiAction', method: 'POST', path: '/api/external/v1/execute', scope: 'execute', summary: 'Dispatch an already-authorized queued proposal.' },
  { operationId: 'recordSfiProposalReturn', method: 'POST', path: '/api/external/v1/proposal-return', scope: 'execute', summary: 'Record an observed return for an already-queued proposal.' },
  { operationId: 'operateSfiLab', method: 'POST', path: '/api/external/v1/lab', scope: scoped('operateSfiLab'), summary: 'Read, persist, run, request governed research promotion or retrieve an explicitly ROOT-authorized exact public package within Method Lab according to operation scope.' },
  { operationId: 'operateSfiWorld', method: 'POST', path: '/api/external/v1/world', scope: scoped('operateSfiWorld'), summary: 'Read World freshness, measure current WorldSpect, audit or persist historical WorldSpect recovery, close eligible hypotheses through the canonical calibration owner, execute the governed daily cycle, or regenerate World Vector longitudinal memory.' },
  { operationId: 'operateSfiJr', method: 'POST', path: '/api/external/v1/jr', scope: scoped('operateSfiJr'), summary: 'Read JR field-cycle state or run the bounded JR observation/method/RETURN coordination cycle.' },
  { operationId: 'operateSfiCaseWorkspace', method: 'POST', path: '/api/external/v1/cases', scope: scoped('operateSfiCaseWorkspace'), summary: 'Operate the tenant-scoped Case Platform through its canonical adapter.' },
  { operationId: 'planSfiCaseIntake', method: 'POST', path: '/api/external/v1/cases/intake', scope: 'cases:read', summary: 'Resolve required Case Platform intake before creation.' },
  { operationId: 'createSfiCaseFromResolvedIntake', method: 'POST', path: '/api/external/v1/cases/create', scope: 'cases:write', summary: 'Create a case from resolved intake.' },
  { operationId: 'addSfiCaseObjectJson', method: 'POST', path: '/api/external/v1/cases/object', scope: 'cases:write', summary: 'Persist one bounded Case object.' },
  { operationId: 'readSfiCase', method: 'POST', path: '/api/external/v1/cases/read', scope: 'cases:read', summary: 'Read one tenant-scoped case.' },
  { operationId: 'transitionSfiCaseV2', method: 'POST', path: '/api/external/v1/cases/transition', scope: 'cases:write', summary: 'Apply one bounded non-intervention case transition.' },
  { operationId: 'readSfiCognitiveRuntimeExecutions', method: 'GET', path: '/api/external/v1/cognitive-runtime', scope: 'observe', summary: 'Read cognitive runtime contracts and execution history.' },
  { operationId: 'getSfiCognitiveBootstrap', method: 'GET', path: '/api/external/v1/bootstrap', scope: 'observe', summary: 'Hydrate the governed cognitive bootstrap.' },
  { operationId: 'getSfiExternalCognitivePeerContext', method: 'GET', path: '/api/external/v1/cognitive-peer', scope: 'observe', summary: 'Hydrate a governed external cognitive peer with bounded institutional context.' },
  { operationId: 'submitSfiExternalCognitivePeerResponse', method: 'POST', path: '/api/external/v1/cognitive-peer', scope: 'lab:write', summary: 'Persist one structured external cognitive peer response as INFERRED without minting authority, RETURN or canon.' },
  { operationId: 'decideSfiGovernanceProposal', method: 'POST', path: '/api/external/v1/governance/proposals/{proposalId}/decision', scope: 'governance:decide', summary: 'Accept or deny one proposal through the existing sovereign ROOT decision route.' },
  { operationId: 'operateSfiRoot', method: 'POST', path: '/api/external/v1/root/operate', scope: 'root:operate', summary: 'Operate the founder ROOT control plane: capabilities, pending sovereign work, bounded whole-SFI state, primary read status (replication retired), reports, exact case source review and private commercial draft preparation, institutional account administration; delegate canonical Lab, governance, agent and Studio actions without bypassing their contracts.' },
] as const satisfies readonly GatewayOperationDefinition[];

const BY_OPERATION = new Map<string, GatewayOperationDefinition>(
  DEFINITIONS.map((definition) => [definition.operationId, definition]),
);

export const SFI_AUTHENTICATED_GATEWAY_OPERATION_IDS = Object.freeze(
  DEFINITIONS.map((definition) => definition.operationId),
);

export const SFI_AUTHENTICATED_GATEWAY_SECURITY_SCHEMES = Object.freeze([
  { type: 'oauth2', scopes: [...SFI_AUTHENTICATED_MCP_SCOPES] },
] as const);

export const SFI_AUTHENTICATED_GATEWAY_TOOL = Object.freeze({
  name: SFI_AUTHENTICATED_GATEWAY_TOOL_NAME,
  description: 'Invoke one allowlisted canonical SFI External Agent Gateway operation using the same user-bound OAuth credential. The MCP adapter adds no authority, cannot call arbitrary URLs, and reuses the gateway route so scope, tenant, ROOT, queue, evidence and RETURN boundaries remain authoritative.',
  securitySchemes: SFI_AUTHENTICATED_GATEWAY_SECURITY_SCHEMES,
  _meta: {
    securitySchemes: SFI_AUTHENTICATED_GATEWAY_SECURITY_SCHEMES,
  },
  inputSchema: {
    type: 'object',
    properties: {
      operationId: {
        type: 'string',
        enum: SFI_AUTHENTICATED_GATEWAY_OPERATION_IDS,
        description: 'Canonical allowlisted SFI gateway operation id.',
      },
      body: {
        type: 'object',
        description: 'Canonical POST body. Optional episode reconstruction through operateSfiCaseWorkspace: {operation:"reconstruct_episode",caseId}; private bounded deposit {operation:"deposit_episode_source",caseId,filename,sourceType,originRef,contentBase64,contentHash?,claimedEventAt?,relatedGapCodes?} (max 2,000,000 decoded bytes, verified owner/admin, server digest+readback+custody record+immutable receipt, SOURCE only); {operation:"rebuild_episode",caseId,previousInputHash} regenerates the registered case reconstruction and retains MISSING gaps. Authorized verified-email owner/admin/auditor can retrieve exact private bytes via {operation:"read_episode_source",caseId,retainedSourceRefId} with cases:read. Reconstruction and REBUILD require cases:read; deposit requires cases:write. Institutional case owner/admin may generate canonical no-claim report with {operation:"generate_report",caseId,expectedInputHash,limitations?} and request a gate-checked documentary disposition with {operation:"close_documentary_case",caseId,closureMode:"INCONCLUSIVE"|"CERTIFIED",expectedInputHash,expectedReportId,reason,confirmation:true}; cases:write. Neither creates evidence or RETURN. submitSfiExternalCognitivePeerResponse accepts {capsuleHash,task,response,model?,lineage?,confidence?,uncertainty?}; it persists INFERRED only and rejects RETURN/truth/canon/authority claims. operateSfiWorld accepts operation="state" (world:read), operation="run" (world:run), operation="measure_worldspect" (world:run), operation="recover_worldspect_history" (world:run; optional days[], persist=false|true), or operation="regenerate_world_vector" (world:run; optional days/maxSnapshots/overwrite). operateSfiJr accepts operation="state" (jr:read) or operation="run" (jr:run); JR may persist derived temporal/method receipts and bounded SIMULATED Method Lab runs but never executes material perturbation, governance decision or canon promotion. operateSfiLab promote requires {operation:"promote",objectId,expectedVersion,expectedPackageHash} and institutional user-bound ROOT OAuth, lab:write+propose scopes, sovereign profile, and an exact verified PUBLIC_DERIVATIVE_READY package; this only opens a canonical research_hub_promotion proposal, never approves, transports, publishes or creates a DOI. operateSfiLab export_hub_package requires {operation:"export_hub_package",proposalId,expectedVersion,expectedPackageHash} with institutional sovereign user-bound ROOT OAuth, execute+lab:read, matching real ROOT proposal decision and separate explicit ROOT publication authorization. Returns exact frozen public package and ledger-bound receipt only, no private data, no remote transport or site publication. operateSfiLab pending_hub_publications lists bounded authorized pending exact selectors (execute+lab:read, optional beforeSequence), and verify_hub_delivery uses the same selector to independently verify actual public GitHub main bytes and live Hub index/object page; only exact dual readback yields an observed transport receipt. Delivery is not a scientific RETURN. operateSfiLab persist requires operation="persist", nonempty title/content; commandId is its idempotency key; structured research uses metadata={kind:"METHOD_LAB_RESEARCH_OBJECT",researchObject:{objectId,...}} (legacy researchMetadata accepted instead). Lab run requires {operation:"run",protocolId:"economic_simulation"|"sociotechnical_simulation",evidenceIds:[persisted evidence row IDs],parameters?:object,cognitiveSpineContextRefs?:string[]}; lab:run, SIMULATED, no promotion, not idempotent. operateSfiRoot accepts operation="capabilities" | "capability_map" | "pending" | "sfi_state" | "predictions_verify_p4" | "reports" | "accounts_list" | "account_invite" | "data_plane_status" | "case_source_review" | "commercial_radar_draft"; case_source_review requires {caseId} and cases:write, exact active project membership and normal existing egress; records only bounded source review receipts. commercial_radar_draft requires {mode:"prepare"|"persist",projectId,reportId,sourceUrl,offerId,expectedFingerprint?} and propose scope, active project membership; persist requires exact prepared fingerprint and creates a private unpriced draft only, no external contact. data_plane_status observes only the bounded primary REST probe and replication retirement; retired replication operations return 410 and perform no effects. predictions_verify_p4 accepts only the two existing prediction_id values with mode="read" or mode="close" (close additionally requires confirmation=true and execute scope); it cannot create predictions. account_invite requires invitation {email,displayName,title,accessClass}.',
        additionalProperties: true,
      },
      query: {
        type: 'object',
        description: 'Optional query parameters for GET operations.',
        additionalProperties: { type: ['string', 'number', 'boolean', 'null'] },
      },
      pathParams: {
        type: 'object',
        description: 'Required only for dynamic allowlisted routes such as decideSfiGovernanceProposal ({ proposalId }).',
        additionalProperties: { type: 'string' },
      },
    },
    required: ['operationId'],
    additionalProperties: false,
  },
} as const);

export function authenticatedGatewayOperationDefinition(operationId: string) {
  return BY_OPERATION.get(operationId) ?? null;
}

export function requiredScopeForAuthenticatedGatewayInvocation(input: SfiAuthenticatedGatewayInvocation) {
  const definition = authenticatedGatewayOperationDefinition(input.operationId);
  if (!definition || (input.body !== undefined && !isGatewayJsonObject(input.body))) return null;
  return typeof definition.scope === 'function' ? definition.scope(input) : definition.scope;
}

function interpolatePath(path: string, input: SfiAuthenticatedGatewayInvocation) {
  return path.replace(/\{([^}]+)\}/g, (_match, key: string) => {
    const raw = input.pathParams?.[key];
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!value) throw new Error(`SFI_GATEWAY_PATH_PARAM_REQUIRED:${key}`);
    if (value === '.' || value === '..' || /[\/\\]/.test(value)) throw new Error(`SFI_GATEWAY_PATH_PARAM_INVALID:${key}`);
    return encodeURIComponent(value);
  });
}

function normalizeQuery(input: SfiAuthenticatedGatewayInvocation) {
  const query: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(input.query ?? {})) {
    if (value === undefined) continue;
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      query[key] = value;
      continue;
    }
    throw new Error(`SFI_GATEWAY_QUERY_VALUE_INVALID:${key}`);
  }
  return query;
}

export function buildAuthenticatedGatewayRequest(input: SfiAuthenticatedGatewayInvocation) {
  const definition = authenticatedGatewayOperationDefinition(input.operationId);
  if (!definition) throw new Error('SFI_GATEWAY_OPERATION_NOT_ALLOWED');
  const scope = requiredScopeForAuthenticatedGatewayInvocation(input);
  if (!scope) throw new Error('SFI_GATEWAY_SCOPE_UNRESOLVED');
  return {
    operationId: definition.operationId,
    method: definition.method,
    path: interpolatePath(definition.path, input),
    scope,
    body: input.body ?? {},
    query: normalizeQuery(input),
    summary: definition.summary,
  };
}

export function authenticatedGatewayCatalog() {
  return DEFINITIONS.map((definition) => ({
    operationId: definition.operationId,
    method: definition.method,
    path: definition.path,
    scope: typeof definition.scope === 'function' ? 'OPERATION_DEPENDENT' : definition.scope,
    summary: definition.summary,
    operationScopes: OPERATION_SCOPES[definition.operationId as ScopedGatewayId]?.scopes ?? null,
    defaultOperation: OPERATION_SCOPES[definition.operationId as ScopedGatewayId]?.defaultOperation ?? null,
    authorityBoundary: 'SCOPE_IS_NOT_EFFECT_AUTHORITY',
  }));
}
