import 'server-only';

import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { readUniversalCycleHistory } from '@/core/cycle/universalSignalCycle';
import { getVerifiedLatestUniversalReturnContrast } from '@/core/cycle/universalCalibrationState';
import { SFI_INDEPENDENT_INTERVAL_RETURN, evaluateIndependentIntervalReturn, independentIntervalReceiptsMatch, parseExplicitUtcInstant } from '@/core/cycle/universalReturnContrastIdempotency';

export const SFI_CT_ADAPTIVE_LEARNING_CONTEXT = 'SFI-CT-ADAPTIVE-LEARNING-1.2' as const;
type Row=Record<string,unknown>;
type Scope={tenantId:string;actorId:string};
const row=(value:unknown):Row=>value&&typeof value==='object'&&!Array.isArray(value)?value as Row:{};
const text=(value:unknown)=>typeof value==='string'&&value.trim()?value.trim():null;
const knownAt=(event:Row,cutoff:string)=>{const bound=parseExplicitUtcInstant(cutoff);return Boolean(bound&&[event.occurred_at,event.created_at].every(t=>{const at=parseExplicitUtcInstant(t);return at!==null&&at.microseconds<=bound.microseconds;}));};
const CANDIDATE='SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED';
const TERMINAL=['SFI_UNIVERSAL_LEARNING_PROMOTED','SFI_UNIVERSAL_LEARNING_REJECTED'];
const boundary='Scoped current observed interval contrasts may inform future context as non-canonical revisions. No evidence, authority, canon, personal diagnosis or model training is inherited. Source identity separation is not proof of metrological independence.';

export function projectAdaptiveUniversalRevision(input:{candidate:Row;events:Row[];evidence:Row[];scope:Scope;cutoff:string}){
 const {candidate,scope,cutoff}=input;
 if(!scope.actorId||!scope.tenantId||!knownAt(candidate,cutoff)||candidate.event_name!==CANDIDATE||candidate.epistemic_class!=='derived'||!text(candidate.hash_self))return null;
 const p=row(candidate.payload),id=text(candidate.event_id),cycleId=text(p.cycleId),lineage=row(p.lineage);
 if(!id||!cycleId||p.tenantId!==scope.tenantId||p.classification!=='CALIBRATED_RETURN'||p.eligibleForRootPromotion!==true||p.confidenceAssessment!=='UNASSESSED'||p.metrologicalIndependenceVerified!==false)return null;
 const events=input.events.filter(e=>knownAt(e,cutoff));
 const opening=events.find(e=>e.event_name==='SFI_UNIVERSAL_CYCLE_OPENED'),owner=row(opening?.payload);
 if(owner.actorId!==scope.actorId||owner.tenantId!==scope.tenantId||owner.cycleId!==cycleId)return null;
 if(events.some(e=>TERMINAL.includes(String(e.event_name))&&row(e.payload).candidateEventId===id))return null;
 const contrast=getVerifiedLatestUniversalReturnContrast(events),value=row(contrast?.payload),interval=row(value.independentInterval),receipt=row(interval.receipt);
 if(!contrast||!knownAt(contrast,cutoff)||contrast.event_id!==lineage.contrastEventId||!text(contrast.hash_self)||
 value.tenantId!==scope.tenantId||value.cycleId!==cycleId||value.contrastMode!=='DETERMINISTIC_INTERVAL'||value.classificationSource!=='DETERMINISTIC_INTERVAL'||value.additionalModelCalls!==0||
 interval.contract!==SFI_INDEPENDENT_INTERVAL_RETURN||receipt.canonicalMutation!==false||interval.classification!==value.classification||
 !['CONFIRMED','CONTRADICTED'].includes(String(value.classification))||
 !Array.isArray(receipt.baseline)||!receipt.baseline.length||!Array.isArray(receipt.observations)||!receipt.observations.length)return null;
 const observedReturn=events.find(e=>e.event_name==='SFI_UNIVERSAL_RETURN_RECORDED'&&e.event_id===lineage.returnEventId);
 if(!observedReturn)return null;
 const designs=events.flatMap(event=>{
  if(Number(event.sequence)>=Number(observedReturn.sequence))return [];
  const ep=row(event.payload),source=event.event_name==='SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED'?ep:
    event.event_name==='SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED'?row(ep.result):
    event.event_name==='SFI_UNIVERSAL_AI_SYNTHESIS_COMPLETED'?row(ep.synthesis):{};
  return (Array.isArray(source.predictions)?source.predictions:[]).flatMap(prediction=>{
    const plan=row(row(prediction).operationalContrast);
    return plan.contract===SFI_INDEPENDENT_INTERVAL_RETURN?[{plan,event}]:[];
  });
 });
 const frozen=designs[0];
 if(!frozen||new Set(designs.map(x=>JSON.stringify(x.plan))).size!==1)return null;
 const refs=(v:unknown[])=>v.map(x=>row(x).eventId);
 const baselineRefs=refs(receipt.baseline),observedRefs=refs(receipt.observations);
 const evidence=input.evidence.filter(e=>knownAt(e,cutoff));
 const recomputed=evaluateIndependentIntervalReturn({prediction:frozen.plan,preregisteredAt:String(frozen.event.created_at??''),preregisteredSequence:Number(frozen.event.sequence),
   returnAt:String(observedReturn.created_at??''),returnSequence:Number(observedReturn.sequence),
   tenantId:scope.tenantId,cycleId,baselineEvents:evidence.filter(e=>baselineRefs.includes(e.event_id)),returnEvents:evidence.filter(e=>observedRefs.includes(e.event_id))});
 if(recomputed.classification!==value.classification||!independentIntervalReceiptsMatch(receipt,recomputed.receipt))return null;
 const closure=events.find(e=>e.event_name==='SFI_UNIVERSAL_CYCLE_CLOSED'&&e.event_id===lineage.closureEventId);
 if(!closure||row(closure.payload).tenantId!==scope.tenantId)return null;
 // Never surface the model's raw synthesis, transcript or closure narrative.
 // Keep a bounded operational revision, including negative results.
 return {candidateEventId:id,cycleId,occurredAt:candidate.occurred_at,classification:'CALIBRATED_RETURN',
  authority:'ADAPTIVE_NON_CANONICAL',revision:{classification:value.classification,quantity:receipt.quantity,unit:receipt.unit,scope:receipt.scope,
   expectedLow:receipt.expectedLow,expectedHigh:receipt.expectedHigh,windowStart:receipt.windowStart,windowEnd:receipt.windowEnd,
   priorConfidence:value.priorConfidence,updatedConfidence:value.updatedConfidence,confidenceBoundary:value.confidenceBoundary,
   baselineRefs:receipt.baseline.map(x=>row(x).eventId),observationRefs:receipt.observations.map(x=>row(x).eventId),
   contrastEventId:contrast.event_id,contrastHash:contrast.hash_self,sourceBoundary:receipt.sourceBoundary},
  sourceLineage:{returnEventId:lineage.returnEventId,contrastEventId:lineage.contrastEventId,closureEventId:lineage.closureEventId},
  canonicalMutation:false,additionalModelCalls:0};
}

