import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createKernelContext } from '@/lib/sfi/cognitive-runtime/createKernelContext';
import { executeSfiRuntime } from '@/lib/sfi/cognitive-runtime/runtime';

export const runtime = 'nodejs';

function authorizeCron(request: NextRequest) {
  const secret = process.env.CRON_SECRET ?? '';
  const authorization = request.headers.get('authorization') ?? '';
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? '';

  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ ok: false, error: 'cron_secret_missing' }, { status: 503 });
    }
    return null;
  }

  const expected = Buffer.from(secret);
  const supplied = Buffer.from(token);
  if (!token || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return NextResponse.json({ ok: false, error: 'unauthorized_cron' }, { status: 401 });
  }
  return null;
}

export async function POST(request: NextRequest) {
  const denied = authorizeCron(request);
  if (denied) return denied;

  const cycleId = crypto.randomUUID();
  const logbookId = crypto.randomUUID();
  const context = createKernelContext(cycleId, logbookId, 'SFI_TASK_CREATED');
  const result = await executeSfiRuntime(context);

  return NextResponse.json({
    ok: true,
    logbookId,
    cycleId,
    executedAgents: result.executedAgents,
    metadata: result.context.metadata,
  });
}
