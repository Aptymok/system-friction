import 'server-only';
import { readWorldSpectContextAtCutoff } from '@/world/spect/snapshotStore';
import { isWorldPressureWithheld } from '@/world/spect/source-registry';
import type { StudioCulturalLens } from './hypothesisEngine';

const RELEVANT_DOMAINS = new Set(['CULTURAL', 'MEMETIC', 'AFFECTIVE']);

export async function buildStudioCulturalLens(): Promise<StudioCulturalLens> {
  // Public history rows omit raw hash inputs and native reference periods.
  // They cannot establish a pressure trajectory or convert missing values to
  // zero. Read the primary canonical context instead and preserve its scope.
  const context = await readWorldSpectContextAtCutoff(new Date().toISOString());
  const verified = context.status === 'RECORDED_NATIVE_CONTEXT_ONLY';
  const nativeContext = verified
    ? context.sources.filter(source => RELEVANT_DOMAINS.has(source.domain))
    : [];
  const withheld = isWorldPressureWithheld(context.sources) || context.pressure === null;

  return {
    dataClass: 'gated',
    observedAt: verified ? context.observedAt : null,
    status: verified ? 'degraded' : 'failed',
    confidence: 0,
    dominantSignal: null,
    interpretation: 'WorldSpect native context is not a calibrated cultural, memetic or affective pressure trajectory; no Studio pressure hypothesis is admitted.',
    domainValues: [],
    nativeContext,
    nativeContextReceipt: verified ? {
      snapshotId: context.snapshotId, snapshotHash: context.snapshotHash,
      observedAt: context.observedAt, createdAt: context.createdAt, cutoff: context.cutoff,
      providerBytesIndependentlyVerified: context.providerBytesIndependentlyVerified,
      versionAvailabilityIndependentlyVerified: context.versionAvailabilityIndependentlyVerified,
    } : null,
    trends: [],
    warnings: [
      ...(withheld ? ['world_pressure_admission_withheld'] : ['studio_pressure_admission_not_implemented']),
      context.reason,
      'studio_normalized_domain_trends_unavailable',
    ],
  };
}
