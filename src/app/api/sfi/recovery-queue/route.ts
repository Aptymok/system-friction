import { NextResponse } from 'next/server';
import { requireRootViewer } from '@/lib/root/server';
import { readListFromView } from '@/lib/sfi/operationalConsole';

export const dynamic = 'force-dynamic';

export async function GET() {
  const gate = await requireRootViewer('sfi.recovery_queue.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const result = await readListFromView('vw_sfi_execution_recovery_queue', 50);
  return NextResponse.json(result, { status: result.ok ? 200 : 200 });
}
