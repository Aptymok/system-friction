import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { normalizeSupabaseUrl } from '@/runtime/supabase/url'
import { readContinuityProfileByEmail } from '@/lib/sfi/continuityPostgres'
import { findInstitutionalMember } from '@/lib/system/access/institutionalMembers'
import { canonicalFounderUserId, hasVerifiedEmail, isConfiguredFounderIdentity } from '@/lib/system/access/founderAuthority'

const AUTH_COOKIE_NAMES = ['sb-access-token', 'sb-refresh-token', 'supabase-auth-token']
const SFI_NEON_SESSION_COOKIE = 'sfi_neon_auth_session'
const DEFAULT_NEON_AUTH_BASE_URL =
  'https://ep-aged-fog-awnq9sns.neonauth.c-12.us-east-1.aws.neon.tech/sfi_continuity/auth'
const SFI_NEON_TRUSTED_ORIGINS = new Set([
  'https://systemfriction.org',
  'https://www.systemfriction.org',
])

const ROOT_INTERNAL_FRAME_PREFIXES = [
  '/root/institutionalization',
  '/root/reports',
  '/root/readiness',
  '/root/agents',
  '/root/cognitive-twin',
  '/root/predictions',
  '/root/attractor',
  '/root/longitudinal',
  '/root/decisions',
  '/root/readiness',
  '/field',
  '/studio',
  '/field',
  '/library',
] as const

type ModuleAccess = Record<string, unknown> | null | undefined
type SessionIdentity = { id: string; email: string | null; emailVerified: boolean }

function authErrorText(error: unknown) {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message?: unknown }).message ?? '')
  }
  return String(error || '')
}

function isMissingSessionError(error: unknown) {
  const message = authErrorText(error).toLowerCase()
  return (
    message.includes('auth session missing') ||
    message.includes('session missing') ||
    message.includes('refresh token not found') ||
    message.includes('refresh_token_not_found') ||
    message.includes('invalid refresh token')
  )
}

function clearSupabaseAuthCookies(response: NextResponse, request: NextRequest) {
  const names = new Set(AUTH_COOKIE_NAMES)
  request.cookies.getAll().forEach((cookie) => {
    if (cookie.name.startsWith('sb-') || cookie.name.includes('supabase')) names.add(cookie.name)
  })
  names.forEach((name) => response.cookies.delete(name))
}

function isRootRouteUser(userId?: string | null, role?: string | null, email?: string | null, emailVerified = false) {
  return emailVerified && (
    isConfiguredFounderIdentity({ userId, email }) ||
    role === 'root' ||
    role === 'system'
  )
}

function hasEnabledModule(moduleAccess: ModuleAccess, ...keys: string[]) {
  if (!moduleAccess || typeof moduleAccess !== 'object') return false
  return keys.some((key) => moduleAccess[key] === true)
}

