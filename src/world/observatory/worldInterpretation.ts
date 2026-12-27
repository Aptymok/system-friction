import 'server-only';
import type { LlmProviderId } from '@/integrations/ai/providerRouter';
import type { SfiWorldInterfaceState } from '../worldInterfaceState';

export type SfiWorldInterpretation = {
  text: string;
  provider: LlmProviderId;
  model: string;
  generatedAt: string;
  degraded: boolean;
};

/** Current interface composites and native World context are not admitted
 * institutional measurements or calibrated pressure. Do not send them to a
 * provider or turn their numerical shape into factual field interpretation.
 * A future admitted instrument needs its own evidenced evaluation contract. */
export async function buildWorldInterpretation(
  _state: Pick<SfiWorldInterfaceState, 'coreIndicators' | 'domainBreakdown' | 'nodes' | 'generatedAt'>,
): Promise<SfiWorldInterpretation> {
  return {
    text:'No hay mediciones admitidas de presión WSV/NTI, IHG ni LDI. Los registros operativos y el contexto nativo, cuando estén disponibles, no demuestran estabilidad, urgencia, desgaste ni persistencia del campo. La siguiente lectura requiere una medición calibrada y evidencia independiente.',
    provider:'degraded',model:'not_invoked',generatedAt:new Date().toISOString(),degraded:true,
  };
}
