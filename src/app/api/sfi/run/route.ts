import { NextResponse } from 'next/server';
import { requireRootActor } from '@/root/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json({ ok: false, error: 'method_not_allowed' }, {
    status: 405, headers: { Allow: 'POST' },
  });
}

export async function POST() {
  const gate = await requireRootActor('root.sfi.run.execute');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  return NextResponse.json({
    ok: false,
    error: 'legacy_low_injection_pipeline_retired',
    message: 'Use the governed signal cycle for new work; the historical execution state remains readable.',
    cycle: '/api/external/v1/signal',
    rootCapability: '/api/root/cognitive-runtime',
    historicalRead: '/api/sfi/execution-state',
    returnObservation: 'NOT_OBSERVED',
  }, { status: 410 });
}
