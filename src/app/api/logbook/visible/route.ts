import { NextRequest, NextResponse } from 'next/server';
import { requireRootActor } from '@/root/server';
import { readVisibleLogbookEntries } from '@/memory/logbook/query';
import type { LogbookScope, LogbookViewer } from '@/memory/logbook/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const gate = await requireRootActor('logbook.visible.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  // Identity and authority come only from the verified session. Query parameters
  // may narrow the result, but can never impersonate a role, user, or email.
  const viewer: LogbookViewer = {
    role: 'root',
    user_id: gate.ctx.user.id,
    email: gate.ctx.user.email ?? null,
  };
  const scope = request.nextUrl.searchParams.get('scope') as LogbookScope | 'all' | null;
  const caseId = request.nextUrl.searchParams.get('case_id');
  return NextResponse.json({
    ok: true,
    entries: await readVisibleLogbookEntries(viewer, { scope: scope ?? 'all', case_id: caseId }),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
