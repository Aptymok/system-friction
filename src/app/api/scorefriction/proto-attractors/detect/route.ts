import { NextRequest, NextResponse } from 'next/server';
import { requireRootActor } from '@/lib/root/server';
import { detectScoreFrictionProtoAttractors } from '@/lib/scorefriction/proto-attractors';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const gate = await requireRootActor('scorefriction.proto-attractors.detect.write');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const body = await request.json().catch(() => ({}));
  const result = await detectScoreFrictionProtoAttractors(String(body.case_id ?? body.caseId ?? ''));
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
