import { getAmvDashboardByScope, listAmvDashboards } from '../registry/dashboardRegistry'
import { getAmvScope, listAmvScopes } from '../registry/scopeRegistry'
import { buildScoreFrictionScopeState } from '../scopes/scorefriction/scorefrictionStateConnector'
import { buildAmvCanonicalScopeState } from './amvCanonicalStateConnector'
import type { AmvScopeState, AmvScopeStateError } from './amvScopeStateTypes'

function labelForScope(scope: string) {
  return scope.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
}

export function buildDegradedAmvScopeState(scope: string, warning?: string): AmvScopeState {
  const dashboardSpec = getAmvDashboardByScope(scope)
  return {
    ok: true, scope, label: dashboardSpec?.title ?? labelForScope(scope), state: 'degraded', dashboardSpec,
    latestReading: null, sourceTrust: 'degraded',
    evidenceSummary: { count: 0, verified: 0, declared: 0, derived: 0, degraded: 1, sandbox: 0, audit: 0, unclassified: 0, sourceCoverage: 0 },
    recentEvents: [],
    archiveLayerSummary: [
      { layer: 'technical_audit', count: 1, canFeedRegime: false },
      { layer: 'living_observatory', count: 0, canFeedRegime: false },
      { layer: 'sandbox', count: 0, canFeedRegime: false },
    ],
    warnings: [warning ?? 'Contrato observable disponible. Sin estado vivo suficiente.'],
    canFeedRegime: false, canSupportAttractor: false,
  }
}

export async function buildAmvScopeState(scopeInput: string): Promise<AmvScopeState | AmvScopeStateError> {
  const scope = scopeInput.trim().toLowerCase()
  if (!scope) return { ok: false, error: 'missing_scope', availableScopes: listAmvScopes() }
  if (!getAmvScope(scope)) return { ok: false, error: 'unknown_scope', availableScopes: listAmvScopes() }
  if (scope === 'scorefriction') return buildScoreFrictionScopeState()
  try {
    const state = await buildAmvCanonicalScopeState(scope, getAmvDashboardByScope(scope))
    if (state.ok) return state
    return buildDegradedAmvScopeState(scope, state.error)
  } catch (error) {
    return buildDegradedAmvScopeState(scope, error instanceof Error ? error.message : 'amv_canonical_state_read_failed')
  }
}

export async function buildAllAmvScopeStates() {
  const scopes = listAmvScopes()
  const states = await Promise.all(scopes.map((scope) => buildAmvScopeState(scope)))
  return states.filter((state): state is AmvScopeState => state.ok)
}

export function listAmvDashboardContracts() {
  return listAmvDashboards().map((dashboard) => ({
    scope: dashboard.scope, title: dashboard.title, panels: dashboard.panels.length, lanes: dashboard.lanes,
    hasStateConnector: true,
    connectorType: dashboard.scope === 'scorefriction' ? 'SCOREFRICTION_CANONICAL_CONNECTOR' : 'SFI_CANONICAL_READ_MODELS',
  }))
}
