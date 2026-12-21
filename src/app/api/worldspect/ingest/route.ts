import { NextRequest, NextResponse } from 'next/server'
import type { SourceObservation } from '@/world/spect/source-adapter-contract'
import { buildCulturalSourceObservation } from '@/world/spect/cultural-vector'
import { persistWorldSpectObservations, runWorldSpectAdapters } from '@/world/spect/runAdapters'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function num(value: unknown, fallback = 0) {
  const parsed = Number(value ?? fallback)
  return Number.isFinite(parsed) ? parsed : fallback
}

function ingestSecret() {
  return process.env.WORLDSPECT_INGEST_SECRET
    || process.env.WORLDSPECT_CRON_SECRET
    || process.env.CRON_SECRET
    || ''
}

function bearerToken(request: NextRequest) {
  const authorization = request.headers.get('authorization') ?? ''
  const match = authorization.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() ?? ''
}

function authorizeIngest(request: NextRequest) {
  const secret = ingestSecret()
  const token = bearerToken(request)
  const production = process.env.NODE_ENV === 'production'

  if (!secret && production) {
    return {
      ok: false as const,
      response: NextResponse.json({
        ok: false,
        error: 'worldspect_ingest_secret_missing',
        message: 'WORLDSPECT_INGEST_SECRET, WORLDSPECT_CRON_SECRET or CRON_SECRET must be configured in production.',
      }, { status: 503 }),
    }
  }

  if (!secret && !production) {
    return { ok: true as const, warnings: ['worldspect_ingest_secret_missing_local_dev_allowed'] }
  }

  if (!token || token !== secret) {
    return {
      ok: false as const,
      response: NextResponse.json({ ok: false, error: 'unauthorized_worldspect_ingest' }, { status: 401 }),
    }
  }

  return { ok: true as const, warnings: [] }
}

function manualCulturalObservation(body: Record<string, unknown>): SourceObservation[] {
  const observations: SourceObservation[] = []

  if (body.cultural && typeof body.cultural === 'object') {
    const cultural = record(body.cultural)
    observations.push(buildCulturalSourceObservation({
      sourceId: typeof cultural.sourceId === 'string' ? cultural.sourceId : 'manual_cultural_ingest',
      evidenceCount: Math.max(0, Math.floor(num(cultural.evidenceCount))),
      trust: num(cultural.trust),
      semanticDensity: num(cultural.semanticDensity),
      affect: num(cultural.affect),
      recurrence: num(cultural.recurrence),
      novelty: num(cultural.novelty),
    }))
  }

  return observations
}

export async function POST(request: NextRequest) {
  const authorization = authorizeIngest(request)
  if (!authorization.ok) return authorization.response

  const observationStartedAt = new Date().toISOString()
  const body = record(await request.json().catch(() => ({})))
  const observations = manualCulturalObservation(body)
  const includePublicAdapters = body.includePublicAdapters !== false

  if (observations.length === 0 && includePublicAdapters) {
    const result = await runWorldSpectAdapters('manual')
    return NextResponse.json({
      ok: result.ok,
      status: result.status,
      snapshot: result.snapshot,
      sourceHealth: result.sourceHealth,
      persistence: result.persistence,
      degraded_sources: result.degraded_sources,
      worldAttention: result.worldAttention,
      cognitiveSpineContrast: result.cognitiveSpineContrast,
      cognitiveSpineContrastWarning: result.cognitiveSpineContrastWarning,
      warnings: authorization.warnings,
    })
  }

  const result = await persistWorldSpectObservations(observations, 'manual', {
    manual_ingest: true,
    includePublicAdapters,
  }, {
    priorCognitiveStateCutoff: observationStartedAt,
  })

  return NextResponse.json({
    ok: result.ok,
    status: result.status,
    snapshot: result.snapshot,
    sourceHealth: result.sourceHealth,
    persistence: result.persistence,
    degraded_sources: result.degraded_sources,
    worldAttention: result.worldAttention,
    cognitiveSpineContrast: result.cognitiveSpineContrast,
    cognitiveSpineContrastWarning: result.cognitiveSpineContrastWarning,
    warnings: authorization.warnings,
  })
}
