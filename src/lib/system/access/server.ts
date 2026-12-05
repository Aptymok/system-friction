import 'server-only';

import { redirect } from 'next/navigation';
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
  getVerifiedServerUser,
  getVerifiedNeonServerUser,
  SfiAuthUnavailableError,
} from '@/runtime/supabase/server';
import { findInstitutionalMember } from './institutionalMembers';
import { hasVerifiedEmail, resolveFounderAuthority } from './founderAuthority';
import {
  readContinuityFieldCaseOwner,
  readContinuityInstitutionalAccountGrantByEmail,
  readContinuityMemberWorkspaceCounts,
  readContinuityProfile,
  readContinuityProfileByEmail,
  readContinuityStudioObjectOwner,
} from '@/lib/sfi/continuityPostgres';

export class AccessDeniedError extends Error {
  constructor(
    public readonly status: 401 | 403 | 404 | 503,
    public readonly code: 'AUTH_REQUIRED' | 'AUTH_UNAVAILABLE' | 'FOUNDER_REQUIRED' | 'EMAIL_VERIFICATION_REQUIRED' | 'FIELD_USER_REQUIRED' | 'SFI_MEMBER_REQUIRED' | 'OWNER_REQUIRED' | 'NOT_FOUND',
    message: string,
  ) {
    super(message);
    this.name = 'AccessDeniedError';
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function institutionalModuleAccess(
  member: NonNullable<ReturnType<typeof findInstitutionalMember>>,
  current?: unknown,
) {
  return {
    ...record(current),
    display_title: member.title,
    observatory: member.modules.observatory,
    planner: member.modules.field,
    simulator: member.modules.studio,
    social: member.modules.worldField,
    field: member.modules.field,
    studio: member.modules.studio,
    world_field: member.modules.worldField,
    root: member.modules.root,
    root_observe: member.modules.root,
    full_access: false,
    executor: false,
    root_execution: false,
    governance_write: false,
    sovereign_actions: false,
    canonical_promotion: false,
  };
}

function personalModuleAccess(current?: unknown) {
  return {
    ...record(current),
    field: true,
    studio: true,
    personal_lab: true,
    personal_cognitive: true,
    external_agent: true,
    root: false,
    root_observe: false,
    full_access: false,
    executor: false,
    root_execution: false,
    governance_write: false,
    sovereign_actions: false,
    canonical_promotion: false,
  };
}

function defaultAlias(user: { email?: string | null }) {
  const local = user.email?.split('@')[0]?.trim();
  return local || 'member';
}

export async function requireAuthenticatedUser() {
  const supabase = await createServerSupabaseClient();
  let primaryUnavailable: SfiAuthUnavailableError | null = null;

  try {
    const user = await getVerifiedServerUser(supabase);
    if (user) return { supabase, user, authProvider: 'supabase' as const };
  } catch (error) {
    if (error instanceof SfiAuthUnavailableError) {
      primaryUnavailable = error;
    } else {
      throw error;
    }
  }

  try {
    const user = await getVerifiedNeonServerUser();
    if (user) return { supabase, user, authProvider: 'neon' as const };
  } catch (error) {
    if (error instanceof SfiAuthUnavailableError) {
      throw new AccessDeniedError(
        503,
        'AUTH_UNAVAILABLE',
        `Authentication providers are temporarily unavailable: ${error.message}`,
      );
    }
    throw error;
  }

  if (primaryUnavailable) {
    throw new AccessDeniedError(
      503,
      'AUTH_UNAVAILABLE',
      'Primary authentication is unavailable and no valid continuity session was found.',
    );
  }

  throw new AccessDeniedError(401, 'AUTH_REQUIRED', 'Authentication is required.');
}

export async function hasActiveInstitutionalAccountGrant(user: { id: string; email?: string | null }) {
  const email = user.email?.trim().toLowerCase();
  if (!email) return false;

  const service = createServiceSupabaseClient();
  const grant = await service
    .from('sfi_account_access_grants')
    .select('user_id,status')
    .eq('email', email)
    .maybeSingle();

  if (grant.error) {
    const continuityGrant = await readContinuityInstitutionalAccountGrantByEmail(email).catch(() => null);
    if (continuityGrant) {
      return Boolean(
        continuityGrant.status === 'ACTIVE' &&
        continuityGrant.user_id === user.id
      );
    }
    throw new AccessDeniedError(
      503,
      'AUTH_UNAVAILABLE',
      `Institutional account grant state is temporarily unavailable: ${grant.error.message}`,
    );
  }

  return Boolean(
    grant.data &&
    grant.data.status === 'ACTIVE' &&
    grant.data.user_id === user.id
  );
}

async function ensureFieldProfile(user: { id: string; email?: string | null }, displayName: string) {
  const service = createServiceSupabaseClient();
  const existing = await service
    .from('field_profiles')
    .select('user_id,display_name')
    .eq('user_id', user.id)
    .maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) {
    if (existing.data.display_name !== displayName) {
      const updated = await service.from('field_profiles')
        .update({ display_name: displayName })
        .eq('user_id', user.id);
      if (updated.error) throw updated.error;
    }
    return;
  }
  const inserted = await service.from('field_profiles').insert({
    user_id: user.id,
    display_name: displayName,
  });
  if (inserted.error) throw inserted.error;
}

async function readOrProvisionUserProfile(user: { id: string; email?: string | null }) {
  const member = findInstitutionalMember(user.email);
  const service = createServiceSupabaseClient();
  const existing = await service
    .from('profiles')
    .select('user_id,alias,email,role,module_access,subscription_tier')
    .eq('user_id', user.id)
    .maybeSingle();

  if (existing.error) {
    const continuityProfile =
      await readContinuityProfile(user.id).catch(() => null)
      ?? (user.email ? await readContinuityProfileByEmail(user.email).catch(() => null) : null);

    if (!continuityProfile) throw existing.error;
    return { profile: continuityProfile, member };
  }

  if (existing.data && member) {
    const desiredAccess = institutionalModuleAccess(member, existing.data.module_access);
    const currentAccess = record(existing.data.module_access);
    const accessKeys = [
      'display_title','observatory','planner','simulator','social','field','studio','world_field','root','root_observe',
      'full_access','executor','root_execution','governance_write','sovereign_actions','canonical_promotion',
    ] as const;
    const requiresReconcile =
      existing.data.alias !== member.displayName ||
      existing.data.email !== member.email ||
      existing.data.role !== member.role ||
      existing.data.subscription_tier !== 'enterprise' ||
      accessKeys.some((key) => currentAccess[key] !== desiredAccess[key]);

    let profile = existing.data;
    if (requiresReconcile) {
      const reconciled = await service
        .from('profiles')
        .update({
          alias: member.displayName,
          email: member.email,
          role: member.role,
          subscription_tier: 'enterprise',
          module_access: desiredAccess,
          last_seen_at: new Date().toISOString(),
        })
        .eq('user_id', user.id)
        .select('user_id,alias,email,role,module_access,subscription_tier')
        .single();

      if (reconciled.error || !reconciled.data) {
        throw reconciled.error ?? new Error('SFI member profile could not be reconciled.');
      }
      profile = reconciled.data;
    }

    await ensureFieldProfile(user, member.displayName);
    return { profile, member };
  }

  if (existing.data) {
    await ensureFieldProfile(user, String(existing.data.alias || defaultAlias(user)));
    return { profile: existing.data, member };
  }

  if (member) {
    const inserted = await service
      .from('profiles')
      .insert({
        user_id: user.id,
        alias: member.displayName,
        email: member.email,
        role: member.role,
        subscription_tier: 'enterprise',
        module_access: institutionalModuleAccess(member),
        last_seen_at: new Date().toISOString(),
      })
      .select('user_id,alias,email,role,module_access,subscription_tier')
      .single();

    if (inserted.error || !inserted.data) throw inserted.error ?? new Error('SFI member profile could not be created.');
    await ensureFieldProfile(user, member.displayName);
    return { profile: inserted.data, member };
  }

  const alias = defaultAlias(user);
  const inserted = await service
    .from('profiles')
    .insert({
      user_id: user.id,
      alias,
      email: user.email ?? null,
      role: 'operator',
      subscription_tier: 'solo',
      module_access: personalModuleAccess(),
      last_seen_at: new Date().toISOString(),
    })
    .select('user_id,alias,email,role,module_access,subscription_tier')
    .single();
  if (inserted.error || !inserted.data) throw inserted.error ?? new Error('Personal SFI profile could not be created.');
  await ensureFieldProfile(user, alias);
  return { profile: inserted.data, member: null };
}

export async function requireUserProfile() {
  const context = await requireAuthenticatedUser();
  const resolved = await readOrProvisionUserProfile(context.user);
  return { ...context, profile: resolved.profile, member: resolved.member };
}

export async function requireSfiMember() {
  const context = await requireUserProfile();
  const role = String(context.profile.role || '').toLowerCase();
  const access = record(context.profile.module_access);
  const activeInstitutionalAccount = access.institutional_account === true
    ? await hasActiveInstitutionalAccountGrant(context.user)
    : false;
  const institutional = Boolean(context.member) || role === 'root' || role === 'system' || activeInstitutionalAccount;
  if (!institutional) {
    throw new AccessDeniedError(403, 'SFI_MEMBER_REQUIRED', 'An active SFI institutional membership or governed institutional account access grant is required.');
  }
  return context;
}

async function readMemberWorkspaceCounts(supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>, userId: string) {
  const [cases, objects, returns] = await Promise.all([
    supabase.from('field_cases').select('id', { count: 'exact', head: true }).eq('owner_id', userId).is('deleted_at', null),
    supabase.from('studio_objects').select('id', { count: 'exact', head: true }).eq('owner_id', userId),
    supabase.from('field_returns').select('id', { count: 'exact', head: true }).eq('owner_id', userId).is('returned_at', null),
  ]);
  const primaryWarnings = [cases.error?.message, objects.error?.message, returns.error?.message].filter((v): v is string => Boolean(v));
  if (primaryWarnings.length === 0) {
    return { caseCount: cases.count ?? 0, objectCount: objects.count ?? 0, pendingReturnCount: returns.count ?? 0, warnings: [] };
  }
  try {
    const continuity = await readContinuityMemberWorkspaceCounts(userId);
    return { ...continuity, warnings: primaryWarnings };
  } catch (error) {
    return {
      caseCount: cases.count ?? 0,
      objectCount: objects.count ?? 0,
      pendingReturnCount: returns.count ?? 0,
      warnings: [...primaryWarnings, `continuity_read_failed:${error instanceof Error ? error.message : String(error)}`],
    };
  }
}

function authFailureRedirect(error: AccessDeniedError, nextPath: string) {
  const encoded = encodeURIComponent(nextPath);
  if (error.status === 401) redirect(`/login?next=${encoded}`);
  if (error.status === 503) redirect(`/auth-unavailable?next=${encoded}`);
}

export async function requireSfiMemberPage(nextPath = '/member') {
  try {
    const context = await requireSfiMember();
    const workspace = await readMemberWorkspaceCounts(context.supabase, context.user.id);
    return { ...context, workspace };
  } catch (error) {
    if (error instanceof AccessDeniedError) authFailureRedirect(error, nextPath);
    redirect('/unauthorized');
  }
}

export async function requireFieldUser() {
  const context = await requireUserProfile();
  if (!context.profile) {
    throw new AccessDeniedError(403, 'FIELD_USER_REQUIRED', 'A FIELD profile is required.');
  }
  return context;
}

export async function requireFounder() {
  const context = await requireAuthenticatedUser();
  if (!hasVerifiedEmail(context.user)) {
    throw new AccessDeniedError(403, 'EMAIL_VERIFICATION_REQUIRED', 'A verified email address is required for Founder authority.');
  }
  const configuredAuthority = resolveFounderAuthority({
    userId: context.user.id,
    email: context.user.email,
    profile: null,
  });

  const service = createServiceSupabaseClient();
  const { data: primaryProfile, error: profileError } = await service
    .from('profiles')
    .select('role,module_access')
    .eq('user_id', context.user.id)
    .maybeSingle();

  let profile = primaryProfile;
  if (profileError) {
    profile = await readContinuityProfile(context.user.id).catch(() => null) as typeof primaryProfile;
    if (!profile && configuredAuthority.isFounder) {
      return { ...context, profile: null, founderAuthoritySource: configuredAuthority.source };
    }
    if (!profile) {
      throw new AccessDeniedError(
        503,
        'AUTH_UNAVAILABLE',
        `Founder authorization context is temporarily unavailable: ${profileError.message}`,
      );
    }
  }

  const authority = resolveFounderAuthority({
    userId: context.user.id,
    email: context.user.email,
    profile,
  });

  if (!authority.isFounder) {
    throw new AccessDeniedError(403, 'FOUNDER_REQUIRED', 'Founder authorization is required.');
  }

  return { ...context, profile, founderAuthoritySource: authority.source };
}

export async function requireFounderPage(nextPath = '/root') {
  try {
    return await requireFounder();
  } catch (error) {
    if (error instanceof AccessDeniedError) authFailureRedirect(error, nextPath);
    redirect('/unauthorized');
  }
}

export async function requireCaseOwner(caseId: string) {
  const context = await requireFieldUser();
  const { data: fieldCase, error } = await context.supabase
    .from('field_cases')
    .select('id, owner_id')
    .eq('id', caseId)
    .maybeSingle();

  let resolvedFieldCase = fieldCase as { id: string; owner_id: string } | null;
  if (error) {
    const continuityCase = await readContinuityFieldCaseOwner(caseId).catch(() => null);
    resolvedFieldCase = continuityCase
      ? { id: String(continuityCase.id), owner_id: String(continuityCase.owner_id) }
      : null;
  }
  if (!resolvedFieldCase) {
    throw new AccessDeniedError(404, 'NOT_FOUND', 'FIELD case not found.');
  }
  if (resolvedFieldCase.owner_id !== context.user.id) {
    throw new AccessDeniedError(403, 'OWNER_REQUIRED', 'Case ownership is required.');
  }
  return { ...context, fieldCase: resolvedFieldCase };
}

export async function requireObjectOwner(objectId: string) {
  const context = await requireAuthenticatedUser();
  const service = createServiceSupabaseClient();
  const { data: object, error } = await service
    .from('studio_objects')
    .select('id, owner_id')
    .eq('id', objectId)
    .maybeSingle();

  let resolvedObject = object as { id: string; owner_id: string | null } | null;
  if (error) {
    const continuityObject = await readContinuityStudioObjectOwner(objectId).catch(() => null);
    resolvedObject = continuityObject
      ? { id: String(continuityObject.id), owner_id: continuityObject.owner_id ? String(continuityObject.owner_id) : null }
      : null;
  }
  if (!resolvedObject) {
    throw new AccessDeniedError(404, 'NOT_FOUND', 'Studio object not found.');
  }
  if (!resolvedObject.owner_id || resolvedObject.owner_id !== context.user.id) {
    try {
      await requireFounder();
    } catch {
      throw new AccessDeniedError(403, 'OWNER_REQUIRED', 'Object ownership is required.');
    }
  }
  return { ...context, object: resolvedObject };
}

export async function requirePublicationAuthority() {
  return requireFounder();
}
