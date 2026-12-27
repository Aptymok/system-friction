import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { STUDIO_OBJECT_SYNTHESIS_SOURCE } from '@/studio/production/objectContextSynthesisContract';
import { evaluateScoreFrictionCase } from '@/methods/scorefriction/store';
import type { SfiAudioMetricEvidence, SfiAudioMetricKey } from './closedLoop';

export const SFI_AUDIO_CANONICAL_METRIC_VERIFIER = 'SFI-AUDIO-CANONICAL-METRIC-VERIFIER-1.1' as const;

type MihmPayload = {
  objectId?: unknown;
  mihm?: {
    ihg?: unknown;
    weightedSum?: unknown;
    variables?: Array<{ key?: unknown; value?: unknown }>;
  };
};

function finite(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function sameNumber(left: number, right: number) {
  return Math.abs(left - right) <= 1e-8;
}

function parseRef(ref: string, prefix: string) {
  return ref.startsWith(prefix) ? ref.slice(prefix.length) : null;
}

async function verifyMihm(value: number, evidence: SfiAudioMetricEvidence, ownerId: string | null) {
  if (!ownerId) return false;
  const traceId = parseRef(evidence.receiptRef, 'studio_evidence_trace:');
  const variableKey = parseRef(evidence.methodRef, 'MIHM:');
  if (!traceId || !variableKey) return false;
  const db = createServiceSupabaseClient();
  const row = await db.from('studio_evidence_traces')
    .select('id,object_id,owner_id,source,payload')
    .eq('id', traceId)
    .eq('owner_id', ownerId)
    .eq('source', STUDIO_OBJECT_SYNTHESIS_SOURCE)
    .maybeSingle();
  if (row.error || !row.data || String(row.data.owner_id) !== ownerId) return false;
  const payload = row.data.payload as MihmPayload | null;
  if (!payload || payload.objectId !== String(row.data.object_id)) return false;
  if (evidence.sourceRef !== `studio_object:${payload.objectId}`) return false;
  if (!evidence.evidenceRefs.includes(`studio_evidence_trace:${traceId}`)) return false;

  let persisted: number | null = null;
  if (variableKey === 'ihg') persisted = finite(payload.mihm?.ihg);
  else if (variableKey === 'weightedSum') persisted = finite(payload.mihm?.weightedSum);
  else persisted = finite(payload.mihm?.variables?.find((item) => item.key === variableKey)?.value);
  return persisted !== null && sameNumber(persisted, value);
}

/** The current canonical WorldSpect contract admits native context only.
 * A historical snapshot hash (even correctly recomputed) cannot authenticate
 * WSI/NTI as an audio-target measurement. Reintroduce a scalar verifier only
 * when the World authority supplies a calibrated, typed pressure admission.
 */
function verifyWorldSpect(): false {
  return false;
}

async function verifyScoreFriction(value: number, evidence: SfiAudioMetricEvidence) {
  const caseId = parseRef(evidence.receiptRef, 'scorefriction_case:');
  if (!caseId || evidence.methodRef !== 'SCOREFRICTION:cvphi') return false;
  const evaluated = await evaluateScoreFrictionCase(caseId);
  if (!evaluated) return false;
  const persisted = finite(evaluated.cultural_vector.cvphi);
  const latestHash = evaluated.evidence?.latest_hash;
  if (persisted === null || !latestHash) return false;
  if (evidence.sourceRef !== `scorefriction_case:${caseId}`) return false;
  if (!evidence.evidenceRefs.includes(latestHash)) return false;
  return sameNumber(persisted, value);
}

export async function verifyCanonicalAudioMetric(input: {
  metric: SfiAudioMetricKey;
  value: number;
  requiredMethodRef: string;
  evidence: SfiAudioMetricEvidence | undefined;
  ownerId?: string | null;
}) {
  const evidence = input.evidence;
  if (!evidence || evidence.methodRef !== input.requiredMethodRef) return false;
  if (!evidence.receiptRef.trim() || !evidence.sourceRef.trim() || !evidence.evidenceRefs.length) return false;

  try {
    if (input.metric === 'fad') {
      if (evidence.owner !== 'FAD' || evidence.epistemicClass !== 'DERIVED') return false;
      const { verifyFadStructuralReceipt } = await import('./fadStructuralEvaluator');
      return verifyFadStructuralReceipt({
        value: input.value,
        methodRef: evidence.methodRef,
        receiptRef: evidence.receiptRef,
        sourceRef: evidence.sourceRef,
        evidenceRefs: evidence.evidenceRefs,
        ownerId: input.ownerId?.trim() || '',
      });
    }
    if (input.metric === 'mihm') {
      if (evidence.owner !== 'MIHM' || evidence.epistemicClass !== 'DERIVED') return false;
      return await verifyMihm(input.value, evidence, input.ownerId?.trim() || null);
    }
    if (input.metric === 'wsv') {
      if (evidence.owner !== 'WORLDSPECT' || evidence.epistemicClass !== 'DERIVED') return false;
      return verifyWorldSpect();
    }
    if (input.metric === 'cvf') {
      if (evidence.owner !== 'SCOREFRICTION' || evidence.epistemicClass !== 'DERIVED') return false;
      return await verifyScoreFriction(input.value, evidence);
    }
    return false;
  } catch {
    return false;
  }
}
