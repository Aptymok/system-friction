import 'server-only'

import type { SfiWorldInterfaceState } from '../world/worldInterfaceState'
import type { WorldVectorDomainValue } from '@/world/vector/types'

/**
 * The current table stores only composites of operational-source coverage,
 * confidence and visual topology intensities, not an independently admitted
 * institutional measurement or a calibrated World pressure instrument.
 * All four historical numeric columns are NOT NULL and have no acquisition
 * contract/lineage capable of distinguishing a qualified instrument.
 *
 * Keep the original table and its stored values intact; never reinterpret a
 * recorded/status flag or the shape of a number as measurement admission.
 * A future instrument requires a real versioned evidence/admission contract.
 */
export const INSTITUTIONAL_INDICATOR_ADMISSION_ERROR =
  'institutional_indicator_snapshot_measurement_admission_withheld';
export const INSTITUTIONAL_INDICATOR_ADMISSION = 'WITHHELD_NO_ADMITTED_INSTITUTIONAL_MEASUREMENT' as const;

export type SfiIndicatorSnapshotRow = {
  captured_at: string
  ihg: number
  nti: number
  ldi: number
  wsv: number
  domain_breakdown: WorldVectorDomainValue[]
  source_status: 'observed' | 'thin' | 'degraded' | 'failed'
}

/** Read-only archive projection, not a new approval or measurement record. */
export function projectRecordedInstitutionalComposite(row: Record<string,unknown>) {
  return {
    archiveOnly: true as const,
    measurementAdmission: INSTITUTIONAL_INDICATOR_ADMISSION,
    capturedAt: row.captured_at ?? null,
    sourceStatus: row.source_status ?? null,
    ihg: row.ihg ?? null,
    nti: row.nti ?? null,
    ldi: row.ldi ?? null,
    wsv: row.wsv ?? null,
    boundary: 'Original recorded operational composites only. Neither calibrated institutional measurements nor WorldSpect pressure; no Phi, regime or decision inference admitted.',
  };
}

export async function persistIndicatorSnapshot(
  _state: SfiWorldInterfaceState,
  _domainBreakdown: WorldVectorDomainValue[],
): Promise<{ ok: true } | { ok: false; error: string; measurementAdmission: typeof INSTITUTIONAL_INDICATOR_ADMISSION; persisted: false }> {
  // This is an explicit abstention BEFORE connecting to the DB or emitting
  // telemetry. Do not substitute zero, null, an invented confidence or a
  // synthetic admission label into the legacy NOT NULL table.
  return { ok: false, error: INSTITUTIONAL_INDICATOR_ADMISSION_ERROR, measurementAdmission: INSTITUTIONAL_INDICATOR_ADMISSION, persisted: false };
}

export async function readSnapshotNear24hAgo(): Promise<SfiIndicatorSnapshotRow | null> {
  // An old observed/thin status cannot qualify this composite as an
  // independent comparable baseline. Return no comparator and no fake delta.
  // Raw historical rows remain accessible through the labelled archive.
  return null;
}
