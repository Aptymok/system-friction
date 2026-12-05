import { NextResponse } from 'next/server';
import { latestActionProposals, latestRows } from '@/lib/operational/common';
import { requireRootViewer } from '@/lib/root/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const gate = await requireRootViewer('mutations.state.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const [proposals, mutations] = await Promise.all([
    latestActionProposals(['mutation'], 25),
    latestRows('logbook_mutations', 25),
  ]);
  return NextResponse.json({
    ok: true,
    data: {
      proposals: proposals.data,
      mutations: mutations.data,
      warnings: [proposals.error, mutations.error].filter(Boolean),
    },
  });
}
