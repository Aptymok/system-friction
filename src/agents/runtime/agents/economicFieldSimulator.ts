import type { KernelContext, KernelEvidence, KernelSimulation } from '../kernelContext';

const MODEL = 'SFI-ECONOMIC-TEMPORAL-BASELINE-2.2';
type Row = Record<string, unknown>;
type Frequency = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
type Observation = {
  seriesId: string; indicator: string; scope: string; unit: string; frequency: Frequency;
  period: string; ordinal: number; value: number; evidenceId: string; availableAt: string; releasedAt: string | null; periodEnd: number;
};
const row = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;
const time = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;
const WB_INDICATORS: Record<string, string> = {
  'SL.UEM.TOTL.ZS': 'percent_of_labor_force',
  'FP.CPI.TOTL.ZG': 'annual_percent_change',
  'NY.GDP.MKTP.KD.ZG': 'annual_percent_change',
};

function ordinal(period: string, frequency: Frequency): number | null {
  if (frequency === 'ANNUAL' && /^\d{4}$/.test(period)) return +period;
  const q=/^(\d{4})-Q([1-4])$/.exec(period);
  if(frequency==='QUARTERLY')return q?+q[1]*4+ +q[2]-1:null;
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period);
  return frequency === 'MONTHLY' && m ? +m[1] * 12 + +m[2] - 1 : null;
}
function periodAt(index: number, frequency: Frequency) {
  return frequency === 'ANNUAL' ? String(index) : frequency==='QUARTERLY'?`${Math.floor(index/4)}-Q${index%4+1}`: `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`;
}

function readObservations(evidence: KernelEvidence, cutoff: number | null): Observation[] {
  const envelope = row(evidence.payload);
  const upstream = row(envelope.payload);
  const availableAt = text(envelope.availableAt) ?? text(envelope.fetchedAt);
  const available = time(availableAt);
  // Do not infer data, publication time, scope or units from free text.
  if (!availableAt || available === null || cutoff === null || available > cutoff ||
      !['OBSERVED', 'IMPORTED'].includes(String(envelope.epistemicClass))) return [];

  const explicit = Array.isArray(upstream.economicObservations) ? upstream.economicObservations : [];
  let candidates: unknown[] = explicit;
  // Existing World Bank collector uses WLD. The source URL, indicator and
  // period provide the series identity; repeated fetches are revisions, not time steps.
  if (envelope.persistenceSource === 'world_source_observations' &&
      envelope.publisher === 'World Bank' && envelope.observationKind === 'measurement') {
    const indicator = text(upstream.indicator);
    const path = text(envelope.sourceUrl);
    const match = path && /^https:\/\/api\.worldbank\.org\/v2\/country\/(WLD|[A-Z]{3})\/indicator\/([A-Z.]+)$/.exec(path);
    if (indicator && match && match[2] === indicator && WB_INDICATORS[indicator]) {
      candidates = [{ seriesId: `WorldBank:${match[1]}:${indicator}`, indicator, scope: match[1], unit: WB_INDICATORS[indicator],
        frequency: 'ANNUAL', period: String(upstream.date ?? ''), value: upstream.value }];
    }
  }
  if(envelope.persistenceSource==='world_source_observations'&&envelope.publisher==='INEGI'&&envelope.observationKind==='statistical_series_point'&&!explicit.length){
    const indicator=text(upstream.indicatorId), geo=text(upstream.geography), unit=text(upstream.unit), rawPeriod=text(upstream.referencePeriod);
    const label=text(upstream.frequency)?.toUpperCase();
    const frequency=label==='QUARTERLY'||label==='TRIMESTRAL'?'QUARTERLY':label==='MONTHLY'||label==='MENSUAL'?'MONTHLY':label==='ANNUAL'||label==='ANUAL'?'ANNUAL':null;
    // Opaque catalog identifiers are never guessed. An explicitly declared
    // quarterly frequency disambiguates INEGI's yyyy/nn reference period.
    let period=rawPeriod?.replace('/','-');
    if(frequency==='QUARTERLY'&&period){const q=/^(\d{4})-(?:Q|T|0)?([1-4])$/.exec(period);period=q?`${q[1]}-Q${q[2]}`:undefined;}
    if(indicator&&geo&&unit&&frequency&&period)candidates=[{seriesId:`INEGI:${indicator}:${geo}`,indicator,scope:`MX-INEGI:${geo}`,unit,frequency,period,value:upstream.value}];
  }
  return candidates.flatMap(candidate => {
    const v = row(candidate);
    const seriesId = text(v.seriesId), indicator = text(v.indicator), scope = text(v.scope), unit = text(v.unit), period = text(v.period);
    const frequency = v.frequency === 'MONTHLY' || v.frequency === 'QUARTERLY' || v.frequency === 'ANNUAL' ? v.frequency : null;
    const value = typeof v.value === 'number' && Number.isFinite(v.value) ? v.value : null;
    if (!seriesId || !indicator || !scope || !unit || !period || !frequency || value === null) return [];
    const index = ordinal(period, frequency);
    const year=Number(period.slice(0,4));
    const month=frequency==='ANNUAL'?12:frequency==='QUARTERLY'?Number(period.slice(-1))*3:Number(period.slice(-2));
    const periodTime=Date.UTC(year,month,1)-1;
    if (index === null || !Number.isFinite(periodTime) || periodTime > cutoff) return [];
    return [{seriesId, indicator, scope, unit, frequency, period, ordinal:index, value, evidenceId: evidence.id, availableAt:new Date(available).toISOString(),releasedAt:text(envelope.releasedAt),periodEnd:periodTime}];
  });
}

