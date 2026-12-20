import { NextResponse } from 'next/server';
import { evaluateWithSfiEngine, type SfiEngineInput } from '@/integrations/sfi-engine/client';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const input = normalizeInput(body);
  const result = await evaluateWithSfiEngine(input);
  const mc = result.montecarlo && typeof result.montecarlo === 'object'
    ? result.montecarlo as Record<string, unknown>
    : null;
  const simulationReady = result.ok && mc?.state !== 'BLOCKED_CALIBRATION_REQUIRED'
    && mc?.calibration_status === 'CALIBRATED_AND_VALIDATED';

  return NextResponse.json({
    ok: simulationReady,
    source: result.source,
    metrics: result.metrics,
    montecarlo: result.montecarlo ?? null,
    calibrationStatus: mc?.calibration_status ?? 'NOT_OBSERVED',
    warnings: result.montecarlo ? result.warnings : [...result.warnings, 'montecarlo_python_result_missing'],
  }, {
    status: simulationReady ? 200 : 503,
    headers: { 'cache-control': 'no-store' },
  });
}

function normalizeInput(body: unknown): SfiEngineInput {
  const record = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const vectors = record.vectors && typeof record.vectors === 'object' && !Array.isArray(record.vectors)
    ? record.vectors as Record<string, unknown>
    : {};

  return {
    object_id: typeof record.object_id === 'string' && record.object_id.trim() ? record.object_id.trim() : 'sfi-object',
    module: typeof record.module === 'string' && record.module.trim() ? record.module.trim() : 'sfi',
    evidence: Array.isArray(record.evidence) ? record.evidence : [],
    worldspect: record.worldspect,
    vectors,
  };
}