function isStudioRouteUser(
  userId?: string | null,
  role?: string | null,
  email?: string | null,
  moduleAccess?: ModuleAccess,
  emailVerified = false,
) {
  if (!emailVerified) return false
  if (isRootRouteUser(userId, role, email, emailVerified)) return true
  if (hasEnabledModule(moduleAccess, 'studio', 'simulator')) return true
  if (findInstitutionalMember(email)?.modules.studio === true) return true

  const allowed = (process.env.STUDIO_AUTHORIZED_EMAILS || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
  return Boolean(email && allowed.includes(email.toLowerCase()))
}

function neonAuthBaseUrl() {
  return (process.env.NEON_AUTH_BASE_URL || DEFAULT_NEON_AUTH_BASE_URL).replace(/\/$/, '')
}

function neonRequestOrigin() {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')
  return SFI_NEON_TRUSTED_ORIGINS.has(configured)
    ? configured
    : 'https://systemfriction.org'
}

function decodeNeonSessionCookie(encoded: string) {
  try {
    return Buffer.from(encoded, 'base64url').toString('utf8')
  } catch {
    return null
  }
}

async function readNeonProxyIdentity(request: NextRequest): Promise<SessionIdentity | null> {
  const encoded = request.cookies.get(SFI_NEON_SESSION_COOKIE)?.value
  if (!encoded) return null

  const sessionCookie = decodeNeonSessionCookie(encoded)
  if (!sessionCookie) return null

  const authResponse = await fetch(`${neonAuthBaseUrl()}/get-session`, {
    method: 'GET',
    headers: {
      Cookie: sessionCookie,
      Origin: neonRequestOrigin(),
    },
    cache: 'no-store',
  })

  if (authResponse.status === 401 || authResponse.status === 403) return null
  if (!authResponse.ok) {
    throw new Error(`neon_proxy_session_read_failed:${authResponse.status}`)
  }

  const body = await authResponse.json().catch(() => null) as
    | { user?: { id?: string; email?: string; emailVerified?: boolean; email_verified?: boolean; emailVerifiedAt?: string; email_verified_at?: string } | null }
    | null
  const email = body?.user?.email?.trim().toLowerCase()
  if (!email) return null
  const emailVerified = body?.user?.emailVerified === true
    || body?.user?.email_verified === true
    || Boolean(body?.user?.emailVerifiedAt || body?.user?.email_verified_at)

  const founderUserId = emailVerified ? canonicalFounderUserId({ email }) : null
  const profile = founderUserId
    ? null
    : await readContinuityProfileByEmail(email).catch(() => null)
  const canonicalUserId = founderUserId
    ?? (typeof profile?.user_id === 'string' ? profile.user_id : null)
  if (!canonicalUserId) return null

  return { id: canonicalUserId, email, emailVerified }
}

function requestedPath(request: NextRequest) {
  return `${request.nextUrl.pathname}${request.nextUrl.search}`
}

function redirectToLoginWithNext(request: NextRequest, error?: string) {
  const loginUrl = new URL('/login', request.url)
  loginUrl.searchParams.set('next', requestedPath(request))
  if (error) loginUrl.searchParams.set('error', error)
  return NextResponse.redirect(loginUrl)
}

function redirectToAuthUnavailable(request: NextRequest) {
  const unavailableUrl = new URL('/auth-unavailable', request.url)
  unavailableUrl.searchParams.set('next', requestedPath(request))
  return NextResponse.redirect(unavailableUrl)
}

function isLocalStudioBypass(request: NextRequest) {
  if (process.env.SFI_LOCAL_STUDIO_AUTH_BYPASS !== 'true') return false
  const host = request.nextUrl.hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0'
}

function permitsRootInternalFrame(pathname: string) {
  return ROOT_INTERNAL_FRAME_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next()
  const { pathname } = request.nextUrl

  if (pathname === '/field/world-observatory') {
    return NextResponse.rewrite(new URL('/observatory', request.url))
  }

  response.headers.set('X-Frame-Options', permitsRootInternalFrame(pathname) ? 'SAMEORIGIN' : 'DENY')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')

  if (pathname === '/' || pathname.startsWith('/llms')) {
    response.headers.set('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400')
  }

  if (pathname.startsWith('/root') || pathname.startsWith('/field') || pathname.startsWith('/studio')) {
    response.headers.set('Cache-Control', 'no-store, must-revalidate')
  }

  const isWorldVectorAgentRoute = pathname.startsWith('/api/world-vector')
  if (isWorldVectorAgentRoute) return response

  const requiresSession = pathname.startsWith('/root') || pathname.startsWith('/studio')
  if (!requiresSession) return response

  if (pathname.startsWith('/studio') && isLocalStudioBypass(request)) {
    response.headers.set('X-SFI-Auth-Bypass', 'local-studio')
    return response
  }

  let identity: SessionIdentity | null = null;
  let primaryAuthUnavailable = false;
  let continuityAuthUnavailable = false;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let supabase: ReturnType<typeof createServerClient> | null = null;

  // Neon is an independent first-class session provider. Missing browser/server
  // Supabase configuration must not short-circuit Neon cookie verification.
  if (supabaseUrl && supabaseKey) {
    supabase = createServerClient(normalizeSupabaseUrl(supabaseUrl), supabaseKey, {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value)
            response.cookies.set(name, value, options)
          })
        },
      },
    })

    try {
      const result = await supabase.auth.getClaims()
      const claims = result.data?.claims as Record<string, unknown> | undefined
      const subject = typeof claims?.sub === 'string' ? claims.sub : null
      const email = typeof claims?.email === 'string' ? claims.email : null

      if (result.error && isMissingSessionError(result.error)) {
        clearSupabaseAuthCookies(response, request)
      } else if (result.error) {
        primaryAuthUnavailable = true
      } else if (subject) {
        const verifiedUserResult = await supabase.auth.getUser()
        const verifiedUser = !verifiedUserResult.error && verifiedUserResult.data.user?.id === subject
          ? verifiedUserResult.data.user
          : null
        if (verifiedUserResult.error && !isMissingSessionError(verifiedUserResult.error)) primaryAuthUnavailable = true
        if (verifiedUser) identity = { id: subject, email: verifiedUser.email ?? email, emailVerified: hasVerifiedEmail(verifiedUser) }
      }
    } catch (error) {
      if (isMissingSessionError(error)) {
        clearSupabaseAuthCookies(response, request)
      } else {
        primaryAuthUnavailable = true
      }
    }
  }

  // Neon continuity authentication must be attempted even when Supabase is
  // unconfigured or has no active session. Both providers resolve the same
  // server-side identity contract before a protected route is admitted.
  if (!identity) {
    try {
      identity = await readNeonProxyIdentity(request)
    } catch {
      continuityAuthUnavailable = true
    }
  }

  if (!identity && (primaryAuthUnavailable || continuityAuthUnavailable)) {
    return redirectToAuthUnavailable(request)
  }
  if (!identity) return redirectToLoginWithNext(request)

  if (pathname.startsWith('/root')) {
    if (!identity.emailVerified) return NextResponse.redirect(new URL('/unauthorized?reason=email_verification_required', request.url))
    const member = findInstitutionalMember(identity.email)
    const rootAllowed = isRootRouteUser(identity.id, null, identity.email, identity.emailVerified)
    const observerAllowed = member?.modules.root === true
    if (!rootAllowed && !observerAllowed) return NextResponse.redirect(new URL('/unauthorized', request.url))
    return response
  }

  if (pathname.startsWith('/studio')) {
    if (!supabase) return redirectToAuthUnavailable(request)
    if (!identity.emailVerified) return NextResponse.redirect(new URL('/unauthorized?reason=email_verification_required', request.url))
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role,module_access')
      .eq('user_id', identity.id)
      .maybeSingle()

    const allowedWithoutProfile = isStudioRouteUser(identity.id, null, identity.email, null, identity.emailVerified)
    if (profileError && !allowedWithoutProfile) return redirectToAuthUnavailable(request)

    if (!isStudioRouteUser(identity.id, profile?.role, identity.email, profile?.module_access as ModuleAccess, identity.emailVerified)) {
      return NextResponse.redirect(new URL('/unauthorized', request.url))
    }
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
