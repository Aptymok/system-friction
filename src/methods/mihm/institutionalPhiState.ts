import 'server-only';

import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import type { SfiMetrics } from '@/methods/math';
import { INSTITUTIONAL_INDICATOR_ADMISSION_ERROR } from '@/methods/indicatorSnapshot';
import { getMihmPhiDefinition } from './phiContract';

export type InstitutionalPhiStatus = 'DERIVED' | 'THIN' | 'DEGRADED' | 'MISSING';

export type InstitutionalPhiState = {
  status: InstitutionalPhiStatus;
  objectId: 'SYSTEM_FRICTION_INSTITUTE';
  symbol: 'PHI_SFI';
  notation: 'Φ_SFI';
  observedAt: string | null;
  source: 'sfi_indicator_snapshots';
  sourceStatus: string | null;
  confidence: number | null;
  metrics: SfiMetrics | null;
  wsv: number | null;
  formulaVersion: string;
  warnings: string[];
};

function missingState(warning: string): InstitutionalPhiState {
  const definition = getMihmPhiDefinition('PHI_SFI');
  return {
    status: 'MISSING',
    objectId: 'SYSTEM_FRICTION_INSTITUTE',
    symbol: 'PHI_SFI',
    notation: 'Φ_SFI',
    observedAt: null,
    source: 'sfi_indicator_snapshots',
    sourceStatus: null,
    confidence: null,
    metrics: null,
    wsv: null,
    formulaVersion: definition.formulaVersion,
    warnings: [warning],
  };
}

export async function readInstitutionalPhiState(): Promise<InstitutionalPhiState> {
  try {
    const service = createServiceSupabaseClient();
    const { data, error } = await service
      .from('sfi_indicator_snapshots')
      .select('captured_at,source_status,warnings')
      .order('captured_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) return missingState(`indicator_snapshot_read_failed:${error.message}`);
    if (!data) return missingState('complete_indicator_snapshot_missing');

    const observedAt = typeof data.captured_at === 'string' ? data.captured_at : null;
    const sourceStatus = typeof data.source_status === 'string' ? data.source_status : null;
    const sourceWarnings = Array.isArray(data.warnings)
      ? data.warnings.filter((warning): warning is string => typeof warning === 'string')
      : [];

    // The source_status flag describes the recorded operational acquisition;
    // it cannot retrospectively certify a calibrated IHG/NTI/LDI measurement.
    // Preserve the observation clock and archival status, not operative Phi.
    return {
      ...missingState(INSTITUTIONAL_INDICATOR_ADMISSION_ERROR),
      status: 'DEGRADED',
      observedAt,
      sourceStatus,
      warnings: [...sourceWarnings, INSTITUTIONAL_INDICATOR_ADMISSION_ERROR, 'recorded_institutional_composite_archive_only'],
    };
  } catch (error) {
    return missingState(error instanceof Error ? `indicator_snapshot_unavailable:${error.message}` : 'indicator_snapshot_unavailable');
  }
}
