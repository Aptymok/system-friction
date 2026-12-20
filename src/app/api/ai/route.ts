import { NextRequest, NextResponse } from 'next/server';
import { runAiTask } from '@/world/observatory/ai/aiProviderRouter';
import type { AiTask } from '@/world/observatory/ai/aiProviderTypes';
import { AccessDeniedError, requireAuthenticatedUser } from '@/root/system/access/server';
import { checkRateLimit, rateLimitKey } from '@/integrations/auth/rateLimit';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';

export const dynamic = 'force-dynamic';

const allowedTasks: AiTask[] = ['summarize', 'audit', 'simulate', 'explain', 'route', 'rewrite_blocked'];

export async function POST(req: NextRequest) {
  let userId: string;
  try {
    const context = await requireAuthenticatedUser();
    userId = context.user.id;
  } catch (error) {
    if (error instanceof AccessDeniedError) return NextResponse.json({ ok: false, error: error.code }, { status: error.status });
    return NextResponse.json({ ok: false, error: 'authorization_failed' }, { status: 503 });
  }

  const body = await req.json().catch(() => null);
  const task = body?.task;
  const input = typeof body?.input === 'string' ? body.input : '';

  if (!allowedTasks.includes(task)) {
    return NextResponse.json({ error: 'invalid_task' }, { status: 400 });
  }

  if (!input.trim()) {
    return NextResponse.json({ error: 'missing_input' }, { status: 400 });
  }
  if (input.length > 4_000 || (body?.context && JSON.stringify(body.context).length > 8_000)) {
    return NextResponse.json({ error: 'ai_input_too_large' }, { status: 413 });
  }

  // A local per-user throttle is defense-in-depth, not a distributed spend cap.
  const allowance = checkRateLimit(rateLimitKey('legacy-ai-provider', userId), 6, 60_000);
  if (!allowance.allowed) return NextResponse.json({ error: 'ai_rate_limit_exceeded' }, { status: 429 });

  // Atomic admission against PRIMARY Supabase, shared by all Vercel instances.
  // Fail closed if the migration is missing or its admission state is unknown.
  // Quota counts request admissions, NOT provider-reported USD billing.
  let admission: Record<string, unknown> | null = null;
  try {
    const receipt = await createServiceSupabaseClient()
      .rpc('sfi_admit_legacy_ai_request_v1', { p_actor_id: userId });
    if (receipt.error || !receipt.data || typeof receipt.data !== 'object' || Array.isArray(receipt.data)) {
      return NextResponse.json({ ok: false, error: 'ai_shared_budget_unavailable' }, { status: 503 });
    }
    admission = receipt.data as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'ai_shared_budget_unavailable' }, { status: 503 });
  }

  if (admission.admitted !== true) {
    if (admission.reason === 'GLOBAL_DAILY_QUOTA_REACHED' || admission.reason === 'ACTOR_MINUTE_QUOTA_REACHED') {
      return NextResponse.json({ ok: false, error: 'ai_shared_quota_exceeded', reason: admission.reason }, { status: 429 });
    }
    return NextResponse.json({ ok: false, error: 'ai_shared_budget_unavailable' }, { status: 503 });
  }

  const result = await runAiTask({
    task,
    input,
    context: body?.context && typeof body.context === 'object' ? body.context : undefined,
    mode: typeof body?.mode === 'string' ? body.mode : undefined,
    providerPreference: body?.providerPreference || body?.preferredProvider,
  });

  return NextResponse.json(result);
}
