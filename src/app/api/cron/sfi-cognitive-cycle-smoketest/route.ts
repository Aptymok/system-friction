import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function cronSecret() {
  return process.env.SFI_CRON_SECRET || process.env.WORLDSPECT_INGEST_SECRET || process.env.CRON_SECRET || '';
}

function authorized(request: NextRequest) {
  const configured = cronSecret();
  if (!configured && process.env.NODE_ENV !== 'production') return true;
  if (!configured) return false;
  return request.headers.get('authorization') === `Bearer ${configured}`;
}

/**
 * Retired legacy compatibility route. A separate path may not skip the
 * scheduled egress and institutional-input checks. Do not redirect automatically:
 * the canonical integrated cycle has additional effects and must be called
 * explicitly by an authorized scheduler under its own guards.
 */
export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  return NextResponse.json({
    ok: false, status: 'RETIRED', error: 'legacy_cycle_route_retired',
    compatibilityRoute: true, syntheticEvidence: false, writesPerformed: false,
    canonicalRoute: '/api/cron/sfi-institutional-cycle',
    boundary: 'This legacy route never runs an institutional cycle. The canonical route must be selected explicitly and applies its own gates.',
  }, { status: 410, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: NextRequest) {
  return POST(request);
}
