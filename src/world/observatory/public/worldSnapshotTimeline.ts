import 'server-only';
import { isWorldPressureWithheld } from '@/world/spect/source-registry';
import { getWorldSpectPublicHistoryRead } from '@/world/spect/snapshotStore';
import { selectPersistedDomainReading } from '@/world/spect/vector-aggregator';
import type { WorldSpectDomain } from '@/world/spect/vector-contract';

type Row = Record<string, unknown>;
type DomainDefinition = { id: string; label: string; domains: string[] };

const HORIZON_DAYS = 90;
const MAX_FRAMES = 180;

const VECTOR_DEFINITIONS: DomainDefinition[] = [
  { id: 'cultural', label: 'Cultural', domains: ['CULTURAL'] },
  { id: 'memetic', label: 'Memético', domains: ['MEMETIC'] },
  { id: 'affective', label: 'Afectivo', domains: ['AFFECTIVE'] },
  { id: 'tech', label: 'Tecnológico', domains: ['TECH'] },
  { id: 'geo-digital', label: 'Geodigital', domains: ['GEO_DIGITAL'] },
  { id: 'economy', label: 'Económico', domains: ['ECONOMY'] },
  { id: 'geopolitical', label: 'Geopolítico', domains: ['GEOPOLITICAL'] },
  { id: 'institutional', label: 'Institucional', domains: ['INSTITUTIONAL'] },
  { id: 'climate', label: 'Climático', domains: ['CLIMATE'] },
  { id: 'bio', label: 'Biológico', domains: ['BIO'] },
];

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter((item): item is Row => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : [];
}

function text(value: unknown, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function numeric(value: unknown): number | null {
  if (value === null || typeof value === 'undefined' || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalize(value: unknown): number | null {
  const parsed = numeric(value);
  if (parsed === null) return null;
  return Math.max(0, Math.min(1, parsed > 1 ? parsed / 100 : parsed));
}

function vectorAt(snapshotSources: Row[], definition: DomainDefinition) {
  const domain = definition.domains[0];
  const reading = selectPersistedDomainReading(domain as WorldSpectDomain, snapshotSources);
  return {
    id: definition.id,
    label: definition.label,
    value: reading?.value ?? null,
    sourceCount: reading?.sourceCount ?? 0,
    trust: reading?.trust ?? null,
  };
}

export type PublicWorldTemporalFrame = {
  observedAt: string;
  observedTimeSource: 'observed_at' | 'created_at_fallback';
  recordCreatedAt: string | null;
  wsi: number | null;
  nti: number | null;
  confidence: number | null;
  sourceState: string;
  ingestMode: string;
  pressureAdmission: 'WITHHELD_NO_ADMITTED_INPUT'|'ADMITTED_SAMPLES_PRESENT';
  vectors: Array<{ id: string; label: string; value: number | null; sourceCount: number; trust: number | null }>;
};

export async function readPublicWorldSnapshotTimeline() {
  const read = await getWorldSpectPublicHistoryRead({ days: HORIZON_DAYS, limit: MAX_FRAMES });
  if (read.readPlane === 'UNAVAILABLE') {
    throw new Error(`worldspect_public_timeline_failed:${read.primaryDiagnostic ?? 'read_plane_unavailable'}`);
  }
  const readPlane = read.readPlane;
  const snapshots = rows(read.data);

  const frames: PublicWorldTemporalFrame[] = snapshots.map<PublicWorldTemporalFrame>((snapshot) => {
    const snapshotSources = rows(snapshot.sources);
    const withheld=isWorldPressureWithheld(snapshotSources,snapshot.raw_payload);
    return {
      observedAt: text(snapshot.observed_at ?? snapshot.created_at),
      observedTimeSource: text(snapshot.observed_at) ? 'observed_at' as const : 'created_at_fallback' as const,
      recordCreatedAt: text(snapshot.created_at) || null,
      wsi: withheld?null:normalize(snapshot.wsi),
      nti: withheld?null:normalize(snapshot.nti),
      confidence: withheld?null:normalize(snapshot.confidence),
      pressureAdmission: withheld?'WITHHELD_NO_ADMITTED_INPUT':'ADMITTED_SAMPLES_PRESENT',
      sourceState: text(snapshot.source_state, 'unknown'),
      ingestMode: text(snapshot.ingest_mode, 'unknown'),
      vectors: VECTOR_DEFINITIONS.map((definition) => vectorAt(withheld?[]:snapshotSources, definition)),
    };
  }).filter((frame) => frame.observedAt);

  return {
    horizonDays: HORIZON_DAYS,
    readPlane,
    generatedAt: new Date().toISOString(),
    readCache: read.cache,
    frames,
    limits: [
      `Historical frames are reconstructed only from the most recent ${MAX_FRAMES} persisted WorldSpect snapshots inside the horizon.`,
      'Recorded frames are archival receipt timestamps, not proof of historical measurement availability. Unadmitted pressure and missing domains remain null.',
      'Moving the timeline changes the historical frame only; it does not rewrite the current Observatory state.',
    ],
  };
}