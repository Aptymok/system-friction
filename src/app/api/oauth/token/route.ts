import { DOT_ISSUER_PATH,DOT_RESOURCE_PATH,dotScopeRequest,dotClientScopes } from '@/integrations/mcp/dotChannelPolicy';
import { isConfiguredFounderIdentity } from '@/root/system/access/founderAuthority';
import { copilotCodeScopesAllowed } from '@/integrations/auth/copilotCimd';
import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { mintExternalAccessToken } from '@/integrations/auth/externalSessionToken';
import { isSfiOAuthRefreshEnabled, isSfiOAuthServerConfigured } from '@/integrations/auth/oauthConfig';
import {
  isAllowedSfiOAuthRedirect,
  resolveSfiOAuthClient,
  touchSfiOAuthClient,
  validateSfiOAuthClientSecret,
} from '@/integrations/auth/oauthClientRegistry';
import {
  consumeSfiOAuthAuthorizationCode,
  findSfiOAuthAuthorizationCode,
} from '@/integrations/auth/oauthAuthorizationCodeStore';

import { issueRefreshGrant, parseOAuthClientBasicAuth, rotateRefreshGrant } from '@/integrations/auth/oauthRefreshGrant';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function codeHash(code: string) {
  return createHash('sha256').update(code).digest('hex');
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function oauthError(error: string, description: string, status = 400) {
  return NextResponse.json(
    { error, error_description: description },
    { status, headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } },
  );
}

