import type { KernelContext, KernelSimulation } from '../kernelContext';
import { resolveNormalizedFieldVector } from '../materialEvidence';

export interface StakeholderDivergenceState {
  operatorAlignment: number|null;
  participantAlignment: number|null;
  systemAlignment: number|null;
  divergenceIndex: number|null;
  governanceRisk: number|null;
}
export function MultiStakeholderBootstrapAgent(context:KernelContext):KernelContext {
  const dimensions=['operatorAlignment','participantAlignment','systemAlignment'] as const;
  const measurement=resolveNormalizedFieldVector(context,'stakeholder',dimensions);
  const v=measurement.values;
  const state:StakeholderDivergenceState={operatorAlignment:v?.operatorAlignment??null,participantAlignment:v?.participantAlignment??null,
    systemAlignment:v?.systemAlignment??null,
    divergenceIndex:v?(Math.abs(v.operatorAlignment-v.participantAlignment)+Math.abs(v.participantAlignment-v.systemAlignment)+Math.abs(v.systemAlignment-v.operatorAlignment))/3:null,
    governanceRisk:null};
  const result={...state,measurementStatus:measurement.status,status:v?'DESCRIPTIVE_AGGREGATE':'ABSTAIN',
    scope:measurement.scope,methodId:measurement.methodId,observedAt:measurement.observedAt,
    requiredDimensions:measurement.requiredDimensions,evidenceRefs:measurement.evidenceRefs,epistemicClass:'SIMULATED',
    claimBoundary:'A descriptive aggregate of explicit stakeholder measurements is not stakeholder consent, governance risk, authority or RETURN.'};
  const simulation:KernelSimulation={simulator:'MultiStakeholderBootstrapAgent',output:result};
  context.simulations.push(simulation);
  context.metadata={...context.metadata,multiStakeholderBootstrap:{...result,executed:true,executedAt:new Date().toISOString()}};
  return context;
}