function linear(points: Observation[], next: number) {
  const n=points.length;
  const mx=points.reduce((s,p)=>s+p.ordinal,0)/n, my=points.reduce((s,p)=>s+p.value,0)/n;
  const denom=points.reduce((s,p)=>s+(p.ordinal-mx)**2,0);
  const slope=denom>0? points.reduce((s,p)=>s+(p.ordinal-mx)*(p.value-my),0)/denom : 0;
  return my+slope*(next-mx);
}
function inspectSeries(points: Observation[], horizon: number | null, cutoff: number) {
  const identity=points[0];
  const byPeriod=new Map<number,Observation[]>();
  for(const p of points){const versions=byPeriod.get(p.ordinal)??[];versions.push(p);byPeriod.set(p.ordinal,versions);}
  let conflict=false;
  const series=[...byPeriod.values()].map(versions=>{
    versions.sort((a,b)=>b.availableAt.localeCompare(a.availableAt)||a.evidenceId.localeCompare(b.evidenceId));
    const latest=versions[0];
    if(versions.some(p=>p.availableAt===latest.availableAt&&p.value!==latest.value))conflict=true;
    return latest;
  }).sort((a,b)=>a.ordinal-b.ordinal);
  const last=series[series.length-1];
  const first=series[0];
  const asOf=new Date(cutoff),year=asOf.getUTCFullYear(),month=asOf.getUTCMonth();
  const lastComplete=identity.frequency==='ANNUAL'?year-1:
    identity.frequency==='QUARTERLY'?year*4+Math.floor(month/3)-1:year*12+month-1;
  const missingClosedPeriods=Math.max(0,lastComplete-last.ordinal);
  const freshness=missingClosedPeriods===0?'CURRENT':missingClosedPeriods===1?'LAGGING':'STALE';
  // One missed complete period is a conservative operational allowance for
  // release lag, not a learned physical decay constant.
  const temporalCoverage={firstPeriod:first.period,lastCompletePeriod:periodAt(lastComplete,identity.frequency),
    missingClosedPeriods,missingInteriorPeriods:last.ordinal-first.ordinal+1-series.length,
    ageDays:Math.max(0,(cutoff-last.periodEnd)/86_400_000),
    latestAvailableAt:last.availableAt,latestReleaseAt:last.releasedAt,
    revisedPeriods:[...byPeriod.values()].filter(v=>new Set(v.map(p=>p.value)).size>1).length,
    freshness,policy:'STALE_AFTER_TWO_MISSING_COMPLETE_PERIODS_NOT_PHYSICAL_DECAY'};
  const base={seriesId:identity.seriesId,indicator:identity.indicator,scope:identity.scope,unit:identity.unit,frequency:identity.frequency,
    observations:series.map(p=>({period:p.period,value:p.value,evidenceId:p.evidenceId,availableAt:p.availableAt})),
    observationCount:series.length, latestPeriod:last.period, temporalCoverage, evidenceRefs:[...new Set(points.map(p=>p.evidenceId))]};
  const reason=conflict?'CONFLICTING_SAME_VINTAGE':
    series.length<6?'AT_LEAST_SIX_DISTINCT_PERIODS_REQUIRED':
    series.some((p,i)=>i>0&&p.ordinal!==series[i-1].ordinal+1)?'MISSING_COMPARABLE_PERIODS':
    horizon===null?'EXPLICIT_HORIZON_REQUIRED':null;
  if(reason)return {...base,status:'INSUFFICIENT_EVIDENCE' as const,reason,forecast:[],retrospective:null};
  // Expanding-window one-step comparison, on the last three observations.
  // The latest-vintage series is not falsely represented as information available at those past dates.
  let persistenceError=0, trendError=0;
  const holdout=Math.min(3,series.length-3);
  for(let i=series.length-holdout;i<series.length;i++){
    const train=series.slice(0,i), actual=series[i];
    persistenceError+=Math.abs(actual.value-train[train.length-1].value);
    trendError+=Math.abs(actual.value-linear(train,actual.ordinal));
  }
  const persistenceMae=persistenceError/holdout, trendMae=trendError/holdout;
  const selected=trendMae<persistenceMae?'LINEAR_TREND':'LAST_OBSERVATION';
  const forecast=Array.from({length:horizon!},(_,i)=>{
    const p=last.ordinal+i+1, value=selected==='LINEAR_TREND'?linear(series,p):last.value;
    return {period:periodAt(p,identity.frequency),value:Number(value.toFixed(6)),epistemicClass:'SIMULATED',
      temporalPosition:p<=lastComplete?'ELAPSED_UNOBSERVED':p===lastComplete+1?'IN_PROGRESS':'FUTURE'};
  });
  // Contrast multi-step errors against persistence using the available vintage.
  // No increasing uncertainty curve is fabricated; untestable horizons stay null.
  const errorByHorizon=Array.from({length:horizon!},(_,i)=>{
    const steps=i+1;let baselineError=0,linearError=0,count=0;
    for(let origin=3;origin+steps-1<series.length;origin++){
      const training=series.slice(0,origin),actual=series[origin+steps-1];
      baselineError+=Math.abs(actual.value-training[training.length-1].value);
      linearError+=Math.abs(actual.value-linear(training,actual.ordinal));
      count++;
    }
    return {steps,sampleCount:count,persistenceMae:count?baselineError/count:null,trendMae:count?linearError/count:null};
  });
  // A stale historical projection remains reproducible, but cannot be reported
  // as a present actionable projection. Dates always remain anchored to the
  // last observation (never silently moved up to the request date).
  return {...base,status:freshness==='STALE'?'STALE_BASELINE' as const:'SIMULATED_BASELINE' as const,
    reason:freshness==='STALE'?'LATEST_OBSERVATION_TOO_OLD_FOR_CURRENT_PROJECTION':null,forecast,
    retrospective:{selected,persistenceMae,trendMae,holdoutCount:holdout,errorByHorizon,
      knowledgeVintage:'CURRENT_VINTAGE_RETROSPECTIVE_NOT_PROSPECTIVE_VALIDATION'}};
}

