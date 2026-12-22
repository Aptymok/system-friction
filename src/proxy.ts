import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { normalizeSupabaseUrl, supabaseCookieOptions } from '@/integrations/supabase/url'
import { findInstitutionalMember } from '@/root/system/access/institutionalMembers'
import { hasVerifiedEmail, isConfiguredFounderIdentity } from '@/root/system/access/founderAuthority'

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
  '/field',
  '/studio',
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

function clearRetiredNeonSessionCookie(response: NextResponse) {
  // Expire the former host-only cookie. It is never read or accepted as identity.
  response.cookies.set('sfi_neon_auth_session', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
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
  const { pathname } = request.nextUrl

  // www is the canonical SFI origin. The shared cookie domain keeps the
  // Supabase session intact if an older link arrives on the apex host.
  if (request.nextUrl.hostname === 'systemfriction.org') {
    const canonical = request.nextUrl.clone()
    canonical.protocol = 'https:'
    canonical.host = 'www.systemfriction.org'
    return clearRetiredNeonSessionCookie(NextResponse.redirect(canonical, 308))
  }

  if (pathname === '/field/world-observatory') {
    return NextResponse.rewrite(new URL('/observatory', request.url))
  }

  let response = clearRetiredNeonSessionCookie(NextResponse.next({ request }))
  response.headers.set('X-Frame-Options', permitsRootInternalFrame(pathname) ? 'SAMEORIGIN' : 'DENY')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')

  if (pathname === '/' || pathname.startsWith('/llms')) {
    response.headers.set('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400')
  }
  if (pathname.startsWith('/root') || pathname.startsWith('/field') || pathname.startsWith('/studio')) {
    response.headers.set('Cache-Control', 'no-store, must-revalidate')
  }

  if (pathname.startsWith('/api/world-vector')) return response
  const requiresSession = pathname.startsWith('/root') || pathname.startsWith('/studio')
  if (!requiresSession) return response

  if (pathname.startsWith('/studio') && isLocalStudioBypass(request)) {
    response.headers.set('X-SFI-Auth-Bypass', 'local-studio')
    return response
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseKey) return redirectToAuthUnavailable(request)

  let supabase: ReturnType<typeof createServerClient>
  try {
    supabase = createServerClient(normalizeSupabaseUrl(supabaseUrl), supabaseKey, {
      cookieOptions: supabaseCookieOptions(request.nextUrl.hostname),
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          const previousCookies = response.cookies.getAll()
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          const forwarded = NextResponse.next({ request })
          response.headers.forEach((value, name) => {
            if (name !== 'set-cookie' && !name.startsWith('x-middleware-')) forwarded.headers.set(name, value)
          })
          previousCookies.forEach(cookie => forwarded.cookies.set(cookie))
          cookiesToSet.forEach(({ name, value, options }) => forwarded.cookies.set(name, value, options))
          response = forwarded
        },
      },
    })
  } catch (error) {
    console.error('SFI_SUPABASE_PROXY_CLIENT_UNAVAILABLE', { message: authErrorText(error) })
    return redirectToAuthUnavailable(request)
  }

  let identity: SessionIdentity | null = null
  let authUnavailable = false
  try {
    const claimsResult = await supabase.auth.getClaims()
    const claims = claimsResult.data?.claims as Record<string, unknown> | undefined
    const subject = typeof claims?.sub === 'string' ? claims.sub : null
    if (claimsResult.error) {
      if (!isMissingSessionError(claimsResult.error)) authUnavailable = true
    } else if (subject) {
      const verified = await supabase.auth.getUser()
      if (verified.error) {
        authUnavailable = true
      } else if (verified.data.user?.id === subject) {
        const user = verified.data.user
        identity = { id: user.id, email: user.email ?? null, emailVerified: hasVerifiedEmail(user) }
      } else {
        authUnavailable = true
      }
    }
  } catch (error) {
    if (!isMissingSessionError(error)) {
      authUnavailable = true
      console.error('SFI_SUPABASE_PROXY_SESSION_CHECK_FAILED', { message: authErrorText(error) })
    }
  }

  const withSessionCookies = (redirect: NextResponse) => {
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie))
    redirect.headers.set('Cache-Control', 'no-store, must-revalidate')
    return redirect
  }
  if (!identity && authUnavailable) return withSessionCookies(redirectToAuthUnavailable(request))
  if (!identity) return withSessionCookies(redirectToLoginWithNext(request))

  if (pathname.startsWith('/root')) {
    if (!identity.emailVerified) {
      return withSessionCookies(NextResponse.redirect(new URL('/unauthorized?reason=email_verification_required', request.url)))
    }
    const member = findInstitutionalMember(identity.email)
    const rootAllowed = isRootRouteUser(identity.id, null, identity.email, identity.emailVerified)
    const registeredObserverAllowed = member?.modules.root === true
    if (rootAllowed || registeredObserverAllowed) return response

    // Institutional observers invited through /root/access get
    // role='observer' + module_access.root_observe=true at activation
    // (src/app/api/account/activate/route.ts), and /root/discovery already
    // guards itself with requireRootObserverPage. The proxy was the only
    // layer blocking them. Open exactly that read surface to them — never
    // Root as a whole: /root/access and /root/evidence-review stay
    // founder-only, as their own page guards require.
    if (pathname === '/root/discovery' || pathname.startsWith('/root/discovery/')) {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role,module_access')
        .eq('user_id', identity.id)
        .maybeSingle()
      if (profileError) return withSessionCookies(redirectToAuthUnavailable(request))
      const invitedObserverAllowed =
        profile?.role === 'observer' &&
        hasEnabledModule(profile?.module_access as ModuleAccess, 'root_observe')
      if (invitedObserverAllowed) return response
    }

    return withSessionCookies(NextResponse.redirect(new URL('/unauthorized', request.url)))
  }

  if (pathname.startsWith('/studio')) {
    if (!identity.emailVerified) {
      return withSessionCookies(NextResponse.redirect(new URL('/unauthorized?reason=email_verification_required', request.url)))
    }
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role,module_access')
      .eq('user_id', identity.id)
      .maybeSingle()
    const allowedWithoutProfile = isStudioRouteUser(identity.id, null, identity.email, null, identity.emailVerified)
    if (profileError && !allowedWithoutProfile) return withSessionCookies(redirectToAuthUnavailable(request))
    if (!isStudioRouteUser(identity.id, profile?.role, identity.email, profile?.module_access as ModuleAccess, identity.emailVerified)) {
      return withSessionCookies(NextResponse.redirect(new URL('/unauthorized', request.url)))
    }
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
