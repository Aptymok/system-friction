import 'server-only';

import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import type { KernelEvidence } from '@/agents/runtime/kernelContext';

type Row = Record<string, unknown>;
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.filter((x):x is Row=>Boolean(x)&&typeof x==='object'&&!Array.isArray(x)):[];
const text=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():null;
const number01=(v:unknown)=>{if(v===null||v===undefined||(typeof v==='string'&&!v.trim()))throw new Error('METHOD_LAB_EVIDENCE_CONFIDENCE_UNASSESSED');const n=typeof v==='number'?v:typeof v==='string'?Number(v):Number.NaN;if(!Number.isFinite(n))throw new Error('METHOD_LAB_EVIDENCE_CONFIDENCE_INVALID');return Math.max(0,Math.min(1,n));};

const PUBLIC_WORLD_FIELDS='id,source_id,publisher,observation_kind,source_url,observed_at,released_at,fetched_at,confidence,payload,raw_hash,availability';
function projectPublicWorldObservation(item:Row):KernelEvidence|null{
  const measured=item.observation_kind==='measurement'||(item.publisher==='INEGI'&&['inegi-indicators','inegi-enoe-public'].includes(String(item.source_id))&&item.observation_kind==='statistical_series_point');
  const fetched=text(item.fetched_at), released=text(item.released_at);
  if(item.availability!=='available'||!measured||!text(item.id)||!fetched||!Number.isFinite(Date.parse(fetched))||!text(item.raw_hash))return null;
  if(released&&!Number.isFinite(Date.parse(released)))return null;
  const availableAt=released&&Date.parse(released)>Date.parse(fetched)?released:fetched;
  return {id:String(item.id),source:`world_source_observations:${text(item.source_id)??'measurement'}`,
    confidence:number01(item.confidence),payload:{
      persistenceSource:'world_source_observations',publisher:text(item.publisher),observationKind:item.observation_kind,
      sourceUrl:text(item.source_url),observedAt:text(item.observed_at),releasedAt:released,availableAt,fetchedAt:fetched,
      epistemicClass:'IMPORTED',rawHash:text(item.raw_hash),payload:item.payload
    }};
}

export async function resolvePublicEnoeEvidence(scope:string, cutoff:string):Promise<KernelEvidence[]>{
  const match=/^MX-INEGI:(0[0-9]|[12][0-9]|3[0-2])$/.exec(scope);
  const cutoffTime=Date.parse(cutoff);
  if(!match||!Number.isFinite(cutoffTime))throw new Error('METHOD_LAB_PUBLIC_ENOE_SCOPE_OR_CUTOFF_INVALID');
  const db=createServiceSupabaseClient();
  const result=await db.from('world_source_observations').select(PUBLIC_WORLD_FIELDS)
    .eq('source_id','inegi-enoe-public').eq('publisher','INEGI').eq('availability','available')
    .eq('observation_kind','statistical_series_point').eq('payload->>geography',match[1])
    .lte('fetched_at',cutoff).lte('released_at',cutoff).lte('observed_at',cutoff)
    .order('observed_at',{ascending:false}).order('fetched_at',{ascending:false}).order('id',{ascending:true}).limit(96);
  if(result.error)throw new Error(`METHOD_LAB_PUBLIC_ENOE_EVIDENCE_READ_FAILED:${result.error.message}`);
  const allowed=new Map([['ENOE:participation_rate','percent_of_population_age_15_plus'],['ENOE:unemployment_rate','percent_of_labor_force'],['ENOE:underemployment_rate','percent_of_employed_population'],['ENOE:labor_informality_rate','percent_of_employed_population']]);
  const periodSets=new Map<string,Set<number>>();
  const evidence:KernelEvidence[]=[];
  for(const item of rows(result.data)){
    const p=typeof item.payload==='object'&&item.payload!==null?item.payload as Row:{};
    const period=/^(\d{4})-Q([1-4])$/.exec(String(p.referencePeriod));
    const observed=Date.parse(String(item.observed_at)),released=Date.parse(String(item.released_at)),fetched=Date.parse(String(item.fetched_at));
    if(item.source_id!=='inegi-enoe-public'||item.publisher!=='INEGI'||p.geography!==match[1]||allowed.get(String(p.indicatorId))!==p.unit||!allowed.has(String(p.indicatorId))||!period||p.frequency!=='QUARTERLY'||typeof p.value!=='number'||!Number.isFinite(p.value)||p.value<0||p.value>100||
      ![observed,released,fetched].every(t=>Number.isFinite(t)&&t<=cutoffTime)||observed>=released||observed!==Date.UTC(+period[1],+period[2]*3,1)-1)continue;
    const projected=projectPublicWorldObservation(item);
    if(!projected)continue;
    const ordinal=+period[1]*4+ +period[2]-1;
    const set=periodSets.get(String(p.indicatorId))??new Set<number>();set.add(ordinal);periodSets.set(String(p.indicatorId),set);
    evidence.push(projected);
  }
  const asOf=new Date(cutoffTime),lastComplete=asOf.getUTCFullYear()*4+Math.floor(asOf.getUTCMonth()/3)-1;
  // This automatic operation requires coverage of ALL four declared rates.
  // A partial collection is not silently represented as a complete field.
  const complete=[...allowed.keys()].every(key=>{
    const periods=[...(periodSets.get(key)??[])].sort((a,b)=>a-b);
    return periods.length>=6&&periods.every((p,i)=>i===0||p===periods[i-1]+1)&&lastComplete-periods[periods.length-1]<=1;
  });
  if(!complete)throw new Error('METHOD_LAB_PUBLIC_ENOE_EVIDENCE_INSUFFICIENT');
  return evidence;
}

