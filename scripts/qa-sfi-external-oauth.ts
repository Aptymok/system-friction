import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';

function text(path: string) {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function semverAtLeast(value: string, minimum: [number, number]) {
  const [major = 0, minor = 0] = value.split('.').map(Number);
  return major > minimum[0] || (major === minimum[0] && minor >= minimum[1]);
}

const authorize = text('src/app/api/oauth/authorize/route.ts');
const token = text('src/app/api/oauth/token/route.ts');
const oauthConfig = text('src/lib/sfi/oauthConfig.ts');
const oauthRegistry = text('src/lib/sfi/oauthClientRegistry.ts');
const oauthCodeStore = text('src/lib/sfi/oauthAuthorizationCodeStore.ts');
const continuityStore = text('src/lib/sfi/continuityPostgres.ts');
const oauthClients = text('src/app/api/oauth/clients/route.ts');
const oauthRegister = text('src/app/api/oauth/register/route.ts');
const oauthRegistryMigration = text('supabase/migrations/20260827220000_sfi_oauth_client_registry.sql');
const externalAuth = text('src/lib/sfi/externalAuth.ts');
const sessionToken = text('src/lib/sfi/externalSessionToken.ts');
const access = text('src/lib/system/access/server.ts');
const members = text('src/lib/system/access/institutionalMembers.ts');
const manifest = text('src/app/api/external/v1/manifest/route.ts');
const cognitive = text('src/app/api/external/v1/cognitive/route.ts');
const personalLab = text('src/app/api/external/v1/personal-lab/route.ts');
const studio = text('src/app/api/external/v1/studio/route.ts');
const authenticatedMcp = text('src/app/api/mcp/authenticated/route.ts');
const studioMcp = text('src/app/api/mcp/studio/route.ts');
const studioMcpMetadata = text('src/app/.well-known/oauth-protected-resource/api/mcp/studio/route.ts');
const studioMcpServer = text('src/lib/mcp/studioMcpServer.ts');
const institutionalLab = text('src/app/api/external/v1/lab/route.ts');
const execute = text('src/app/api/external/v1/execute/route.ts');
const migration = text('supabase/migrations/20260827113000_personal_cognitive_workspace_ownership.sql');
const openapi = JSON.parse(text('public/openapi.json')) as Record<string, any>;

// OAuth binds to an authenticated account. Institutional authority is resolved
// separately from the account/profile and normal accounts receive an owner-only tenant.
assert.match(authorize, /requireUserProfile\(\)/, 'oauth_must_bind_to_authenticated_account_profile');
assert.match(authorize, /SFI_PERSONAL_SCOPES/, 'oauth_must_use_personal_scope_set');
assert.match(authorize, /context\.member\?\.external\?\.scopes/, 'institutional_scopes_must_come_from_member_registry');
assert.match(authorize, /personalPrincipal = dcrPersonal \|\| \(!rootDelegate && !context\.member\)/, 'DCR and non-institutional users must receive subject-bound personal tenant');
assert.match(oauthRegister, /SFI_PERSONAL_SCOPES/);
assert.doesNotMatch(oauthRegister, /SFI_ROOT_SCOPES/);
assert.match(oauthRegistry, /normalizeSfiOAuthScopes\(input\.scopes, SFI_PERSONAL_SCOPES\)/);
assert.match(oauthRegistry, /normalizeSfiOAuthScopes\(data\.s, SFI_PERSONAL_SCOPES\)/);
assert.match(authorize, /const dcrPersonal = client\.source === 'dcr_stateless'/);
assert.match(authorize, /dcrPersonal\s*\?\s*SFI_PERSONAL_SCOPES/);
assert.match(authorize, /dcrPersonal\s*\?\s*'personal_operator'/);
assert.match(authorize, /hasVerifiedEmail\(context\.user\)/, 'OAuth authorization requires a verified email');
assert.match(oauthClients, /requireVerifiedOAuthProfile/);
assert.match(authorize, /principalScopes\.has\(scope\) && clientScopes\.has\(scope\)/, 'normal_accounts_must_receive_principal_client_intersection');
assert.match(authorize, /if \(rootDelegate\)[\s\S]*grantedScopes = requestedScopes;[\s\S]*else[\s\S]*requestedScopes\.filter\(\(scope\) => principalScopes\.has\(scope\) && clientScopes\.has\(scope\)\)/, 'non_root_institutional_oauth_must_partial_grant_principal_client_intersection');
assert.doesNotMatch(authorize, /requestedScopes\.some\(\(scope\) => !principalScopes\.has\(scope\)/, 'non_root_institutional_oauth_must_not_abort_on_client_superset_scope');
assert.match(authorize, /tenantId = personalPrincipal \? `user:\$\{context\.user\.id\}` : 'sfi'/, 'personal_oauth_tenant_must_be_subject_bound');
assert.match(authorize, /role.*personal_operator/s, 'personal_oauth_role_must_be_non_sovereign');
assert.match(authorize, /codeHash\(code\)/, 'authorization_code_must_be_stored_as_hash');
assert.match(authorize, /code_challenge/, 'oauth_authorize_must_support_pkce');
assert.match(authorize, /resolveSfiOAuthClient\(clientId\)/, 'oauth_authorize_must_resolve_persistent_client');
assert.match(authorize, /isAllowedSfiOAuthRedirect\(client, redirectUri\)/, 'oauth_authorize_must_exact_match_registered_redirect');
assert.match(authorize, /canSfiOAuthClientAuthorizeSubject\(client, context\.user\.id\)/, 'owner_only_client_must_be_bound_to_authenticated_subject');
assert.match(authorize, /clientScopes\.has\(scope\)/, 'oauth_authorize_must_enforce_client_scope_ceiling');
for (const scope of ['observe', 'propose', 'execute', 'governance:decide', 'root:operate', 'world:read', 'world:run', 'jr:read', 'jr:run', 'cases:read', 'cases:write', 'lab:read', 'lab:write', 'lab:run', 'studio:read', 'studio:content', 'studio:run']) {
  assert.match(oauthConfig, new RegExp(`'${scope.replace(':', '\\:')}'`), `supported_scope_missing:${scope}`);
}

assert.match(token, /grantType !== 'authorization_code'/, 'token_endpoint_must_reject_other_grants');
assert.match(oauthCodeStore, /is\('consumed_at', null\)/, 'authorization_code_primary_store_must_be_single_use');
assert.match(continuityStore, /consumed_at is null/i, 'authorization_code_continuity_store_must_be_single_use');
assert.match(token, /PKCE verification failed/, 'token_exchange_must_verify_pkce_when_present');
assert.match(token, /mintExternalAccessToken/, 'token_exchange_must_issue_signed_sfi_access_token');
assert.match(token, /validateSfiOAuthClientSecret\(client, clientSecret\)/, 'token_exchange_must_validate_registry_client_secret');
assert.match(authorize, /api\/mcp\/studio/, 'oauth_authorize_must_allow_studio_resource_target');
assert.match(token, /api\/mcp\/studio/, 'oauth_token_must_allow_studio_resource_target');
assert.match(sessionToken, /createHmac\('sha256'/, 'access_tokens_must_be_signed');
assert.match(sessionToken, /exp <= now/, 'access_tokens_must_expire');

// Client registry eliminates per-client Vercel ENV edits while retaining exact
// callback matching, hashed secrets and user ownership.
assert.match(oauthRegistryMigration, /create table if not exists public\.sfi_oauth_clients/i, 'oauth_client_registry_table_required');
assert.match(oauthRegistryMigration, /client_secret_hash text not null/i, 'oauth_registry_must_store_secret_hash_only');
assert.match(oauthRegistryMigration, /redirect_uris text\[\] not null/i, 'oauth_registry_must_store_redirect_allowlist');
assert.match(oauthRegistryMigration, /audience text not null default 'OWNER_ONLY'/i, 'self_service_clients_must_default_owner_only');
assert.match(oauthRegistryMigration, /TRUSTED_MULTI_USER/i, 'registry_must_distinguish_trusted_multi_user_clients');
assert.match(oauthRegistryMigration, /revoke all[\s\S]*anon, authenticated/i, 'oauth_registry_must_not_be_browser_readable');
assert.match(oauthRegistryMigration, /grant select, insert, update, delete[\s\S]*service_role/i, 'oauth_registry_service_role_grant_required');
// Exercise the existing matcher, including the previously shipped RFC 8252
// loopback-port exception, instead of requiring the obsolete .includes spelling.
const registryExports: Record<string, any> = {};
const oauthConfigExports: Record<string, any> = {};
const registryRequire = createRequire(import.meta.url);
vm.runInNewContext(ts.transpileModule(oauthConfig, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  exports: oauthConfigExports,
  require: () => ({}),
});
vm.runInNewContext(ts.transpileModule(oauthRegistry, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  exports: registryExports, URL,
  require: (id: string) => id === 'node:crypto'
    ? registryRequire(id)
    : id === '@/lib/sfi/oauthConfig'
      ? oauthConfigExports
      : {},
});
const redirectAllowed = (registered: string, requested: string) => registryExports.isAllowedSfiOAuthRedirect({ redirectUris: [registered] }, requested);
void (async () => {
const claude = await registryExports.resolveSfiOAuthClient('https://claude.ai/oauth/mcp-oauth-client-metadata');
assert.equal(claude?.source, 'claude_cimd', 'Claude CIMD identity must resolve without arbitrary callback');
assert.equal(claude?.clientId, 'https://claude.ai/oauth/mcp-oauth-client-metadata');
assert.deepEqual(Array.from(claude?.redirectUris ?? []), ['https://claude.ai/api/mcp/auth_callback']);
assert.equal(registryExports.isAllowedSfiOAuthRedirect(claude, 'https://claude.ai/api/mcp/auth_callback'), true);
for (const bad of [
  'https://evil.claude.ai/api/mcp/auth_callback',
  'https://claude.ai.evil.test/api/mcp/auth_callback',
  'https://claude.ai/api/mcp/auth_callback/extra',
  'https://claude.ai/api/mcp/auth_callback?next=evil',
]) {
  assert.equal(registryExports.isAllowedSfiOAuthRedirect(claude, bad), false, 'Claude callback must be exact:' + bad);
}
assert.equal(registryExports.validateSfiOAuthClientSecret(claude, ''), true, 'Claude CIMD requires public PKCE');
assert.equal(registryExports.validateSfiOAuthClientSecret(claude, 'arbitrary-secret'), false, 'Claude CIMD rejects extraneous secrets');
assert.ok(authorize.includes("client.source === 'claude_cimd'"), 'Claude PKCE requirement must be in authorize route');
assert.ok(authorize.includes("codeChallengeMethod !== 'S256'"), 'PKCE S256 must be enforced');
assert.ok(authorize.includes("const rootDelegate = !dcrPersonal && (profileRole === 'root' || profileRole === 'system')"), 'ROOT identity remains profile-bound and excludes public DCR clients');

})().catch((error: unknown) => {
  console.error('Claude OAuth CIMD boundary check failed:', error);
  process.exitCode = 1;
});
assert.equal(redirectAllowed('https://example.test/callback', 'https://example.test/callback'), true);
for (const requested of ['https://evil.test/callback', 'https://example.test/callback/extra', 'https://example.test/callback?extra=1', 'https://example.test:8443/callback']) {
  assert.equal(redirectAllowed('https://example.test/callback', requested), false, `non_loopback_redirect_must_be_exact:${requested}`);
}
assert.equal(redirectAllowed('http://127.0.0.1/callback', 'http://127.0.0.1:54321/callback'), true);
assert.equal(redirectAllowed('http://[::1]/callback', 'http://[::1]:54321/callback'), true);
for (const requested of ['http://127.0.0.2:54321/callback', 'http://127.0.0.1:54321/other', 'http://127.0.0.1:54321/callback?extra=1', 'http://127.0.0.1:54321/callback#fragment', 'https://127.0.0.1:54321/callback']) {
  assert.equal(redirectAllowed('http://127.0.0.1/callback', requested), false, `loopback_only_port_may_vary:${requested}`);
}
assert.match(oauthRegistry, /hashSfiOAuthClientSecret/, 'oauth_client_secret_must_be_hashed');
assert.match(oauthRegistry, /audience: 'OWNER_ONLY'/, 'new_self_service_clients_must_be_owner_only');
assert.match(oauthRegistry, /audience: 'TRUSTED_MULTI_USER'/, 'legacy_institutional_client_must_be_explicitly_trusted_multi_user');
assert.match(oauthRegistry, /source: 'legacy_env'/, 'legacy_env_client_must_remain_backward_compatible');
assert.match(oauthRegistry, /continuity_registry/, 'oauth_registry_must_have_bounded_continuity_source');
assert.match(oauthRegistry, /readContinuityOAuthClient/, 'oauth_registry_must_fail_over_reads_to_continuity_store');
assert.match(authorize, /readContinuityProfile/, 'oauth_authorization_must_recover_profile_from_continuity_store_when_primary_data_is_unavailable');
assert.match(authorize, /issueSfiOAuthAuthorizationCode/, 'oauth_authorization_code_issue_must_use_failover_store');
assert.match(authorize, /client\.source === 'registry'[\s\S]*client\.redirectUris\.length === 0/, 'continuity_registry_must_not_bind_new_redirects');
assert.match(authorize, /client\.source === 'registry'[\s\S]*isTrustedChatGptOwnerRedirect\(redirectUri\)/, 'continuity_registry_must_not_rotate_redirects');
assert.match(token, /findSfiOAuthAuthorizationCode/, 'oauth_token_exchange_must_read_from_failover_store');
assert.match(token, /consumeSfiOAuthAuthorizationCode/, 'oauth_token_exchange_must_consume_from_origin_store');
assert.match(continuityStore, /SFI_CONTINUITY_DATABASE_URL/, 'continuity_database_must_be_runtime_secret_configured');
assert.match(oauthCodeStore, /SFI_OAUTH_CODE_ALL_STORES_FAILED/, 'oauth_code_issue_must_fail_closed_when_both_stores_fail');
assert.match(oauthRegistry, /adoptLegacySfiOAuthClient/, 'root_must_be_able_to_adopt_bootstrap_client_into_registry');
assert.match(oauthClients, /requireUserProfile\(\)/, 'oauth_client_registration_must_require_authenticated_sfi_account');
assert.match(oauthClients, /ROOT_REQUIRED_FOR_LEGACY_ADOPTION/, 'legacy_adoption_must_be_root_only');
assert.match(oauthClients, /secretDisclosure: 'ONE_TIME_ONLY'/, 'new_client_secret_must_be_disclosed_once');
assert.match(oauthClients, /scopeCeiling\(context\)/, 'oauth_client_registration_must_not_expand_principal_authority');

// Account provisioning is not institutional promotion.
assert.match(access, /role: 'operator'/, 'normal_account_profile_must_be_operator');
assert.match(access, /subscription_tier: 'solo'/, 'normal_account_profile_must_be_personal_tier');
assert.match(access, /personalModuleAccess\(\)/, 'normal_account_profile_must_receive_personal_module_contract');
assert.match(access, /requireSfiMember/, 'institutional_membership_gate_must_remain_separate');
assert.match(members, /role: 'institutional_operator'/, 'registered_institutional_operator_contract_must_remain');
assert.match(members, /'jr:read'/, 'institutional_controller_must_receive_jr_read');
assert.match(members, /'jr:run'/, 'institutional_controller_must_receive_jr_run');

// Scope names are not enough: personal tokens are route-bound to owner-scoped APIs.
assert.match(externalAuth, /tenantId\.startsWith\('user:'\)/, 'personal_oauth_must_be_detectable_by_tenant');
assert.match(externalAuth, /pathname === '\/api\/external\/v1\/cognitive'/, 'personal_lab_scope_must_allow_personal_cognitive_only');
assert.match(externalAuth, /pathname === '\/api\/external\/v1\/personal-lab'/, 'personal_lab_scope_must_allow_personal_lab_only');
assert.match(externalAuth, /scope\.startsWith\('studio:'\)/, 'studio_scope_must_have_route_boundary');
assert.match(externalAuth, /pathname === '\/api\/mcp\/studio'/, 'studio_scope_must_allow_only_the_owner_studio_mcp_adapter_in_addition_to_canonical_api');
assert.match(externalAuth, /verifyExternalAccessToken\(token\)/, 'external_gateway_must_accept_oauth_tokens');
assert.match(externalAuth, /authMethod: 'static_token'/, 'internal_static_token_compatibility_must_remain');

for (const [name, source] of [['cognitive', cognitive], ['personal_lab', personalLab]] as const) {
  assert.match(source, /credential\.authMethod !== 'oauth'/, `${name}_must_reject_shared_credentials`);
  assert.match(source, /!credential\.subjectId/, `${name}_must_require_oauth_subject`);
  assert.match(source, /owner_id == OAuth subjectId/, `${name}_must_publish_owner_boundary`);
}

// Validate scope semantics, not one historical source-code spelling.
assert.match(cognitive, /function operationScope\(operation: string\)[\s\S]*if \(operation === 'run'\) return 'lab:run';[\s\S]*\['propose_pattern', 'confirm_pattern', 'reject_pattern', 'learn_declared_pattern'\]\.includes\(operation\)[\s\S]*return 'lab:write';[\s\S]*return 'lab:read';/, 'personal_cognitive_scope_router_must_preserve_read_write_run_boundaries');
assert.match(cognitive, /const requiredScope = operationScope\(operation\)/, 'personal_cognitive_must_authorize_with_operation_scope');
assert.match(cognitive, /operation === 'learn_declared_pattern'/, 'explicit_owner_learning_must_use_personal_cognitive_route');
assert.match(cognitive, /selfDeclared: true/, 'explicit_owner_learning_must_remain_declared');
assert.match(personalLab, /if \(operation === 'run'\) return 'lab:run'/, 'personal_lab_run_must_require_lab_run');
assert.match(personalLab, /return 'lab:write'/, 'personal_lab_writes_must_require_lab_write');
assert.match(studio, /const ownerId = cred\.subjectId/, 'studio_owner_must_derive_from_oauth_subject');
assert.match(studio, /getStudioObject\(objectId, ownerId\)/, 'studio_object_operations_must_be_owner_scoped');
assert.match(authenticatedMcp, /INITIAL_OPERATIONAL_OAUTH_SCOPE = SFI_AUTHENTICATED_MCP_SCOPES[\s\S]*scope !== 'governance:decide'/, 'authenticated_mcp_initial_auth_must_request_non_sovereign_operational_scope_set');
assert.match(authenticatedMcp, /oauthChallenge\(request, INITIAL_OPERATIONAL_OAUTH_SCOPE\)/, 'authenticated_mcp_get_challenge_must_not_bootstrap_as_observe_only');
assert.doesNotMatch(authenticatedMcp, /oauthChallenge\(request, 'observe'\)/, 'authenticated_mcp_initial_auth_must_not_be_observe_only');
assert.match(studioMcp, /authorizeExternalRequest\(request, requiredScope\)/, 'studio_mcp_must_authorize_each_request_by_tool_scope');
assert.match(studioMcp, /USER_BOUND_OAUTH_WITH_CLIENT_ID_REQUIRED/, 'studio_mcp_must_require_user_and_client_bound_oauth');
assert.doesNotMatch(studioMcp, /x-sfi-token/i, 'studio_mcp_must_not_advertise_static_token_transport');
assert.match(studioMcp, /POST as canonicalStudioPost/, 'studio_mcp_must_delegate_to_canonical_studio_operation_owner');
for (const scope of ['studio:read','studio:content','studio:run']) assert.ok(studioMcpMetadata.includes(`'${scope}'`), `studio_mcp_metadata_scope_missing:${scope}`);
assert.match(studioMcpServer, /rootAuthorityInherited:\s*false/, 'studio_mcp_must_not_inherit_root_authority');
assert.match(studioMcpServer, /canonicalPromotionAllowed:\s*false/, 'studio_mcp_must_not_promote_canon');

// Institutional operations remain fail-closed by scope and proposal state, but
// an already-authorized operation must not require a second human confirmation.
assert.match(institutionalLab, /authorizeExternalRequest\(req, operationScope\(operation\)\)/, 'institutional_lab_must_still_authorize_by_scope');
assert.doesNotMatch(institutionalLab, /explicit_runtime_confirmation_required/, 'institutional_lab_run_must_not_duplicate_human_authorization');
assert.match(institutionalLab, /duplicateHumanConfirmationRequired: false/, 'institutional_lab_must_publish_no_duplicate_confirmation_boundary');
assert.match(execute, /authorizeExternalRequest\(req, 'execute'\)/, 'institutional_execute_must_keep_execute_scope');
assert.doesNotMatch(execute, /body\.confirm !== true/, 'institutional_execute_must_not_duplicate_human_authorization');
assert.match(execute, /proposalMustAlreadyBeQueued: true/, 'institutional_execute_must_require_prior_queue_authorization');
assert.match(execute, /duplicateHumanConfirmationRequired: false/, 'institutional_execute_must_publish_no_duplicate_confirmation_boundary');
assert.match(execute, /canonicalPromotionAllowed: false/, 'generic_execute_must_not_promote_canon');

// Persistence ownership contract.
assert.match(migration, /sfi_cognitive_twin_runs[\s\S]*owner_id/i, 'personal_cognitive_runs_must_gain_owner_id');
assert.match(migration, /sfi_lab_analyses[\s\S]*owner_id/i, 'personal_lab_runs_must_gain_owner_id');
assert.match(migration, /auth\.uid\(\)/i, 'personal_workspace_rls_must_bind_to_auth_uid');

// GPT discovery contract. The checked-in OpenAPI is a merge base: build regenerates
// the final version from the canonical manifest before the production artifact exists.
const manifestVersion = manifest.match(/version:\s*'([^']+)'/)?.[1] ?? '';
const openapiBaseVersion = String(openapi.info?.version ?? '0.0.0');
assert.ok(semverAtLeast(manifestVersion, [1, 8]), 'canonical_manifest_must_include_personal_oauth_workspace');
assert.ok(semverAtLeast(openapiBaseVersion, [1, 8]), 'checked_in_openapi_base_must_include_personal_oauth_workspace');
assert.equal(openapi.components?.securitySchemes?.sfiOAuth?.type, 'oauth2', 'openapi_must_publish_oauth2');
assert.equal(openapi.components?.securitySchemes?.sfiOAuth?.flows?.authorizationCode?.authorizationUrl, 'https://systemfriction.org/api/oauth/authorize');
assert.equal(openapi.components?.securitySchemes?.sfiOAuth?.flows?.authorizationCode?.tokenUrl, 'https://systemfriction.org/api/oauth/token');
assert.ok(openapi.paths?.['/api/external/v1/cognitive']?.post, 'openapi_must_publish_personal_cognitive');
assert.ok(openapi.paths?.['/api/external/v1/personal-lab']?.post, 'openapi_must_publish_personal_lab');
assert.ok(openapi.paths?.['/api/external/v1/studio']?.post, 'openapi_must_publish_owned_studio');
assert.match(String(openapi['x-sfi-governance']?.personalWorkspaceBoundary || ''), /cannot access institutional proposal/i, 'openapi_must_publish_personal_institutional_boundary');
assert.match(manifest, /event-triggered bounded cognitive automations/, 'manifest_must_describe_automation_model');
assert.match(manifest, /deprecatedParallelRuntimeRemoved: true/, 'manifest_must_record_runtime_convergence');

// The superseded parallel executor chain must stay deleted.
for (const path of [
  'src/lib/sfi/cognitive-runtime/agentLoader.ts',
  'src/lib/sfi/cognitive-runtime/runtimeDispatcher.ts',
  'src/lib/sfi/cognitive-runtime/executeAgent.ts',
  'src/lib/sfi/cognitive-runtime/kernelCycle.ts',
  'src/lib/sfi/cognitive-runtime/startKernel.ts',
  'src/lib/sfi/cognitive-runtime/publishGraph.tmp.ts',
  'src/lib/sfi/cognitive-runtime/graphExecutor.ts',
]) {
  assert.equal(existsSync(path), false, `deprecated_runtime_file_must_remain_deleted:${path}`);
}
for (const path of [
  'src/lib/sfi/cognitive-runtime/runtimeAgentExecutor.ts',
  'src/lib/sfi/cognitive-runtime/agentExecutionMap.ts',
  'src/lib/sfi/cognitive-runtime/cognitiveCycle.ts',
  'src/lib/sfi/cognitive-runtime/automationSelector.ts',
]) {
  assert.equal(existsSync(path), true, `canonical_runtime_file_missing:${path}`);
}

console.log(JSON.stringify({
  ok: true,
  contract: 'SFI-EXTERNAL-OAUTH-1.13',
  flow: 'authorization_code',
  pkce: 'S256',
  clientRegistry: 'PERSISTENT_SELF_SERVICE',
  redirectMatching: 'EXACT_EXCEPT_LOOPBACK_IP_PORT',
  selfServiceAudience: 'OWNER_ONLY',
  trustedMultiUser: 'INSTITUTIONAL_ONLY',
  legacyClient: 'BACKWARD_COMPATIBLE_ADOPTABLE',
  personalTenant: 'user:<oauth_subject_id>',
  personalScopes: ['cases:read', 'cases:write', 'lab:read', 'lab:write', 'lab:run', 'studio:read', 'studio:content', 'studio:run'],
  personalRoutes: ['/api/external/v1/cases', '/api/external/v1/cognitive', '/api/external/v1/personal-lab', '/api/external/v1/studio'],
  explicitOwnerLearning: 'learn_declared_pattern',
  institutionalSovereignty: ['institutional_change', 'material_capability_change', 'learning_promotion', 'reserved_external_irreversible_action'],
  duplicateHumanConfirmation: false,
  runtime: 'runtimeAgentExecutor -> agentExecutionMap',
}, null, 2));