export function EconomicFieldSimulatorAgent(context: KernelContext): KernelContext {
  const parameters=row(context.metadata.parameters);
  // Runtime supplies the actual start timestamp. A requested historical cutoff
  // can narrow it, but never expand it into the future.
  const started=time(context.metadata.economicKnowledgeCutoff);
  const requested=parameters.knowledgeCutoff===undefined?started:time(parameters.knowledgeCutoff);
  const cutoff=started!==null&&requested!==null?Math.min(started,requested):null;
  const horizon=typeof parameters.horizonPeriods==='number' && Number.isInteger(parameters.horizonPeriods) &&
    parameters.horizonPeriods>=1 && parameters.horizonPeriods<=12 ? parameters.horizonPeriods : null;
  const scope=text(parameters.scope);
  const groups=new Map<string,Observation[]>();
  for(const evidence of context.evidence){
    for(const observation of readObservations(evidence,cutoff)){
      if(scope&&scope!==observation.scope)continue;
      const key=JSON.stringify([observation.seriesId,observation.indicator,observation.scope,observation.unit,observation.frequency]);
      const group=groups.get(key)??[];group.push(observation);groups.set(key,group);
    }
  }
  const series=[...groups.values()].map(group=>inspectSeries(group,horizon,cutoff!));
  const projectionProduced=series.some(item=>item.status==='SIMULATED_BASELINE');
  const result={
    model:MODEL, epistemicClass:'SIMULATED', status:projectionProduced?'SIMULATED_BASELINE':'ABSTAIN',
    projectionProduced, scope, knowledgeCutoff:cutoff===null?null:new Date(cutoff).toISOString(), horizonPeriods:horizon,
    series, evidenceRefs:context.evidence.map(e=>e.id),
    reason:projectionProduced?null:!series.length?'NO_ADMISSIBLE_NUMERIC_SERIES':'INSUFFICIENT_SERIES_OR_HORIZON',
    unobservedContext:{status:'UNKNOWN',explanation:'Unmeasured variables, delayed effects, structural changes and cross-system causal relations are not identified by these marginal series.'},
    claimBoundary:'No keyword-derived economic index. Independent baseline projections preserve scope and units. No causal effects, hiring advice, optimal intervention, calibrated probability or empirical RETURN is inferred.',
  };
  const simulation:KernelSimulation={simulator:'EconomicFieldSimulatorAgent',output:result};
  context.simulations.push(simulation);
  context.metadata={...context.metadata,economicFieldSimulation:{...result,series:undefined,executed:true}};
  return context;
}
