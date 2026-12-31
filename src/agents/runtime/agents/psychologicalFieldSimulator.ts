import type { KernelContext, KernelSimulation } from '../kernelContext';
import { resolveNormalizedFieldVector } from '../materialEvidence';

export interface PsychologicalFieldState {
  desireSignal: number | null;
  fearSignal: number | null;
  memorySignal: number | null;
  rewardSignal: number | null;
  psychologicalTensionIndex: number | null;
}
export function PsychologicalFieldSimulatorAgent(context:KernelContext):KernelContext {
  const dimensions=["desireSignal","fearSignal","memorySignal","rewardSignal"] as const;
  const measurement=resolveNormalizedFieldVector(context,'psychological',dimensions);
  const value=(k:typeof dimensions[number])=>measurement.values?.[k]??null;
  const state:PsychologicalFieldState={
    desireSignal:value('desireSignal'),
    fearSignal:value('fearSignal'),
    memorySignal:value('memorySignal'),
    rewardSignal:value('rewardSignal'),
    psychologicalTensionIndex:measurement.values?dimensions.reduce((sum,k)=>sum+measurement.values![k],0)/dimensions.length:null,
  };
  const result={...state,measurementStatus:measurement.status,status:measurement.values?'DESCRIPTIVE_AGGREGATE':'ABSTAIN',
    scope:measurement.scope,methodId:measurement.methodId,observedAt:measurement.observedAt,
    requiredDimensions:measurement.requiredDimensions,evidenceRefs:measurement.evidenceRefs,
    epistemicClass:'SIMULATED',claimBoundary:'Only an explicitly normalized material vector can support this descriptive equal-weight aggregate. No validated field state, individual attribute, causal effect, prediction or RETURN is asserted.'};
  const simulation:KernelSimulation={simulator:'PsychologicalFieldSimulatorAgent',output:result};
  context.simulations.push(simulation);
  context.metadata={...context.metadata,psychologicalFieldSimulation:{...result,executed:true,psychologicalIndex:state.psychologicalTensionIndex,executedAt:new Date().toISOString()}};
  return context;
}