export async function resolvePublicWorldBankEvidence(scope:string,cutoff:string):Promise<KernelEvidence[]>{
  const cutoffTime=Date.parse(cutoff);
  if(!/^[A-Z]{3}$/.test(scope)||!Number.isFinite(cutoffTime))throw new Error('METHOD_LAB_PUBLIC_WORLD_SCOPE_OR_CUTOFF_INVALID');
  const db=createServiceSupabaseClient();
  const result=await db.from('world_source_observations').select(PUBLIC_WORLD_FIELDS)
    .eq('publisher','World Bank').eq('availability','available').eq('observation_kind','measurement')
    .eq('payload->>countryCode',scope).lte('fetched_at',cutoff).lte('observed_at',cutoff)
    .order('observed_at',{ascending:false}).order('fetched_at',{ascending:false}).order('id',{ascending:true}).limit(96);
  if(result.error)throw new Error(`METHOD_LAB_PUBLIC_WORLD_EVIDENCE_READ_FAILED:${result.error.message}`);
  const allowed=new Set(['NY.GDP.MKTP.KD.ZG','FP.CPI.TOTL.ZG','SL.UEM.TOTL.ZS']);
  const periods=new Map<string,Set<number>>(), evidence:KernelEvidence[]=[];
  for(const item of rows(result.data)){
    const p=typeof item.payload==='object'&&item.payload!==null?item.payload as Row:{};
    const indicator=String(p.indicator),date=String(p.date), observed=Date.parse(String(item.observed_at)),fetched=Date.parse(String(item.fetched_at));
    if(!allowed.has(indicator)||!/^\d{4}$/.test(date)||p.countryCode!==scope||item.publisher!=='World Bank'||item.observation_kind!=='measurement'||
       item.source_url!==`https://api.worldbank.org/v2/country/${scope}/indicator/${indicator}`||typeof p.value!=='number'||!Number.isFinite(p.value)||
       observed!==Date.UTC(+date+1,0,1)-1||![observed,fetched].every(t=>Number.isFinite(t)&&t<=cutoffTime)||(item.released_at&&!(Date.parse(String(item.released_at))<=cutoffTime)))continue;
    const projected=projectPublicWorldObservation(item);if(!projected)continue;
    const set=periods.get(indicator)??new Set<number>();set.add(+date);periods.set(indicator,set);evidence.push(projected);
  }
  const lastComplete=new Date(cutoffTime).getUTCFullYear()-1;
  // Comparable annual indicators only; no promise of subannual coverage or
  // knowledge of original release dates for the provider's current vintage.
  const ready=[...allowed].every(key=>{
    const dates=[...(periods.get(key)??[])].sort((a,b)=>a-b);
    return dates.length>=6&&dates.every((year,i)=>i===0||year===dates[i-1]+1)&&lastComplete-dates[dates.length-1]<=1;
  });
  if(!ready)throw new Error('METHOD_LAB_PUBLIC_WORLD_EVIDENCE_INSUFFICIENT');
  return evidence;
}

