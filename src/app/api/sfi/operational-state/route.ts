import { NextResponse } from 'next/server';
import { requireRootViewer } from '@/lib/root/server';
import { readOperationalConsoleState } from '@/lib/sfi/operationalConsole';

export const dynamic = 'force-dynamic';

export async function GET() {
  const gate = await requireRootViewer('sfi.operational-state.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const state = await readOperationalConsoleState();
  return NextResponse.json({
    ...state,
    route: '/api/sfi/operational-state',
    canonical_source: 'readOperationalConsoleState',
    decision: 'IMPLEMENTAR',
  });
}
