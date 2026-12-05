import { NextRequest, NextResponse } from 'next/server';
import { requireRootViewer } from '@/lib/root/server';
import { listScoreFrictionLongitudinal } from '@/lib/scorefriction/longitudinal';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const gate = await requireRootViewer('scorefriction.longitudinal.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const result = await listScoreFrictionLongitudinal(request.nextUrl.searchParams.get('case_id') ?? '');
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
