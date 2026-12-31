import type { KernelContext, KernelSimulation } from '../kernelContext';
import { resolveNormalizedFieldVector } from '../materialEvidence';

export interface PolicyFieldState {
  governanceSignal: number | null;
  regulationSignal: number | null;
  institutionalSignal: number | null;
  accountabilitySignal: number | null;
  policyStabilityIndex: number | null;
}
export function PolicyFieldSimulatorAgent(context:KernelContext):KernelContext {
  const dimensions=["governanceSignal","regulationSignal","institutionalSignal","accountabilitySignal"] as const;
  const measurement=resolveNormalizedFieldVector(context,'policy',dimensions);
  const value=(k:typeof dimensions[number])=>measurement.values?.[k]??null;
  const state:PolicyFieldState={
    governanceSignal:value('governanceSignal'),
    regulationSignal:value('regulationSignal'),
    institutionalSignal:value('institutionalSignal'),
    accountabilitySignal:value('accountabilitySignal'),
    policyStabilityIndex:measurement.values?dimensions.reduce((sum,k)=>sum+measurement.values![k],0)/dimensions.length:null,
  };
  const result={...state,measurementStatus:measurement.status,status:measurement.values?'DESCRIPTIVE_AGGREGATE':'ABSTAIN',
    scope:measurement.scope,methodId:measurement.methodId,observedAt:measurement.observedAt,
    requiredDimensions:measurement.requiredDimensions,evidenceRefs:measurement.evidenceRefs,
    epistemicClass:'SIMULATED',claimBoundary:'Only an explicitly normalized material vector can support this descriptive equal-weight aggregate. No validated field state, individual attribute, causal effect, prediction or RETURN is asserted.'};
  const simulation:KernelSimulation={simulator:'PolicyFieldSimulatorAgent',output:result};
  context.simulations.push(simulation);
  context.metadata={...context.metadata,policyFieldSimulation:{...result,executed:true,policyIndex:state.policyStabilityIndex,executedAt:new Date().toISOString()}};
  return context;
}
