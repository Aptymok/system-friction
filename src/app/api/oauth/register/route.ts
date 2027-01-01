import { DOT_ISSUER_PATH,dotRegistrationScopes } from '@/integrations/mcp/dotChannelPolicy';
import { NextRequest, NextResponse } from 'next/server';
import { createStatelessSfiDcrClient } from '@/integrations/auth/oauthClientRegistry';
import { isSfiOAuthRefreshEnabled, SFI_PERSONAL_SCOPES } from '@/integrations/auth/oauthConfig';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function oauthRegistrationError(error: string, description: string, status = 400) {
  return NextResponse.json({ error, error_description: description }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return oauthRegistrationError('invalid_client_metadata', 'Expected JSON client metadata.');
  const redirectUris = body.redirect_uris;
  if (!Array.isArray(redirectUris) || redirectUris.length === 0) {
    return oauthRegistrationError('invalid_redirect_uri', 'At least one redirect_uri is required.');
  }
  const grantTypes = Array.isArray(body.grant_types) ? body.grant_types.map(String) : ['authorization_code'];
  const responseTypes = Array.isArray(body.response_types) ? body.response_types.map(String) : ['code'];
  const supported = isSfiOAuthRefreshEnabled() ? ['authorization_code', 'refresh_token'] : ['authorization_code'];
  if (!grantTypes.includes('authorization_code') || grantTypes.some((v) => !supported.includes(v)) || responseTypes.some((v) => v !== 'code')) {
    return oauthRegistrationError('invalid_client_metadata', 'SFI does not support the requested grant or response type.');
  }
  const tokenMethod = typeof body.token_endpoint_auth_method === 'string' ? body.token_endpoint_auth_method : 'client_secret_post';
  if (!['none', 'client_secret_post', 'client_secret_basic'].includes(tokenMethod)) {
    return oauthRegistrationError('invalid_client_metadata', 'DCR clients must use none, client_secret_post, or client_secret_basic.');
  }
  const dedicatedDot=req.nextUrl.pathname===DOT_ISSUER_PATH+'/register';
  try {
    const requestedScopes = dedicatedDot?dotRegistrationScopes(body.scope):typeof body.scope === 'string' ? body.scope.split(/\s+/).filter(Boolean) : [...SFI_PERSONAL_SCOPES];
    const created = createStatelessSfiDcrClient({
      name: typeof body.client_name === 'string' ? body.client_name : 'Remote MCP client',
      redirectUris,
      scopes: requestedScopes,
      tokenMethod: tokenMethod as 'none' | 'client_secret_post' | 'client_secret_basic',
      allowRefresh: grantTypes.includes('refresh_token'),
    });
    return NextResponse.json({
      client_id: created.clientId,
      ...(created.clientSecret ? { client_secret: created.clientSecret } : {}),
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_secret_expires_at: created.clientSecret ? Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60 : 0,
      redirect_uris: created.redirectUris,
      grant_types: grantTypes,
      response_types: ['code'],
      token_endpoint_auth_method: tokenMethod,
      scope: created.allowedScopes.join(' '),
    }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return oauthRegistrationError('invalid_client_metadata', error instanceof Error ? error.message : 'Client registration failed.');
  }
}
