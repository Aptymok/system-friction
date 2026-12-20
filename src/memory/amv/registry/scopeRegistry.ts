import { AMV_ECOSYSTEM_INSTRUMENTS, createEcosystemScope } from '../core/ecosystemInstrumentFactory'
import { rootScope } from '../scopes/root/rootScope'
import { clusterAtlasScope } from '../scopes/cluster-atlas/cluster-atlasScope'
import { signalVaneScope } from '../scopes/signal-vane/signal-vaneScope'
import { predictiveEngineScope } from '../scopes/predictive-engine/predictive-engineScope'
import type { AmvScopeDefinition } from '../core/amvTypes'
import { getAmvInstrumentByScope } from './instrumentRegistry'

const AMV_SCOPES: Record<string, AmvScopeDefinition> = {
  [rootScope.id]: rootScope,
  'governance-reality': createEcosystemScope(AMV_ECOSYSTEM_INSTRUMENTS['governance-reality']),
  'scorefriction': createEcosystemScope(AMV_ECOSYSTEM_INSTRUMENTS['scorefriction']),
  [clusterAtlasScope.id]: clusterAtlasScope,
  [signalVaneScope.id]: signalVaneScope,
  'cognitive-twin-engine': createEcosystemScope(AMV_ECOSYSTEM_INSTRUMENTS['cognitive-twin-engine']),
  [predictiveEngineScope.id]: predictiveEngineScope,
}

export function getAmvScope(scope: string) {
  return Object.prototype.hasOwnProperty.call(AMV_SCOPES, scope) ? AMV_SCOPES[scope] : undefined
}

export function listAmvScopes() {
  return Object.keys(AMV_SCOPES)
}

export function getAmvScopeInstrument(scope: string) {
  return getAmvInstrumentByScope(scope)
}