export async function readAdaptiveUniversalLearningContext(limit=6,sourceCutoff?:string|null,scope?:Scope){
 const cutoff=parseExplicitUtcInstant(sourceCutoff)?.canonical??null;
 const base={contract:SFI_CT_ADAPTIVE_LEARNING_CONTEXT,generatedAt:new Date().toISOString(),sourceCutoff:cutoff,adaptiveCandidates:[] as NonNullable<ReturnType<typeof projectAdaptiveUniversalRevision>>[],promotedCandidateIds:[] as string[],rejectedCandidateIds:[] as string[],boundary};
 if(!scope?.tenantId||!scope.actorId||!cutoff)return {...base,warning:'ADAPTIVE_SCOPE_OR_CUTOFF_REQUIRED'};
 const db=createServiceSupabaseClient();
 const result=await db.from('epistemic_events').select('sequence,event_id,event_name,epistemic_class,payload,lineage,occurred_at,created_at,hash_self')
  .eq('event_name',CANDIDATE).eq('payload->>tenantId',scope.tenantId).lte('occurred_at',cutoff).lte('created_at',cutoff).order('sequence',{ascending:false}).limit(Math.max(1,Math.min(6,limit)));
 if(result.error)return {...base,warning:'ADAPTIVE_CANDIDATE_READ_UNAVAILABLE'};
 const warnings:string[]=[];
 const seen=new Set<string>();
 for(const candidate of (result.data??[]) as Row[]){
  const cycleId=text(row(candidate.payload).cycleId);
  if(!cycleId||seen.has(cycleId))continue;
  seen.add(cycleId);
  const history=await readUniversalCycleHistory(cycleId);
  if(!history.ok){warnings.push('ADAPTIVE_HISTORY_UNAVAILABLE');continue;}
  const contrast=getVerifiedLatestUniversalReturnContrast(history.events.filter(e=>knownAt(e,cutoff)));
  const r=row(row(row(contrast?.payload).independentInterval).receipt);
  const refs=[...(Array.isArray(r.baseline)?r.baseline:[]),...(Array.isArray(r.observations)?r.observations:[])].map(v=>text(row(v).eventId)).filter((v):v is string=>Boolean(v));
  if(!refs.length||refs.length>70)continue;
  const evidence=await db.from('epistemic_events').select('event_id,event_name,epistemic_class,payload,sequence,source,lineage,occurred_at,created_at,hash_self').in('event_id',[...new Set(refs)]);
  if(evidence.error){warnings.push('ADAPTIVE_EVIDENCE_READ_UNAVAILABLE');continue;}
  const revision=projectAdaptiveUniversalRevision({candidate,events:history.events,evidence:(evidence.data??[]) as Row[],scope,cutoff});
  if(revision)base.adaptiveCandidates.push(revision);
 }
 return {...base,warning:warnings.length?[...new Set(warnings)].join(';'):null};
}