export async function resolveMethodLabEvidence(evidenceIds:string[], options: { allowPublicWorldObservations?: boolean } = {}):Promise<KernelEvidence[]>{
  const requested=[...new Set(evidenceIds.filter(Boolean))];
  if(!requested.length)throw new Error('METHOD_LAB_EVIDENCE_IDS_REQUIRED');
  const db=createServiceSupabaseClient();

  const [rootResult,ledgerResult]=await Promise.all([
    db.from('root_evidence_entries')
      .select('id,title,content,evidence_type,payload,epistemic_event_id,created_at')
      .in('id',requested),
    db.from('sfi_evidence_ledger')
      .select('id,case_id,module,evidence_kind,source_name,source_url,public_summary,evidence_hash,trust_level,trust_score,observed_at,created_at')
      .in('id',requested),
  ]);
  if(rootResult.error)throw new Error(`METHOD_LAB_ROOT_EVIDENCE_READ_FAILED:${rootResult.error.message}`);
  if(ledgerResult.error)throw new Error(`METHOD_LAB_LEDGER_EVIDENCE_READ_FAILED:${ledgerResult.error.message}`);

  const rootRows=rows(rootResult.data);
  const ledgerRows=rows(ledgerResult.data);
  const eventIds=rootRows.map(r=>text(r.epistemic_event_id)).filter((v):v is string=>Boolean(v));
  const eventResult=eventIds.length
    ? await db.from('epistemic_events').select('event_id,epistemic_class,confidence,occurred_at,hash_self').in('event_id',eventIds)
    : {data:[],error:null};
  if(eventResult.error)throw new Error(`METHOD_LAB_EPISTEMIC_EVENT_READ_FAILED:${eventResult.error.message}`);
  const eventMap=new Map(rows(eventResult.data).map(r=>[String(r.event_id),r]));

  const resolved=new Map<string,KernelEvidence>();
  for(const item of rootRows){
    const id=String(item.id);
    const event=eventMap.get(String(item.epistemic_event_id??''));
    resolved.set(id,{
      id,
      source:`root_evidence_entries:${text(item.evidence_type)??'evidence'}`,
      confidence:number01(event?.confidence),
      payload:{
        title:text(item.title),
        content:text(item.content),
        payload:item.payload,
        epistemicClass:text(event?.epistemic_class)?.toUpperCase()??'MISSING',
        observedAt:text(event?.occurred_at)??text(item.created_at),
        availableAt:text(item.created_at),
        epistemicEventId:text(item.epistemic_event_id),
        eventHash:text(event?.hash_self),
        persistenceSource:'root_evidence_entries',
      },
    });
  }

  for(const item of ledgerRows){
    const id=String(item.id);
    if(resolved.has(id))continue;
    resolved.set(id,{
      id,
      source:`sfi_evidence_ledger:${text(item.evidence_kind)??'evidence'}`,
      confidence:number01(item.trust_score),
      payload:{
        title:text(item.source_name)??text(item.case_id)??id,
        content:item.public_summary??null,
        caseId:text(item.case_id),
        module:text(item.module),
        sourceUrl:text(item.source_url),
        evidenceHash:text(item.evidence_hash),
        trustLevel:text(item.trust_level),
        epistemicClass:text(item.observed_at)?'OBSERVED':'DECLARED',
        observedAt:text(item.observed_at)??text(item.created_at),
        availableAt:text(item.created_at),
        persistenceSource:'sfi_evidence_ledger',
      },
    });
  }

  const unresolved=requested.filter(id=>!resolved.has(id));
  // Existing protocol declares the public world observation ledger as an input.
  // Only the economic runner opts into this read; no new writer or private-plane access.
  if(options.allowPublicWorldObservations && unresolved.length){
    const world=await db.from('world_source_observations')
      .select(PUBLIC_WORLD_FIELDS)
      .in('id',unresolved);
    if(world.error)throw new Error(`METHOD_LAB_WORLD_EVIDENCE_READ_FAILED:${world.error.message}`);
    for(const item of rows(world.data)){
      const evidence=projectPublicWorldObservation(item);
      if(evidence)resolved.set(evidence.id,evidence);
    }
  }
  const missing=requested.filter(id=>!resolved.has(id));
  if(missing.length)throw new Error(`METHOD_LAB_PERSISTED_EVIDENCE_NOT_FOUND:${missing.join(',')}`);
  return requested.map(id=>resolved.get(id) as KernelEvidence);
}
