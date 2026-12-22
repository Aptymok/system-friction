export function tryNormalizeSupabaseUrl(value?: string | null) {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function normalizeSupabaseUrl(value: string) {
  const normalized = tryNormalizeSupabaseUrl(value);
  if (!normalized) throw new Error('Invalid supabaseUrl: Must be a valid HTTP or HTTPS URL.');
  return normalized;
}

export function supabaseCookieOptions(requestHostname?: string) {
  const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL || 'https://www.systemfriction.org';
  let sharedDomain = false;
  try {
    const hostname = (requestHostname || new URL(configuredOrigin).hostname).toLowerCase().split(':')[0];
    sharedDomain = hostname === 'systemfriction.org' || hostname.endsWith('.systemfriction.org');
  } catch {
    sharedDomain = false;
  }

  return {
    ...(sharedDomain ? { domain: '.systemfriction.org' } : {}),
    path: '/',
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
  };
}
