import { listAmvDashboards } from './dashboardRegistry'
import type { AmvInstrumentDefinition } from '../core/instrumentTypes'

const AMV_INSTRUMENTS: Record<string, AmvInstrumentDefinition> = Object.fromEntries(
  listAmvDashboards().map(({ instrument }) => [instrument.id, instrument]),
)

export function getAmvInstrument(id: string) {
  return AMV_INSTRUMENTS[id]
}

export function getAmvInstrumentByScope(scope: string) {
  return Object.values(AMV_INSTRUMENTS).find((instrument) => instrument.scope === scope)
}

export function listAmvInstruments() {
  return Object.values(AMV_INSTRUMENTS)
}
