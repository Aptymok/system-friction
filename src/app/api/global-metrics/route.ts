import { NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { INSTITUTIONAL_INDICATOR_ADMISSION } from '@/methods/indicatorSnapshot';

const WINDOW_LIMIT = 120;

export async function GET() {
  const service = createServiceSupabaseClient();
  // Metadata-only archive census; no unqualified numeric values admitted
  // and no older observed/thin row used as an operative comparison.
  const { data, error } = await service
    .from('sfi_indicator_snapshots')
    .select('captured_at,source_status')
    .order('captured_at', { ascending: false })
    .limit(WINDOW_LIMIT);

  if (error) {
    return NextResponse.json({
      error: 'global_metrics_read_failed',
      source: 'sfi_indicator_snapshots',
      detail: error.message,
    }, { status: 500 });
  }
  const rows = Array.isArray(data) ? data : [];
  const latest = rows[0] ?? null;
  return NextResponse.json({
    globalAverageIHG: null,
    globalVolatility: null,
    totalAudits: 0,
    totalReadings: rows.length,
    sampleSize: 0,
    source: 'sfi_indicator_snapshots',
    sourceStatus: rows.length ? 'withheld' : 'missing',
    recordedSourceStatus: typeof latest?.source_status === 'string' ? latest.source_status : null,
    sourceState: rows.length ? 'DEGRADED' : 'MISSING',
    evidenceLevel: 'no_admissible_measurements',
    measurementAdmission: INSTITUTIONAL_INDICATOR_ADMISSION,
    lastUpdated: typeof latest?.captured_at === 'string' ? latest.captured_at : null,
    generatedAt: new Date().toISOString(),
    windowLimit: WINDOW_LIMIT,
  });
}
