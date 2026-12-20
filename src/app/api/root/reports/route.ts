import { NextResponse } from 'next/server';

import { requireRootViewer } from '@/root/server';
import { humanReportText } from '@/memory/reports/humanReport';
import { readRootReportHealth, readRootReportInbox } from '@/memory/reports/rootReportInbox';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const gate = await requireRootViewer('root.reports.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  try {
    const rawInbox = await readRootReportInbox();
    const inbox = {
      ...rawInbox,
      items: rawInbox.items.map((item) => ({
        ...item,
        body: humanReportText(item.body),
      })),
    };
    const health = await readRootReportHealth(rawInbox);
    return NextResponse.json({ ok: true, inbox, health }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: 'root_reports_read_failed',
      details: error instanceof Error ? error.message : String(error),
    }, { status: 503 });
  }
}
