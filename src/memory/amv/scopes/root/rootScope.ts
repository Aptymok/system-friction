import type { AmvDecision, AmvScopeDefinition } from '../../core/amvTypes'
import { buildRootScopeContext } from './rootContextBuilder'
import { dominantRootAction } from './rootActions'

function record(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export const rootScope: AmvScopeDefinition = {
  id: 'root',
  subject: 'ROOT',
  buildContext: buildRootScopeContext,
  decide({ request, scopeContext }): AmvDecision {
    const context = scopeContext.context
    const field = record(context.rootFieldState)
    const ejector = record(context.rootEjectorDetector)
    const mihm = record(context.rootMihmTranslator)
    const governance = record(context.rootGovernanceTranslator)
    const agentOutputs = record(context.agentOutputs)
    const audit = record(agentOutputs.audit)
    const longitudinal = record(agentOutputs.longitudinal)

    // Explicit policy cues can request review; no psychological risk score
    // follows from lexical presence or an unavailable instrument.
    const hardStop = Boolean(ejector.hardStop)
    const governanceReview = Boolean(governance.needsHumanReview)
    const risk:AmvDecision['risk'] = hardStop?'hard_stop':governanceReview?'medium':'low'
    const action = dominantRootAction(risk)
    const routeChanging = hardStop || governanceReview || Boolean(ejector.closure) || risk !== 'low'
    const sourceState = String(field.sourceState ?? 'degraded')
    const mihmLabel = `MIHM · ${String(mihm.object ?? 'MISSING')} / ${String(mihm.node ?? 'MISSING')} / ${String(mihm.baseline ?? 'MISSING')}`

    return {
      event: `ROOT recibe senal: ${request.message}`,
      result: hardStop
        ? 'Señal de revisión por política; no se estima riesgo personal.'
        : `Lectura ROOT en ${mihmLabel}. ${String(audit.verdict ?? 'UNASSESSED')}.`,
      effect: governanceReview
        ? 'Zero Trust y Risk Management retienen accion hasta evidencia humana.'
        : `El campo queda en estado ${sourceState}; AMV no abre rutas paralelas.`,
      window: risk === 'hard_stop' ? 'Ahora; bloquear antes de cualquier ejecucion.' : String(longitudinal.verificationCriterion ?? 'Siguiente ciclo operativo.'),
      route: action.route,
      risk,
      confidence: 0, // legacy numeric field; UNASSESSED, not measured zero
      sourceTrust: sourceState === 'observed' ? 'observed' : sourceState === 'declared' ? 'declared' : 'degraded',
      changedDecision: routeChanging,
      warnings: ['ROOT_RISK_NOT_MEASURED_POLICY_ROUTING_ONLY','CONFIDENCE_UNASSESSED_NUMERIC_PROJECTION_ZERO',...(sourceState === 'observed' ? [] : sourceState === 'declared' ? ['root_context_declared_not_observed'] : ['root_context_degraded'])],
    }
  },
}
