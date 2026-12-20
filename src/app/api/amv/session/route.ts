import { NextResponse } from 'next/server'
import { createAmvSession } from '@/memory/amv/core/amvRuntime'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const body: unknown = await req.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ ok: false, error: 'invalid_json' }, { status: 400 })
  }
  const scope = (body as Record<string, unknown>).scope
  if (scope !== undefined && (typeof scope !== 'string' || !scope.trim())) {
    return NextResponse.json({ ok: false, error: 'invalid_scope' }, { status: 400 })
  }
  const result = createAmvSession(typeof scope === 'string' ? scope : 'root')
  return NextResponse.json(result, { status: result.ok ? 200 : 400, headers: { 'Cache-Control': 'private, no-store' } })
}
