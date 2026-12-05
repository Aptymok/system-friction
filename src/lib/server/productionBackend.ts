import { NextResponse } from 'next/server';
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
  getVerifiedServerUser,
  getVerifiedNeonServerUser,
  SfiAuthUnavailableError,
} from '@/runtime/supabase/server';
import { findInstitutionalMember } from '@/lib/system/access/institutionalMembers';
import { hasVerifiedEmail, isConfiguredFounderIdentity, resolveFounderAuthority } from '@/lib/system/access/founderAuthority';
import { hasActiveInstitutionalAccountGrant } from '@/lib/system/access/server';
import { readContinuityProfile, readContinuityProfileByEmail } from '@/lib/sfi/continuityPostgres';
import { readActorNodeProjection } from '@/lib/server/actorNodeProjection';

export const PRODUCTION_APP_URL =
  process.env.NEXT_PUBLIC_APP_URL || 'https://systemfriction.org';

export const SFI_FOUNDER_IDENTITY = {
  displayName: 'Juan Antonio Marín Liera',
  title: 'Founder — System Friction Institute',
} as const;

export const ROOT_ENTITLEMENTS = {
  full_access: true,
  cognitive_twin: true,
  orchestrator: true,
  telemetry: true,
  media_room: true,
  amv: true,
  experimental: true,
  display_title: SFI_FOUNDER_IDENTITY.title,
};

export function isRootRole(role?: string | null) {
  return role === 'root' || role === 'system';
}

export function isInstitutionalObserverRole(role?: string | null) {
  return role === 'observer';
}

