import type { KernelContext, KernelSimulation } from '../kernelContext';
import { resolveNormalizedFieldVector } from '../materialEvidence';

export interface CulturalFieldState {
  narrativeSignal: number | null;
  symbolSignal: number | null;
  attentionSignal: number | null;
  transmissionSignal: number | null;
  culturalPropagationIndex: number | null;
}
export function CulturalFieldSimulatorAgent(context:KernelContext):KernelContext {
  const dimensions=["narrativeSignal","symbolSignal","attentionSignal","transmissionSignal"] as const;
  const measurement=resolveNormalizedFieldVector(context,'cultural',dimensions);
  const value=(k:typeof dimensions[number])=>measurement.values?.[k]??null;
  const state:CulturalFieldState={
    narrativeSignal:value('narrativeSignal'),
    symbolSignal:value('symbolSignal'),
    attentionSignal:value('attentionSignal'),
    transmissionSignal:value('transmissionSignal'),
    culturalPropagationIndex:measurement.values?dimensions.reduce((sum,k)=>sum+measurement.values![k],0)/dimensions.length:null,
  };
  const result={...state,measurementStatus:measurement.status,status:measurement.values?'DESCRIPTIVE_AGGREGATE':'ABSTAIN',
    scope:measurement.scope,methodId:measurement.methodId,observedAt:measurement.observedAt,
    requiredDimensions:measurement.requiredDimensions,evidenceRefs:measurement.evidenceRefs,
    epistemicClass:'SIMULATED',claimBoundary:'Only an explicitly normalized material vector can support this descriptive equal-weight aggregate. No validated field state, individual attribute, causal effect, prediction or RETURN is asserted.'};
  const simulation:KernelSimulation={simulator:'CulturalFieldSimulatorAgent',output:result};
  context.simulations.push(simulation);
  context.metadata={...context.metadata,culturalFieldSimulation:{...result,executed:true,culturalIndex:state.culturalPropagationIndex,executedAt:new Date().toISOString()}};
  return context;
}
