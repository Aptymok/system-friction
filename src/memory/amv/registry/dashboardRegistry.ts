import { rootDashboardSpec } from '../scopes/root/rootDashboardSpec'
import { AMV_ECOSYSTEM_INSTRUMENTS, buildEcosystemDashboardSpec } from '../core/ecosystemInstrumentFactory'
import type { AmvDashboardSpec } from '../core/dashboardSpecTypes'

export const scorefrictionDashboardSpec = buildEcosystemDashboardSpec(AMV_ECOSYSTEM_INSTRUMENTS.scorefriction)

const dashboards: AmvDashboardSpec[] = [
  rootDashboardSpec,
  buildEcosystemDashboardSpec(AMV_ECOSYSTEM_INSTRUMENTS['governance-reality']),
  scorefrictionDashboardSpec,
  buildEcosystemDashboardSpec(AMV_ECOSYSTEM_INSTRUMENTS['cluster-atlas']),
  buildEcosystemDashboardSpec(AMV_ECOSYSTEM_INSTRUMENTS['signal-vane']),
  buildEcosystemDashboardSpec(AMV_ECOSYSTEM_INSTRUMENTS['cognitive-twin-engine']),
]
const AMV_DASHBOARDS: Record<string, AmvDashboardSpec> = Object.fromEntries(dashboards.map((dashboard) => [dashboard.id, dashboard]))

export function getAmvDashboard(id: string) {
  return AMV_DASHBOARDS[id]
}

export function getAmvDashboardByScope(scope: string) {
  return Object.values(AMV_DASHBOARDS).find((dashboard) => dashboard.scope === scope)
}

export function listAmvDashboards() {
  return Object.values(AMV_DASHBOARDS)
}
