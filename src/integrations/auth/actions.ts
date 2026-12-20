'use server'

import { redirect } from 'next/navigation'
import { checkRateLimit, rateLimitKey } from '@/integrations/auth/rateLimit'
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from '@/integrations/supabase/server'
import { readContinuityProfile } from '@/memory/data-plane/continuityPostgres'
import { authSchema } from '@/core/validation/schemas'
import { isConfiguredFounderIdentity } from '@/root/system/access/founderAuthority'

function formValue(formData: FormData, key: string) {
  return String(formData.get(key) || '')
}

function safeInternalRedirect(value: string) {
  if (!value) return '/entry'
  if (!value.startsWith('/') || value.startsWith('//')) return '/entry'
  if (
    value.startsWith('/login') ||
    value.startsWith('/signup') ||
    value.startsWith('/verify') ||
    value.startsWith('/auth/callback') ||
    value.startsWith('/auth-unavailable')
  ) return '/entry'
  return value
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function authFailure(error: unknown) {
  const value = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  return {
    status: Number(value.status ?? 0),
    code: String(value.code ?? value.name ?? 'SUPABASE_AUTH_REQUEST_FAILED'),
  };
}

async function resolvePostLoginPath(userId: string, requestedNext: string) {
  if (requestedNext !== '/entry') return requestedNext
  if (isConfiguredFounderIdentity({ userId })) return '/root'

  let primaryProfile: { role?: unknown; module_access?: unknown } | null = null
  try {
    const service = createServiceSupabaseClient()
    const primary = await service
      .from('profiles')
      .select('role,module_access')
      .eq('user_id', userId)
      .maybeSingle()
    if (!primary.error) primaryProfile = primary.data
  } catch {
    primaryProfile = null
  }

  const continuityProfile = primaryProfile
    ? null
    : await readContinuityProfile(userId).catch(() => null)
  const profile = primaryProfile ?? continuityProfile
  const access = record(profile?.module_access)
  const role = typeof profile?.role === 'string' ? profile.role.toLowerCase() : ''
  if (['operator','observer'].includes(role)
      && access.institutional_account === true && access.field === true) {
    return '/field'
  }
  return '/entry'
}

export async function registerAction(formData: FormData) {
  const input = { email: formValue(formData, 'email'), password: formValue(formData, 'password') }
  const next = safeInternalRedirect(formValue(formData, 'next'))
  const parsed = authSchema.safeParse(input)
  if (!parsed.success || parsed.data.password.length < 12) redirect(`/signup?error=entrada_invalida&next=${encodeURIComponent(next)}`)
  const limit = checkRateLimit(rateLimitKey('register', input.email), 5, 60_000)
  if (!limit.allowed) redirect(`/signup?error=rate_limit&next=${encodeURIComponent(next)}`)

  let error: unknown = null
  try {
    const supabase = await createServerSupabaseClient()
    const origin = (process.env.NEXT_PUBLIC_APP_URL || 'https://www.systemfriction.org').replace(/\/$/, '')
    const result = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: { emailRedirectTo: `${origin}/verify?next=${encodeURIComponent(next)}` }
    })
    error = result.error
  } catch (cause) {
    error = cause
  }
  if (error) {
    console.warn('SFI_SUPABASE_AUTH_SIGN_UP_FAILED', authFailure(error))
    redirect(`/signup?error=auth_unavailable&next=${encodeURIComponent(next)}`)
  }
  redirect(`/verify?state=pending&next=${encodeURIComponent(next)}`)
}

export async function loginAction(formData: FormData) {
  const input = { email: formValue(formData, 'email'), password: formValue(formData, 'password') }
  const next = safeInternalRedirect(formValue(formData, 'next'))
  const parsed = authSchema.safeParse(input)
  if (!parsed.success) redirect(`/login?error=entrada_invalida&next=${encodeURIComponent(next)}`)
  const email = parsed.data.email.trim().toLowerCase()
  const limit = checkRateLimit(rateLimitKey('login', email), 8, 60_000)
  if (!limit.allowed) redirect(`/login?error=rate_limit&next=${encodeURIComponent(next)}`)

  let userId: string | null = null
  let failure: { status: number; code: string } | null = null
  try {
    const supabase = await createServerSupabaseClient()
    const result = await supabase.auth.signInWithPassword({ email, password: parsed.data.password })
    if (result.error) failure = authFailure(result.error)
    else userId = result.data.user?.id ?? null
  } catch (error) {
    failure = authFailure(error)
  }

  if (failure) {
    console.warn('SFI_SUPABASE_AUTH_SIGN_IN_FAILED', failure)
    if (failure.status === 429) redirect(`/login?error=rate_limit&next=${encodeURIComponent(next)}`)
    if (failure.status === 402 || failure.status >= 500 || failure.status === 0) {
      redirect(`/login?error=auth_unavailable&next=${encodeURIComponent(next)}`)
    }
    redirect(`/login?error=invalid_credentials&next=${encodeURIComponent(next)}`)
  }

  if (userId) redirect(await resolvePostLoginPath(userId, next))
  console.error('SFI_SUPABASE_AUTH_SIGN_IN_RETURNED_NO_USER')
  redirect(`/login?error=auth_unavailable&next=${encodeURIComponent(next)}`)
}

export async function forgotPasswordAction(formData: FormData) {
  const email = formValue(formData, 'email').trim().toLowerCase()
  const limit = checkRateLimit(rateLimitKey('forgot', email), 4, 60_000)
  if (!limit.allowed) redirect('/forgot?error=rate_limit')
  const origin = (process.env.NEXT_PUBLIC_APP_URL || 'https://www.systemfriction.org').replace(/\/$/, '')

  try {
    const supabase = await createServerSupabaseClient()
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/reset?mode=recovery`,
    })
    if (error) throw error
  } catch (error) {
    console.warn('SFI_SUPABASE_PASSWORD_RECOVERY_FAILED', authFailure(error))
    redirect('/forgot?error=auth_unavailable')
  }
  redirect('/forgot?state=sent')
}

export async function logoutAction() {
  try {
    const supabase = await createServerSupabaseClient()
    const { error } = await supabase.auth.signOut()
    if (error) console.warn('SFI_SUPABASE_SIGN_OUT_FAILED', authFailure(error))
  } catch (error) {
    console.warn('SFI_SUPABASE_SIGN_OUT_FAILED', authFailure(error))
  }
  redirect('/')
}
