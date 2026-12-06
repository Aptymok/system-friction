// src/app/api/subscription/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { AccessDeniedError, requireFounder } from '@/lib/system/access/server';
import { createServiceSupabaseClient } from '@/runtime/supabase/server';
import { getServerUserContext } from '@/lib/server/productionBackend';

export async function GET() {
  const context = await getServerUserContext();
  if (context.authState === 'unavailable') {
    return NextResponse.json({ error: 'Authentication unavailable' }, { status: 503 });
  }
  if (!context.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const profile = context.profile;
  if (context.isRoot) {
    return NextResponse.json({
      tier: 'root_bypass',
      modules: {
        full_access: true,
        cognitive_twin: true,
        orchestrator: true,
        telemetry: true,
        media_room: true,
        amv: true,
        experimental: true,
      },
      expiresAt: null,
    });
  }
  return NextResponse.json({
    tier: profile?.subscription_tier || 'free',
    modules: profile?.module_access || {},
    expiresAt: profile?.subscription_expires_at,
  });
}

export async function POST(req: NextRequest) {
  let founder: Awaited<ReturnType<typeof requireFounder>>;
  try {
    founder = await requireFounder();
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    throw error;
  }
  const { user } = founder;
  const { userId, tier, modules } = await req.json();
  const targetId = typeof userId === 'string' && userId.trim() ? userId.trim() : user.id;
  const service = createServiceSupabaseClient();
  const updated = await service
    .from('profiles')
    .update({ subscription_tier: tier, module_access: modules })
    .eq('user_id', targetId)
    .select('user_id')
    .maybeSingle();
  if (updated.error) return NextResponse.json({ error: 'subscription_update_failed' }, { status: 503 });
  if (!updated.data) return NextResponse.json({ error: 'profile_not_found' }, { status: 404 });
  return NextResponse.json({ success: true, userId: updated.data.user_id });
}
