import { NextRequest, NextResponse } from 'next/server';
import { requireRootActor } from '@/lib/root/server';
import { recordScoreFrictionObservation } from '@/lib/scorefriction/store';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const gate = await requireRootActor('scorefriction.observe.write');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const body = await request.json().catch(() => ({}));
  const result = await recordScoreFrictionObservation(body);
  return NextResponse.json(result, { status: result.ok ? 201 : 400 });
}
