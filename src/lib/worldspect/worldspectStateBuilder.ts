import { getLatestWorldSpectSnapshot } from './snapshotStore'
import { selectPersistedDomainReading } from './vector-aggregator'
import { WORLDSPECT_DOMAINS } from './vector-contract'

export type WorldSpectState = {
  observed_at: string | null
  source_state: 'observed' | 'degraded' | 'missing'
  confidence: number
  sources: unknown[]
  source_health: unknown[]
  degraded_sources: string[]
  field_state_signal: unknown
  territory: string
  time_window: string
  dominant_external_pressures: string[]
  relevance_to_sfi: string
  warnings: string[]
}

type SourceLike = Record<string, unknown>

function rawString(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

function sourceRecord(value: unknown): SourceLike | null {
  return value && typeof value === 'object' ? value as SourceLike : null
}

function deriveExternalPressures(sources: unknown[]) {
  const records = sources.map(sourceRecord).filter((item): item is SourceLike => Boolean(item));
  return WORLDSPECT_DOMAINS.flatMap((domain) => {
    const reading = selectPersistedDomainReading(domain, records);
    if (!reading) return [];
    const total = records.filter((source) =>
      String(source.domain ?? source.mihm_var ?? '').trim().toUpperCase().replace(/[\\s-]+/g, '_') === domain,
    ).length;
    const level = reading.value >= 0.72 ? 'high' : reading.value >= 0.52 ? 'elevated' : reading.value >= 0.34 ? 'moderate' : 'low';
    const examples = records
      .filter((source) => String(source.domain ?? source.mihm_var ?? '').trim().toUpperCase().replace(/[\\s-]+/g, '_') === domain)
      .map((source) => rawString(source.key, rawString(source.label, domain)))
      .slice(0, 2);
    return [
      `${domain}:${level}:value=${reading.value.toFixed(3)}:active=${reading.sourceCount}/${total}:trust=${reading.trust.toFixed(2)}:sources=${examples.join(',')}`,
    ];
  });
}

export async function buildWorldSpectState(): Promise<WorldSpectState> {
  try {
    const latest = await getLatestWorldSpectSnapshot()
    if (!latest) {
      return {
        observed_at: null,
        source_state: 'missing',
        confidence: 0,
        sources: [],
        source_health: [],
        degraded_sources: [],
        field_state_signal: null,
        territory: 'unknown',
        time_window: 'unknown',
        dominant_external_pressures: [],
        relevance_to_sfi: 'WSV no orienta contexto externo sin fuente, fecha y confianza.',
        warnings: ['worldspect_state_missing'],
      }
    }

    const raw = latest.raw_payload && typeof latest.raw_payload === 'object' ? latest.raw_payload as Record<string, unknown> : {}
    const valid = Boolean(latest.observed_at && latest.sources.length > 0 && latest.confidence > 0)
    const rawPressures = Array.isArray(raw.dominant_external_pressures)
      ? raw.dominant_external_pressures.filter((item): item is string => typeof item === 'string')
      : []
    const derivedPressures = deriveExternalPressures(latest.sources)
    const pressures = rawPressures.length ? rawPressures : derivedPressures

    return {
      observed_at: latest.observed_at,
      source_state: valid ? latest.source_state : 'degraded',
      confidence: latest.confidence,
      sources: latest.sources,
      source_health: latest.source_health,
      degraded_sources: latest.degraded_sources,
      field_state_signal: latest.field_state_signal,
      territory: rawString(raw.territory, 'global'),
      time_window: rawString(raw.time_window, 'latest_snapshot'),
      dominant_external_pressures: pressures,
      relevance_to_sfi: rawString(raw.relevance_to_sfi, valid ? `Contexto externo disponible para lectura SFI. Presiones: ${pressures.join(' | ') || 'sin presion dominante derivada'}` : 'WSV degradado; no orienta decision fuerte.'),
      warnings: [
        ...(valid ? [] : ['worldspect_state_degraded: falta fuente, fecha o confianza suficiente']),
        ...(rawPressures.length ? [] : ['dominant_external_pressures_derived_from_sources']),
        ...(latest.degraded_sources.length ? [`degraded_sources:${latest.degraded_sources.join(',')}`] : []),
      ],
    }
  } catch (error) {
    return {
      observed_at: null,
      source_state: 'degraded',
      confidence: 0,
      sources: [],
      source_health: [],
      degraded_sources: [],
      field_state_signal: null,
      territory: 'unknown',
      time_window: 'unknown',
      dominant_external_pressures: [],
      relevance_to_sfi: 'WSV degradado por error de lectura.',
      warnings: [error instanceof Error ? error.message : 'worldspect_state_not_ready'],
    }
  }
}
