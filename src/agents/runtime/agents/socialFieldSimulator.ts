import type { KernelContext, KernelSimulation } from '../kernelContext';
import { resolveNormalizedFieldVector } from '../materialEvidence';

export interface SocialFieldState {
  populationSignal: number | null;
  trustSignal: number | null;
  interactionSignal: number | null;
  culturalSignal: number | null;
  stabilityIndex: number | null;
}
export function SocialFieldSimulatorAgent(context:KernelContext):KernelContext {
  const dimensions=["populationSignal","trustSignal","interactionSignal","culturalSignal"] as const;
  const measurement=resolveNormalizedFieldVector(context,'social',dimensions);
  const value=(k:typeof dimensions[number])=>measurement.values?.[k]??null;
  const state:SocialFieldState={
    populationSignal:value('populationSignal'),
    trustSignal:value('trustSignal'),
    interactionSignal:value('interactionSignal'),
    culturalSignal:value('culturalSignal'),
    stabilityIndex:measurement.values?dimensions.reduce((sum,k)=>sum+measurement.values![k],0)/dimensions.length:null,
  };
  const result={...state,measurementStatus:measurement.status,status:measurement.values?'DESCRIPTIVE_AGGREGATE':'ABSTAIN',
    scope:measurement.scope,methodId:measurement.methodId,observedAt:measurement.observedAt,
    requiredDimensions:measurement.requiredDimensions,evidenceRefs:measurement.evidenceRefs,
    epistemicClass:'SIMULATED',claimBoundary:'Only an explicitly normalized material vector can support this descriptive equal-weight aggregate. No validated field state, individual attribute, causal effect, prediction or RETURN is asserted.'};
  const simulation:KernelSimulation={simulator:'SocialFieldSimulatorAgent',output:result};
  context.simulations.push(simulation);
  context.metadata={...context.metadata,socialFieldSimulation:{...result,executed:true,stabilityIndex:state.stabilityIndex,executedAt:new Date().toISOString()}};
  return context;
}
