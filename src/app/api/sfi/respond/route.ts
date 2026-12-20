import { NextResponse } from 'next/server';
import { requireRootViewer } from '@/root/server';
import { generateSfiOperationalResponse } from '@/core/runtime/responseEngine';

export const dynamic = 'force-dynamic';

export async function GET() {
  const gate = await requireRootViewer('sfi.respond.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  try {
    const response = await generateSfiOperationalResponse();
    return NextResponse.json(response);
  } catch (error) {
    return NextResponse.json({
      ok: false,
      generated_at: new Date().toISOString(),
      source: 'sfi_response_engine',
      error: error instanceof Error ? error.message : 'sfi_response_failed',
    }, { status: 200 });
  }
}
