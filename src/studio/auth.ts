import { NextResponse } from 'next/server';
import { createServerSupabaseClient, createServiceSupabaseClient } from '@/integrations/supabase/server';
import { findInstitutionalMember } from '@/root/system/access/institutionalMembers';
import { hasVerifiedEmail, isConfiguredFounderIdentity } from '@/root/system/access/founderAuthority';

/**
 * Shared Studio API guard. Mirrors the proxy's /studio rule
 * (src/proxy.ts isStudioRouteUser) so page and API stop disagreeing:
 * founder/root, module_access.studio|simulator, registered institutional
 * member with studio module, or STUDIO_AUTHORIZED_EMAILS. Verified email
 * is required, as in the existing evaluate/cultural-lens guards.
 */
export async function authorizeStudio() {
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return { ok: false as const, response: NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 }) };
  }
  if (!hasVerifiedEmail(user)) {
    return { ok: false as const, response: NextResponse.json({ ok: false, error: 'email_verification_required' }, { status: 403 }) };
  }

  let role: string | null = null;
  let moduleAccess: Record<string, unknown> | null = null;
  try {
    const service = createServiceSupabaseClient();
    const { data: profile } = await service
      .from('profiles')
      .select('role,module_access')
      .eq('user_id', user.id)
      .maybeSingle();
    role = typeof profile?.role === 'string' ? profile.role : null;
    moduleAccess = profile?.module_access && typeof profile.module_access === 'object'
      ? profile.module_access as Record<string, unknown>
      : null;
  } catch {
    role = null;
    moduleAccess = null;
  }

  const allowedEmails = (process.env.STUDIO_AUTHORIZED_EMAILS || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  const allowed =
    isConfiguredFounderIdentity({ userId: user.id, email: user.email }) ||
    role === 'root' ||
    role === 'system' ||
    moduleAccess?.studio === true ||
    moduleAccess?.simulator === true ||
    findInstitutionalMember(user.email)?.modules.studio === true ||
    Boolean(user.email && allowedEmails.includes(user.email.toLowerCase()));

  if (!allowed) {
    return { ok: false as const, response: NextResponse.json({ ok: false, error: 'studio_forbidden' }, { status: 403 }) };
  }
  return { ok: true as const, user };
}