export async function POST(req: NextRequest) {
  if (!isSfiOAuthServerConfigured()) return oauthError('server_error', 'SFI OAuth is not configured.', 503);

  const form = await req.formData().catch(() => null);
  if (!form) return oauthError('invalid_request', 'Expected application/x-www-form-urlencoded body.');

  const basic = parseOAuthClientBasicAuth(req.headers.get('authorization'));
  const clientId = String(form.get('client_id') || basic?.clientId || '').trim();
  const clientSecret = String(form.get('client_secret') || basic?.clientSecret || '').trim();
  const grantType = String(form.get('grant_type') || '').trim();
  const code = String(form.get('code') || '').trim();
  const redirectUri = String(form.get('redirect_uri') || '').trim();
  const codeVerifier = String(form.get('code_verifier') || '').trim();
  const dotOnly=req.nextUrl.pathname===DOT_ISSUER_PATH+'/token';
  const expectedDotResource=req.nextUrl.origin+DOT_RESOURCE_PATH;
  const resource = String(form.get('resource') || (dotOnly?expectedDotResource:'')).trim();
  if(dotOnly&&resource!==expectedDotResource)return oauthError('invalid_target','DOT token exchange requires its exact collaboration resource.');

  let client: Awaited<ReturnType<typeof resolveSfiOAuthClient>>;
  try {
    client = await resolveSfiOAuthClient(clientId);
  } catch {
    return oauthError('temporarily_unavailable', 'SFI OAuth client registry is unavailable.', 503);
  }
  if (!client || !validateSfiOAuthClientSecret(client, clientSecret)) {
    return oauthError('invalid_client', 'Client authentication failed.', 401);
  }
  if (resource) {
    const origin = req.nextUrl.origin;
    if (resource !== origin && resource !== `${origin}/api/mcp/authenticated` && resource !== `${origin}/api/mcp/studio` && resource !== `${origin}/api/mcp/dot`) {
      return oauthError('invalid_target', 'The requested OAuth resource is not this SFI MCP server.');
    }
  }
  const clientRefreshAllowed = client.source !== 'dcr_stateless' || client.refreshAllowed === true;
  if (grantType === 'refresh_token' && isSfiOAuthRefreshEnabled() && clientRefreshAllowed) {
    try {
      const refreshed = await rotateRefreshGrant({ token: String(form.get('refresh_token') || ''), client, scope: String(form.get('scope') || '').trim(), resource, origin: req.nextUrl.origin });
      if (refreshed.status !== 'rotated') return oauthError(refreshed.status === 'invalid' ? 'invalid_grant' : refreshed.status, 'Refresh grant is invalid or unavailable for the requested scope/resource.');
      const grant = refreshed.grant;
      const accessToken = mintExternalAccessToken({ subjectId: grant.subject_id, actorId: grant.actor_id, clientId, label: grant.label || undefined, role: grant.role, tenantId: grant.tenant_id, scopes: grant.scopes, ttlSeconds: 3600 });
      await touchSfiOAuthClient(client).catch(() => undefined);
      return NextResponse.json({ access_token: accessToken, refresh_token: refreshed.token, token_type: 'Bearer', expires_in: 3600, scope: grant.scopes.join(' ') }, { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } });
    } catch { return oauthError('temporarily_unavailable', 'SFI OAuth refresh storage or current authority is unavailable.', 503); }
  }
  if (grantType !== 'authorization_code') {
    return oauthError('unsupported_grant_type', 'SFI does not support the requested grant type.');
  }
  if (!code || !redirectUri || !isAllowedSfiOAuthRedirect(client, redirectUri)) {
    return oauthError('invalid_grant', 'Authorization code or redirect URI is invalid.');
  }

  const now = new Date().toISOString();
  let found: Awaited<ReturnType<typeof findSfiOAuthAuthorizationCode>>;
  try {
    found = await findSfiOAuthAuthorizationCode({
      codeHash: codeHash(code),
      clientId,
      redirectUri,
      now,
    });
  } catch {
    return oauthError('temporarily_unavailable', 'SFI OAuth authorization-code storage is unavailable.', 503);
  }

  if (found?.record.resource && (new URL(found.record.resource).origin !== req.nextUrl.origin || resource && resource !== found.record.resource && found.record.resource !== req.nextUrl.origin)) return oauthError('invalid_target', 'OAuth resource differs from the authorization code.');

  if (!found) {
    return oauthError('invalid_grant', 'Authorization code is invalid, expired, or already consumed.');
  }

  const dotGrant=dotScopeRequest(found.record.scopes,found.record.resource??null,req.nextUrl.origin);
  if(dotOnly||dotGrant!=='NOT_DOT'||found.record.resource===expectedDotResource){
    const ceiling=dotClientScopes(client);
    if(dotGrant!=='DOT'||found.record.resource!==expectedDotResource||found.record.role!=='personal_operator'||found.record.tenant_id!==`user:${found.record.subject_id}`||!found.record.scopes.every(s=>ceiling.includes(s)))return oauthError('invalid_grant','DOT code scope or resource mismatch.');
  }
  if (client.source==='copilot_cimd') {
    if (!found.record.code_challenge || !/^[A-Za-z0-9_-]{43}$/.test(String(found.record.code_challenge))
      || found.record.code_challenge_method!=='S256' || !/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier)
      || !copilotCodeScopesAllowed(found.record.scopes,req.nextUrl.origin,resource)
      || found.record.role!=='agent' || found.record.tenant_id!=='sfi' || !isConfiguredFounderIdentity({userId:found.record.subject_id})) {
      return oauthError('invalid_grant','Copilot requires an exact read-only authorization and PKCE S256.');
    }
  }
  if ((client.source === 'chatgpt_cimd' || client.source === 'claude_cimd' || client.source === 'dcr_stateless') && !found.record.code_challenge) {
    return oauthError('invalid_grant', 'PKCE is required for remote public/dynamically registered MCP clients.');
  }

  if (found.record.code_challenge) {
    if (!codeVerifier) return oauthError('invalid_grant', 'PKCE code_verifier is required.');
    const calculated = createHash('sha256').update(codeVerifier).digest('base64url');
    if (!safeEqual(calculated, String(found.record.code_challenge))) {
      return oauthError('invalid_grant', 'PKCE verification failed.');
    }
  }

  // Consume only after client and optional PKCE verification. Both stores use
  // a consumed_at IS NULL guard so the code remains single-use under races.
  let consumed = false;
  let refreshToken: string | null = null;
  try {
    if (isSfiOAuthRefreshEnabled() && clientRefreshAllowed && found.store === 'supabase' && found.record.resource) {
      refreshToken = await issueRefreshGrant(found.record.id, clientId, resource || found.record.resource);
      consumed = Boolean(refreshToken);
    } else consumed = await consumeSfiOAuthAuthorizationCode(found.store, found.record.id, now);
  } catch {
    return oauthError('temporarily_unavailable', 'SFI OAuth authorization-code storage is unavailable.', 503);
  }

  if (!consumed) {
    return oauthError('invalid_grant', 'Authorization code was already consumed.');
  }

  const scopes = found.record.scopes;

  const accessToken = mintExternalAccessToken({
    subjectId: found.record.subject_id,
    actorId: found.record.actor_id,
    clientId,
    label: found.record.label || undefined,
    role: found.record.role || 'agent',
    tenantId: found.record.tenant_id || 'sfi',
    scopes,
    ttlSeconds: 3600,
  });

  await touchSfiOAuthClient(client).catch(() => undefined);

  return NextResponse.json(
    {
      access_token: accessToken,
      ...(refreshToken ? { refresh_token: refreshToken } : {}),
      token_type: 'Bearer',
      expires_in: 3600,
      scope: scopes.join(' '),
    },
    { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } },
  );
}
