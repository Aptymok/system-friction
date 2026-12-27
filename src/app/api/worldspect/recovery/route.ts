import { NextResponse, type NextRequest } from 'next/server'
import { requireRootViewer } from '@/root/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RecoveryState = 'found' | 'missing' | 'failed'

function dateParam(request: NextRequest) {
  const value = request.nextUrl.searchParams.get('date')?.trim()
  if (!value) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  return value
}

function dayRange(date: string) {
  return {
    start: `${date}T00:00:00+00:00`,
    end: `${date}T23:59:59.999+00:00`,
  }
}

function normalizeDate(value: string | null) {
  if (value) return value
  return new Date().toISOString().slice(0, 10)
}

function archiveSnapshots(data:unknown) {
  return (Array.isArray(data)?data:[]).map(recorded=>({archiveOnly:true,pressureAdmission:'WITHHELD_NO_ADMITTED_INPUT',pressure:null,recorded}));
}
const boundary='Archived records preserve original stored values and identities; retrieval is not a live observation, independent verification or historical version-availability proof.';
export async function GET(request: NextRequest) {
  const gate=await requireRootViewer('worldspect.recovery.read');
  if(!gate.ok)return NextResponse.json(gate.body,{status:gate.status,headers:{'Cache-Control':'no-store'}});
  const generatedAt = new Date().toISOString()
  const requestedDate = normalizeDate(dateParam(request))
  const limitParam = Number(request.nextUrl.searchParams.get('limit') ?? 20)
  const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(100, Math.trunc(limitParam))) : 20
  const latest = request.nextUrl.searchParams.get('latest') === 'true'

  try {
    const service = gate.ctx.service

    if (latest) {
      const { data, error } = await service
        .from('worldspect_snapshots')
        .select('*')
        .order('observed_at', { ascending: false })
        .limit(limit)

      if (error) throw error

      return NextResponse.json({
        ok: true,
        state: Array.isArray(data) && data.length > 0 ? 'found' as RecoveryState : 'missing' as RecoveryState,
        mode: 'latest',
        generated_at: generatedAt,
        count: Array.isArray(data) ? data.length : 0,
        archiveOnly:true, boundary,
        snapshots: archiveSnapshots(data),
      },{headers:{'Cache-Control':'no-store'}})
    }

    const { start, end } = dayRange(requestedDate)
    const { data, error } = await service
      .from('worldspect_snapshots')
      .select('*')
      .gte('observed_at', start)
      .lte('observed_at', end)
      .order('observed_at', { ascending: false })
      .limit(limit)

    if (error) throw error

    return NextResponse.json({
      ok: true,
      state: Array.isArray(data) && data.length > 0 ? 'found' as RecoveryState : 'missing' as RecoveryState,
      mode: 'date',
      date: requestedDate,
      range: { start, end },
      generated_at: generatedAt,
      count: Array.isArray(data) ? data.length : 0,
      archiveOnly:true, boundary,
        snapshots: archiveSnapshots(data),
    },{headers:{'Cache-Control':'no-store'}})
  } catch (error) {
    return NextResponse.json({
      ok: false,
      state: 'failed' as RecoveryState,
      mode: latest ? 'latest' : 'date',
      date: latest ? null : requestedDate,
      generated_at: generatedAt,
      error: error instanceof Error ? error.message : 'worldspect_recovery_failed',
      archiveOnly:true,boundary,snapshots: [],
    }, { status: 200,headers:{'Cache-Control':'no-store'} })
  }
}