export function isRootUser(
  role?: string | null,
  email?: string | null,
  emailVerified = false,
) {
  return emailVerified && (
    isRootRole(role) ||
    isConfiguredFounderIdentity({ email })
  );
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function isRegisteredInstitutionalRootObserver(email?: string | null) {
  const member = findInstitutionalMember(email);
  return Boolean(member && member.modules.root === true);
}

export function canObserveRoot(
  role?: string | null,
  email?: string | null,
  emailVerified = false,
) {
  return emailVerified && (
    isRootUser(role, email, emailVerified) ||
    isInstitutionalObserverRole(role) ||
    isRegisteredInstitutionalRootObserver(email)
  );
}

export async function getServerUserContext() {
  const supabase = await createServerSupabaseClient();
  const service = createServiceSupabaseClient();

  let user = null;
  let primaryAuthError: string | null = null;
  try {
    user = await getVerifiedServerUser(supabase);
  } catch (error) {
    if (error instanceof SfiAuthUnavailableError) {
      primaryAuthError = error.message;
    } else {
      throw error;
    }
  }

  if (!user) {
    try {
      user = await getVerifiedNeonServerUser();
    } catch (error) {
      if (error instanceof SfiAuthUnavailableError) {
        return {
          supabase,
          service,
          user: null,
          profile: null,
          isRoot: false,
          canObserveRoot: false,
          authState: 'unavailable' as const,
          authError: error.message,
        };
      }
      throw error;
    }
  }

  if (!user) {
    if (primaryAuthError) {
      return {
        supabase,
        service,
        user: null,
        profile: null,
        isRoot: false,
        canObserveRoot: false,
        authState: 'unavailable' as const,
        authError: primaryAuthError,
      };
    }
    return {
      supabase,
      service,
      user: null,
      profile: null,
      isRoot: false,
      canObserveRoot: false,
      authState: 'anonymous' as const,
      authError: null,
    };
  }

  const profileRead = await service
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();
  let profile = profileRead.data;
  const profileReadError = profileRead.error;

  if (!profile && profileReadError) {
    profile =
      await readContinuityProfile(user.id).catch(() => null)
      ?? (user.email ? await readContinuityProfileByEmail(user.email).catch(() => null) : null);
  }

  const emailVerified = hasVerifiedEmail(user);
  const institutionalMember = emailVerified ? findInstitutionalMember(user.email) : null;
  const configuredFounder = emailVerified && isConfiguredFounderIdentity({ userId: user.id, email: user.email });

  if (profileReadError) {
    console.error('PROFILE READ ERROR', {
      userId: user.id,
      message: profileReadError.message,
    });
  }

  if (emailVerified && !profile && !profileReadError && (configuredFounder || institutionalMember)) {
    const role = configuredFounder
      ? 'root'
      : institutionalMember?.role ?? 'observer';

    const alias = configuredFounder
      ? SFI_FOUNDER_IDENTITY.displayName
      : institutionalMember?.displayName ?? user.email?.split('@')[0] ?? 'observador';
    const moduleAccess = role === 'root'
      ? ROOT_ENTITLEMENTS
      : institutionalMember
        ? {
            display_title: institutionalMember.title,
            field: institutionalMember.modules.field,
            studio: institutionalMember.modules.studio,
            observatory: institutionalMember.modules.observatory,
            world_field: institutionalMember.modules.worldField,
            root: institutionalMember.modules.root,
            root_observe: institutionalMember.modules.root,
            executor: false,
            root_execution: false,
            governance_write: false,
            sovereign_actions: false,
            canonical_promotion: false,
          }
        : {};

    const {
      data: createdProfile,
      error: profileError,
    } = await service
      .from('profiles')
      .insert({
        user_id: user.id,
        alias,
        email: user.email || `${user.id}@systemfriction.local`,
        role,
        module_access: moduleAccess,
      })
      .select('*')
      .single();

    if (profileError) {
      console.error('PROFILE CREATION ERROR', profileError);
    }

    profile = createdProfile;
  }

  const authorizedProfile = emailVerified ? profile : profile ? { ...profile, role: 'unverified', module_access: {} } : null;
  const profileRecord = authorizedProfile ? record(authorizedProfile) : null;
  const role = typeof authorizedProfile?.role === 'string' ? authorizedProfile.role : null;
  const founderAuthority = resolveFounderAuthority({
    userId: emailVerified ? user.id : null,
    email: emailVerified ? user.email : null,
    profile: emailVerified ? profileRecord : null,
  });
  const isRoot = emailVerified && founderAuthority.isFounder;
  const legacyRootWithoutAuthority = emailVerified && isRootRole(role) && !isRoot;
  const registeredObserver = emailVerified && isRegisteredInstitutionalRootObserver(user.email);
  const profileAccess = authorizedProfile ? record(authorizedProfile.module_access) : {};
  let activeInstitutionalAccount = false;

  if (emailVerified && profileAccess.institutional_account === true) {
    try {
      activeInstitutionalAccount = await hasActiveInstitutionalAccountGrant(user);
    } catch (error) {
      console.error('INSTITUTIONAL ACCOUNT GRANT READ ERROR', {
        userId: user.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const observerRoleAuthorized = emailVerified && isInstitutionalObserverRole(role) && (
    Boolean(institutionalMember) || activeInstitutionalAccount
  );

  return {
    supabase,
    service,
    user,
    profile: authorizedProfile,
    emailVerified,
    isRoot,
    founderAuthoritySource: founderAuthority.source,
    canObserveRoot:
      emailVerified && (isRoot ||
      observerRoleAuthorized ||
      legacyRootWithoutAuthority ||
      registeredObserver),
    authState: 'authenticated' as const,
    authError: profileReadError?.message ?? primaryAuthError ?? null,
  };
}

export async function ensureOwnedNode(
  nodeId?: string | null
) {
  const ctx = await getServerUserContext();

  if (!ctx.user) {
    return {
      ...ctx,
      node: null,
      error: NextResponse.json(
        ctx.authState === 'unavailable'
          ? { error: 'AUTH_UNAVAILABLE', message: 'Authentication is temporarily unavailable; the session was not invalidated.' }
          : { error: 'Unauthorized' },
        { status: ctx.authState === 'unavailable' ? 503 : 401 }
      ),
    };
  }

  const projection = await readActorNodeProjection({
    user: ctx.user,
    profile: ctx.profile ? record(ctx.profile) : null,
    service: ctx.service,
  });

  const node = {
    ...projection.node,
    requested_node_id: nodeId ?? null,
    compatibility_remapped: Boolean(nodeId && nodeId !== ctx.user.id),
  };

  return {
    ...ctx,
    node,
    nodeDiagnostic: projection.diagnostic,
    error: null,
  };
}

function finiteMetric(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return value;
}

export function denseFragment(
  metrics: {
    ihg?: number;
    nti?: number;
    ldi?: number;
    phi?: number;
  },
  hint?: string
) {
  const ihg = finiteMetric(metrics.ihg);
  const nti = finiteMetric(metrics.nti);
  const ldi = finiteMetric(metrics.ldi);
  const explicitPhi = finiteMetric(metrics.phi);

  if (ihg === null || nti === null || ldi === null) {
    return `MISSING · lectura insuficiente para interpretar IHG/NTI/LDI.${hint ? ` Vector declarado: ${hint}.` : ''}`;
  }

  // Do not invent PHI_SFI from an incomplete legacy expression. An explicit,
  // in-range metric is necessary for a semantic-pressure assessment.
  const phi = explicitPhi !== null && explicitPhi >= 0 && explicitPhi <= 1
    ? explicitPhi
    : null;

  const ldiMark =
    ldi > 1
      ? 'LDI ↑'
      : 'LDI estable';

  const coherence =
    ihg > 0.55
      ? 'coherencia estable'
      : 'coherencia frágil';

  const trace =
    nti > 0.55
      ? 'trazabilidad suficiente'
      : 'trazabilidad baja';

  const pressure =
    phi === null
      ? 'presión semántica no calculada: falta Φ explícito válido'
      : phi < 0.25
        ? 'presión semántica alta'
        : 'presión semántica contenida';

  const action =
    hint ||
    (ldi > 1
      ? 'reducir latencia observable'
      : 'registrar residuo mínimo');

  return `${ldiMark} · ${coherence} · ${trace} · ${pressure} · vector recomendado: ${action}.`;
}
