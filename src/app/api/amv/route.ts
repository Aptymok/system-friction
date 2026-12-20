import { NextResponse } from 'next/server'
import { runAmvRuntime } from '@/memory/amv/core/amvRuntime'
import { listAmvScopes } from '@/memory/amv/registry/scopeRegistry'
import { scopeHasPermission } from '@/memory/amv/core/amvScopePermissions'
import { AccessDeniedError, requireAuthenticatedUser } from '@/root/system/access/server'
import { requireRootViewer } from '@/root/server'

export const dynamic = 'force-dynamic'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function declaredClientContext(value: unknown) {
  if (!isRecord(value)) return undefined
  return {
    ...value,
    sourceState: 'declared',
    sourceTrust: 'declared',
    epistemicClass: 'DECLARED',
    provenance: {
      sourceType: 'external_client_supplied_context',
      epistemicClass: 'DECLARED',
      receivedAt: new Date().toISOString(),
    },
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  if (!isRecord(body)) return NextResponse.json({ ok: false, error: 'invalid_json' }, { status: 400 })

  const scope = typeof body.scope === 'string' ? body.scope.trim().toLowerCase() : ''
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!scope || !listAmvScopes().includes(scope)) {
    return NextResponse.json({ ok: false, error: 'unknown_scope', availableScopes: listAmvScopes() }, { status: 400 })
  }
  if (!message) return NextResponse.json({ ok: false, error: 'missing_message' }, { status: 400 })
  if (scope.length > 80 || message.length > 8_000) return NextResponse.json({ ok: false, error: 'amv_input_too_large' }, { status: 413 })
  if (body.selectedContext !== undefined) {
    let size = 0
    try { size = Buffer.byteLength(JSON.stringify(body.selectedContext), 'utf8') } catch { size = 32_001 }
    if (size > 32_000) return NextResponse.json({ ok: false, error: 'selected_context_too_large' }, { status: 413 })
  }

  const rootOnlyScopes = new Set(['root', 'governance-reality', 'predictive-engine'])
  if (rootOnlyScopes.has(scope)) {
    const gate = await requireRootViewer('root.amv.runtime.execute').catch(() => null)
    if (!gate?.ok) {
      return NextResponse.json(gate?.body ?? { ok: false, error: 'root_observer_access_required' }, {
        status: gate?.status ?? 503,
        headers: { 'Cache-Control': 'private, no-store' },
      })
    }
  } else {
    try {
      await requireAuthenticatedUser()
    } catch (error) {
      if (error instanceof AccessDeniedError) {
        return NextResponse.json({ ok: false, error: error.code }, { status: error.status, headers: { 'Cache-Control': 'private, no-store' } })
      }
      return NextResponse.json({ ok: false, error: 'authorization_unavailable' }, { status: 503, headers: { 'Cache-Control': 'private, no-store' } })
    }
    if (!scopeHasPermission(scope, 'read_visible_context')) {
      return NextResponse.json({ ok: false, error: 'amv_scope_permission_denied', scope }, { status: 403, headers: { 'Cache-Control': 'private, no-store' } })
    }
  }

  const result = await runAmvRuntime({ scope, message, selectedContext: declaredClientContext(body.selectedContext) })
  return NextResponse.json(result, { status: result.ok ? 200 : 400, headers: { 'Cache-Control': 'private, no-store' } })
}
