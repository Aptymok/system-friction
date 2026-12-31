import type { KernelContext } from '../kernelContext';

export interface RealityCalibrationResult {
  predictionId: string;
  observedEvidenceId: string;
  predictedConfidence: number;
  observedConfidence: number;
  absoluteError: number;
  adjustmentRequired: boolean;
}

type Row = Record<string, unknown>;

function record(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function explicitPredictionRef(value: unknown) {
  const row = record(value);
  for (const key of ['predictionId', 'prediction_id', 'predictionRunId', 'prediction_run_id', 'predictiveRunId', 'predictive_run_id']) {
    if (typeof row[key] === 'string' && String(row[key]).trim()) return String(row[key]).trim();
  }
  const outcome = record(row.outcome);
  for (const key of ['predictionId', 'prediction_id', 'predictionRunId', 'prediction_run_id']) {
    if (typeof outcome[key] === 'string' && String(outcome[key]).trim()) return String(outcome[key]).trim();
  }
  return null;
}

export function RealityCalibrationAgent(context: KernelContext): KernelContext {
  // KernelPrediction.confidence describes the supplied estimate, whereas
  // KernelEvidence.confidence describes evidential support. Their difference
  // is not forecast loss. The actual predictive outcome/learning pipeline owns
  // comparable outcomes; this role can only identify review candidates.
  const unmatchedPredictionIds: string[] = [];
  const linkedObservedReturnCandidates: Array<{predictionId:string;observedEvidenceId:string}> = [];
  for(const prediction of context.predictions??[]){
    const linked=(context.evidence??[]).filter(item=>{
      const p=record(item.payload);
      return String(p.epistemicClass??p.epistemic_class).toUpperCase()==='OBSERVED'
        && explicitPredictionRef(p)===prediction.id;
    });
    if(!linked.length){unmatchedPredictionIds.push(prediction.id);continue;}
    for(const item of linked)linkedObservedReturnCandidates.push({predictionId:prediction.id,observedEvidenceId:item.id});
  }
  context.metadata={
    ...context.metadata,
    realityCalibration:{
      evaluated:0,adjustmentsRequired:0,results:[],
      unmatchedPredictionIds,linkedObservedReturnCandidates:linkedObservedReturnCandidates.length,
      candidateRefs:linkedObservedReturnCandidates.slice(0,50),
      learningTransferStatus:'NOT_ESTABLISHED',
      calibrationRule:'Prediction confidence and evidence confidence are not comparable outcomes. Explicitly linked observations are candidates only.',
      learningBoundary:'Use the existing predictive learning/outcome pipeline for a comparable observed RETURN, loss, and durable model update verification. No learning transfer is asserted here.',
      executedAt:new Date().toISOString(),
    },
  };
  return context;
}
