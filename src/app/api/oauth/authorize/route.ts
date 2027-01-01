import { DOT_SCOPES, DOT_RESOURCE_PATH, DOT_ISSUER_PATH, dotClientScopes, dotRole, dotScopeRequest } from '@/integrations/mcp/dotChannelPolicy';
import { copilotResourceScope } from '@/integrations/auth/copilotCimd';
import { createHash, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { AccessDeniedError, requireAuthenticatedUser, requireUserProfile } from '@/root/system/access/server';
import { findInstitutionalMember } from '@/root/system/access/institutionalMembers';
import { hasVerifiedEmail, isConfiguredFounderIdentity } from '@/root/system/access/founderAuthority';
import { readContinuityProfile, recordContinuityEvent } from '@/memory/data-plane/continuityPostgres';
import { issueSfiOAuthAuthorizationCode } from '@/integrations/auth/oauthAuthorizationCodeStore';
import {
  isSfiOAuthServerConfigured,
  isSfiOAuthRefreshEnabled,
  SFI_PERSONAL_SCOPES,
  SFI_ROOT_SCOPES,
  SFI_SUPPORTED_SCOPES,
} from '@/integrations/auth/oauthConfig';
import {
  bindInitialOwnedSfiOAuthRedirect,
  canSfiOAuthClientAuthorizeSubject,
  isAllowedSfiOAuthRedirect,
  normalizeSfiOAuthRedirectUri,
  resolveSfiOAuthClient,
  updateOwnedSfiOAuthClient,
} from '@/integrations/auth/oauthClientRegistry';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function codeHash(code: string) {
  return createHash('sha256').update(code).digest('hex');
}

function actorSlug(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

async function requireOAuthUserProfile(): Promise<Awaited<ReturnType<typeof requireUserProfile>>> {
  try {
    return await requireUserProfile();
  } catch (error) {
    if (error instanceof AccessDeniedError) throw error;

    const auth = await requireAuthenticatedUser();
    const profile = await readContinuityProfile(auth.user.id);
    if (!profile) throw error;

    await recordContinuityEvent({
      eventType: 'OAUTH_CONTINUITY_PROFILE_READ',
      entityType: 'PROFILE',
      entityId: auth.user.id,
      operation: 'READ',
      status: 'COMPLETED',
      details: { reason: 'primary_profile_store_unavailable' },
    }).catch(() => undefined);

    return {
      ...auth,
      profile,
      member: findInstitutionalMember(auth.user.email),
    } as Awaited<ReturnType<typeof requireUserProfile>>;
  }
}

function isTrustedChatGptOwnerRedirect(value: string) {
  try {
    const parsed = new URL(value);
    const hostname = parsed.hostname.toLowerCase();
    const trustedHost = hostname === 'chat.openai.com' || hostname === 'chatgpt.com';
    if (parsed.protocol !== 'https:' || !trustedHost || parsed.hash || parsed.search) return false;
    const segments = parsed.pathname.split('/').filter(Boolean);
    const hasGptId = segments.some((segment) => /^g-[a-z0-9_-]+$/i.test(segment));
    return hasGptId && parsed.pathname.endsWith('/oauth/callback');
  } catch {
    return false;
  }
}

function redirectOAuthError(redirectUri: string, state: string | null, error: string, description: string, issuer: string) {
  const url = new URL(redirectUri);
  url.searchParams.set('error', error);
  url.searchParams.set('error_description', description);
  url.searchParams.set('iss', issuer);
  if (state) url.searchParams.set('state', state);
  return NextResponse.redirect(url);
}

export async function GET(req: NextRequest) {
  if (!isSfiOAuthServerConfigured()) {
    return NextResponse.json({ ok: false, error: 'oauth_not_configured' }, { status: 503 });
  }

  const origin = req.nextUrl.origin;
  const dedicatedDot=req.nextUrl.pathname===DOT_ISSUER_PATH+'/authorize';
  const issuer = dedicatedDot?origin+DOT_ISSUER_PATH:origin;
  const clientId = req.nextUrl.searchParams.get('client_id')?.trim() || '';
  const redirectUri = req.nextUrl.searchParams.get('redirect_uri')?.trim() || '';
  const responseType = req.nextUrl.searchParams.get('response_type')?.trim() || '';
  const state = req.nextUrl.searchParams.get('state');
  const rawScope = req.nextUrl.searchParams.get('scope')?.trim() || null;
  const codeChallenge = req.nextUrl.searchParams.get('code_challenge')?.trim() || null;
  const codeChallengeMethod = req.nextUrl.searchParams.get('code_challenge_method')?.trim() || null;
  const resource = req.nextUrl.searchParams.get('resource')?.trim() || (dedicatedDot?origin+DOT_RESOURCE_PATH:null);

  let client: Awaited<ReturnType<typeof resolveSfiOAuthClient>>;
  try {
    client = await resolveSfiOAuthClient(clientId);
  } catch {
    return NextResponse.json({ ok: false, error: 'oauth_client_registry_unavailable' }, { status: 503 });
  }

  if (!client || !redirectUri) {
    return NextResponse.json({ ok: false, error: 'invalid_client_or_redirect' }, { status: 400 });
  }

  const redirectAlreadyAllowed = isAllowedSfiOAuthRedirect(client, redirectUri);
  const mayBindFirstOwnerRedirect = !redirectAlreadyAllowed
    && client.source === 'registry'
    && client.audience === 'OWNER_ONLY'
    && client.redirectUris.length === 0;
  const mayRefreshOwnerChatGptRedirect = !redirectAlreadyAllowed
    && client.source === 'registry'
    && client.audience === 'OWNER_ONLY'
    && client.redirectUris.length > 0
    && isTrustedChatGptOwnerRedirect(redirectUri);

  if (!redirectAlreadyAllowed && !mayBindFirstOwnerRedirect && !mayRefreshOwnerChatGptRedirect) {
    return NextResponse.json({ ok: false, error: 'invalid_client_or_redirect' }, { status: 400 });
  }

  if (mayBindFirstOwnerRedirect) {
    try {
      normalizeSfiOAuthRedirectUri(redirectUri);
    } catch {
      return NextResponse.json({ ok: false, error: 'invalid_client_or_redirect' }, { status: 400 });
    }
  }

  let context: Awaited<ReturnType<typeof requireUserProfile>>;
  try {
    context = await requireOAuthUserProfile();
  } catch (error) {
    if (error instanceof AccessDeniedError && error.status === 401) {
      const next = `${req.nextUrl.pathname}${req.nextUrl.search}`;
      return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(next)}`, req.url));
    }
    if (error instanceof AccessDeniedError) {
      if (!redirectAlreadyAllowed) {
        return NextResponse.json({ ok: false, error: 'access_denied' }, { status: 403 });
      }
      return redirectOAuthError(redirectUri, state, 'access_denied', 'An active SFI account is required.', issuer);
    }
    throw error;
  }

  if (!hasVerifiedEmail(context.user)) {
    return redirectOAuthError(redirectUri, state, 'access_denied', 'A verified email address is required to authorize SFI access.', issuer);
  }

  if (!canSfiOAuthClientAuthorizeSubject(client, context.user.id)) {
    if (!redirectAlreadyAllowed) {
      return NextResponse.json({ ok: false, error: 'access_denied' }, { status: 403 });
    }
    return redirectOAuthError(
      redirectUri,
      state,
      'access_denied',
      'This self-service OAuth client is bound to a different SFI account.',
      issuer,
    );
  }

  if (mayBindFirstOwnerRedirect) {
    try {
      const bound = await bindInitialOwnedSfiOAuthRedirect({
        client,
        subjectId: context.user.id,
        redirectUri,
      });
      if (!bound) {
        return NextResponse.json({ ok: false, error: 'invalid_client_or_redirect' }, { status: 400 });
      }
      client = { ...client, redirectUris: [redirectUri] };
    } catch {
      return NextResponse.json({ ok: false, error: 'oauth_redirect_bind_failed' }, { status: 503 });
    }
  } else if (mayRefreshOwnerChatGptRedirect) {
    const nextRedirectUris = [...client.redirectUris.filter((value) => value !== redirectUri).slice(-9), redirectUri];
    try {
      await updateOwnedSfiOAuthClient({
        userId: context.user.id,
        clientId: client.clientId,
        redirectUris: nextRedirectUris,
        scopeCeiling: client.allowedScopes,
      });
      client = { ...client, redirectUris: nextRedirectUris };
    } catch {
      return NextResponse.json({ ok: false, error: 'oauth_redirect_refresh_failed' }, { status: 503 });
    }
  }

  const copilotReadOnly=client.source==='copilot_cimd';
  const copilotScope=copilotReadOnly?copilotResourceScope(origin,resource):null;
  if (copilotReadOnly && !copilotScope) return redirectOAuthError(redirectUri,state,'invalid_target','Select the exact SFI read-only MCP resource.',issuer);
  if (resource) {
    const allowedResources = new Set([origin, `${origin}/api/mcp/authenticated`, `${origin}/api/mcp/studio`, `${origin}${DOT_RESOURCE_PATH}`]);
    if (!allowedResources.has(resource)) return redirectOAuthError(redirectUri, state, 'invalid_target', 'The requested OAuth resource is not this SFI MCP server.', issuer);
  }

  if (responseType !== 'code') {
    return redirectOAuthError(redirectUri, state, 'unsupported_response_type', 'SFI supports OAuth authorization_code only.', issuer);
  }
  if (copilotReadOnly && (!codeChallenge || !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge) || codeChallengeMethod!=='S256'))
    return redirectOAuthError(redirectUri,state,'invalid_request','PKCE S256 with a valid SHA-256 challenge is required for Copilot CLI.',issuer);
  if ((client.source === 'chatgpt_cimd' || client.source === 'claude_cimd') && (!codeChallenge || codeChallengeMethod !== 'S256')) {
    return redirectOAuthError(redirectUri, state, 'invalid_request', 'PKCE S256 is required for public CIMD MCP clients.', issuer);
  }
  if (client.source === 'dcr_stateless' && (!codeChallenge || codeChallengeMethod !== 'S256')) {
    return redirectOAuthError(redirectUri, state, 'invalid_request', 'PKCE S256 is required for dynamically registered MCP clients.', issuer);
  }
  if (codeChallenge && codeChallengeMethod !== 'S256') {
    return redirectOAuthError(redirectUri, state, 'invalid_request', 'Only PKCE S256 is supported.', issuer);
  }

  const dotTarget=resource===origin+DOT_RESOURCE_PATH;
  if(dedicatedDot&&!dotTarget) return redirectOAuthError(redirectUri,state,'invalid_target','DOT authorization requires the exact collaboration resource.',issuer);
  const dotRequested=dotTarget||Boolean(rawScope?.split(/\s+/).some(s=>s.startsWith('dot:')));
  const dotCeiling=dotRequested?dotClientScopes(client):[];
  const explicitlyRequestedScopes = rawScope
    ? [...new Set<string>(rawScope.split(/\s+/).filter(Boolean))]
    : dotTarget?[...dotCeiling]:null;
  if (explicitlyRequestedScopes?.some((scope) => !SFI_SUPPORTED_SCOPES.has(scope))) {
    return redirectOAuthError(redirectUri, state, 'invalid_scope', 'One or more requested SFI scopes are not supported.', issuer);
  }
  const clientScopes = new Set<string>(dotRequested?dotCeiling:copilotReadOnly && copilotScope ? [copilotScope] : client.allowedScopes);
  if (explicitlyRequestedScopes?.some((scope) => !clientScopes.has(scope))) {
    return redirectOAuthError(redirectUri, state, 'invalid_scope', 'The OAuth client is not registered for one or more requested SFI scopes.', issuer);
  }

  const dotMode = dotScopeRequest(explicitlyRequestedScopes ?? [...clientScopes],resource,origin);
  if (dotMode === 'DENY' || (resource === origin+DOT_RESOURCE_PATH && dotMode !== 'DOT')) return redirectOAuthError(redirectUri,state,'invalid_scope','SFI_DOT grants only its exclusive collaboration scopes.',issuer);
  if(dotMode==='DOT' && (!dotRole(context.user) || !dotCeiling.length || !codeChallenge || !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge) || codeChallengeMethod !== 'S256')) return redirectOAuthError(redirectUri,state,'access_denied','A verified, admitted SFI_DOT principal and public PKCE client are required.',issuer);
  const profileRole = String(context.profile.role || 'operator').toLowerCase();
  // Public dynamic-registration clients are always user-personal, never an
  // institutional or ROOT delegation—even when the authorizing user is ROOT.
  const dcrPersonal = client.source === 'dcr_stateless';
  const rootDelegate = dotMode!=='DOT' && !dcrPersonal && (profileRole === 'root' || profileRole === 'system');
  // This new native-client admission is deliberately limited to the
  // founder's own already-authorized account; no other account is enrolled.
  if (copilotReadOnly && (!rootDelegate || !isConfiguredFounderIdentity({userId:context.user.id}))) {
    return redirectOAuthError(redirectUri,state,'access_denied','Copilot CLI is restricted to the authorized founder account.',issuer);
  }
  const institutionalScopes = context.member?.external?.scopes ?? null;
  const personalPrincipal = dotMode==='DOT'||dcrPersonal || (!rootDelegate && !context.member);

  const principalScopes = new Set<string>(
    dotMode==='DOT' ? DOT_SCOPES : dcrPersonal
      ? SFI_PERSONAL_SCOPES
      : rootDelegate
        ? SFI_ROOT_SCOPES
        : institutionalScopes?.length
          ? institutionalScopes
          : SFI_PERSONAL_SCOPES,
  );

  const defaultRequestedScopes = [...principalScopes].filter((scope) => clientScopes.has(scope));
  const requestedScopes = explicitlyRequestedScopes ?? defaultRequestedScopes;
  let grantedScopes: string[];

  if (rootDelegate) {
    // ROOT/system may receive any requested scope already admitted by the
    // supported-scope and OAuth-client ceilings above.
    grantedScopes = requestedScopes;
  } else {
    // Non-sovereign principals receive only the intersection of what the MCP
    // client requested, what the client is registered to request, and what the
    // authenticated SFI principal is actually allowed to hold. This permits a
    // shared ChatGPT MCP client to request a superset without promoting an
    // institutional operator to ROOT authority.
    grantedScopes = requestedScopes.filter((scope) => principalScopes.has(scope) && clientScopes.has(scope));
    if (!grantedScopes.length) {
      return redirectOAuthError(
        redirectUri,
        state,
        'invalid_scope',
        personalPrincipal
          ? 'The requested scopes do not include a personal workspace capability.'
          : 'The requested scopes do not include a capability assigned to this SFI principal.',
        issuer,
      );
    }
  }

  const label = context.member?.displayName || String(context.profile.alias || context.user.email || 'SFI user');
  const slug = actorSlug(context.member?.displayName || String(context.profile.alias || ''));
  const actorId = slug ? `external:${slug}` : `external:user:${context.user.id}`;
  const delegatedRole = dotMode==='DOT'?'personal_operator':copilotReadOnly ? 'agent' : dcrPersonal
    ? 'personal_operator'
    : rootDelegate
      ? 'root_delegate'
      : context.member?.external?.role ?? 'personal_operator';
  const tenantId = personalPrincipal ? `user:${context.user.id}` : 'sfi';
  const code = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();

  try {
    await issueSfiOAuthAuthorizationCode({
      code_hash: codeHash(code),
      ...(isSfiOAuthRefreshEnabled() ? { resource: dotMode==='DOT' ? origin+DOT_RESOURCE_PATH : resource || origin } : {}),
      client_id: clientId,
      redirect_uri: redirectUri,
      subject_id: context.user.id,
      actor_id: actorId,
      label,
      role: delegatedRole,
      tenant_id: tenantId,
      scopes: grantedScopes,
      code_challenge: codeChallenge,
      code_challenge_method: codeChallenge ? 'S256' : null,
      expires_at: expiresAt,
    });
  } catch {
    return redirectOAuthError(redirectUri, state, 'server_error', 'SFI could not issue an authorization code.', issuer);
  }

  const callback = new URL(redirectUri);
  callback.searchParams.set('code', code);
  callback.searchParams.set('iss', issuer);
  if (state) callback.searchParams.set('state', state);
  return NextResponse.redirect(callback);
}
