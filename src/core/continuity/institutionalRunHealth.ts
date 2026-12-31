import { parseExplicitUtcInstant } from '@/core/validation/explicitUtcInstant';
import { executeAbortableQuery } from '@/integrations/supabase/abortableQuery';
import type { CapabilityHealth } from './contracts';
import type { createServiceSupabaseClient } from '@/integrations/supabase/server';

const DAY=86400000;
const SLOT_MINUTE=7*60+35; // vercel.json institutional cycle schedule, UTC.
const GRACE_MINUTES=10; // five-minute route duration plus five-minute scheduling allowance.
const BASELINE_LIMITATIONS=7; // institutionalCycle.ts includes seven fixed limitation statements.
type Row=Record<string,unknown>;
type Condition='CLOSED'|'EVIDENCE_PENDING'|'PERSISTENT_EVIDENCE_PENDING'|'ESCALATED'|'NOT_OBSERVED'|'READ_UNAVAILABLE'|'AMBIGUOUS_RECEIPTS'|'NOT_CHECKED';
type Receipt={receiptId:string;status:'CLOSED'|'EVIDENCE_PENDING'|'ESCALATED';startedAt:string;finishedAt:string;createdAt:string;additionalLimitationCount:number|null;warningCodes:string[]};
export type InstitutionalRunHealth={checkedAt:string;expectedSlot:string|null;condition:Condition;latest:Receipt|null;previous:Receipt|null;previousObservation:'OBSERVED'|'NOT_OBSERVED'|'READ_UNAVAILABLE'|'AMBIGUOUS_RECEIPTS'|'NOT_CHECKED';nextAction:string};
export function scheduledInstitutionalSlots(cutoff:string):string[]{
 if(!parseExplicitUtcInstant(cutoff))return [];
 const now=Date.parse(cutoff); const date=new Date(now);date.setUTCHours(0,0,0,0);
 let start=date.getTime()+SLOT_MINUTE*60000;
 if(now<start+GRACE_MINUTES*60000)start-=DAY;
 return [start,start-DAY].map(n=>new Date(n).toISOString());
}
const nextSlot=(slot:string)=>new Date(Date.parse(slot)+DAY).toISOString();
function receipt(row:Row,slot:string,cutoff:string):Receipt|null{
 const began=parseExplicitUtcInstant(row.started_at),ended=parseExplicitUtcInstant(row.finished_at),created=parseExplicitUtcInstant(row.created_at);
 const lower=parseExplicitUtcInstant(slot)!,upper=parseExplicitUtcInstant(nextSlot(slot))!,limit=parseExplicitUtcInstant(cutoff)!;
 if(row.role!=='institutional_cycle'||row.trigger!=='scheduled'||typeof row.id!=='string'||!row.id||!began||!ended||!created||
    began.microseconds<lower.microseconds||began.microseconds>=upper.microseconds||
    began.microseconds>ended.microseconds||ended.microseconds>created.microseconds||created.microseconds>limit.microseconds||
    !['CLOSED','EVIDENCE_PENDING','ESCALATED'].includes(String(row.status)))return null;
 const limitations=Array.isArray(row.limitations)?row.limitations:null;
 // Expose categories only: raw warnings can carry internal data. No arbitrary text.
 const codes=new Set<string>();
 for(const item of limitations??[]){
   if(typeof item!=='string')continue;
   if(item.startsWith('cprt_b_gap:'))codes.add('CPRT_B_PROVENANCE_GAP');
   else if(/memory.*truncat/i.test(item))codes.add('MEMORY_TRUNCATION_REPORTED');
   else if(/adaptive.*scope/i.test(item))codes.add('ADAPTIVE_SCOPE_REPORTED');
 }
 const n=limitations===null?null:Math.max(0,limitations.length-BASELINE_LIMITATIONS);
 if(n!==null&&n>0)codes.add('ADDITIONAL_LIMITATIONS_RECORDED');
 return {receiptId:row.id,status:row.status as Receipt['status'],startedAt:began.canonical,finishedAt:ended.canonical,createdAt:created.canonical,additionalLimitationCount:n,warningCodes:[...codes].sort()};
}
const actions:Record<Condition,string>={
 CLOSED:'Internal closure observed. RETURN acceptance remains separate.',
 EVIDENCE_PENDING:'Review evidence and missing gated substeps before declaring closure.',
 PERSISTENT_EVIDENCE_PENDING:'Review both consecutive scheduled receipts and assign an owner for outstanding evidence; do not auto-close.',
 ESCALATED:'Review escalated institutional evidence and governed next action.',
 NOT_OBSERVED:'No receipt observed for the due slot; verify schedule, eligibility and gate outcome. An intentional IDLE may produce no receipt.',
 READ_UNAVAILABLE:'Restore authorized primary read; do not infer healthy or failed execution.',
 AMBIGUOUS_RECEIPTS:'Resolve receipt identity or clock inconsistencies before selecting a result.',
 NOT_CHECKED:'Outcome was not checked in this authority/data-plane mode.',
};
const health=(checkedAt:string,expectedSlot:string|null,condition:Condition,latest:Receipt|null=null,previous:Receipt|null=null,previousObservation:InstitutionalRunHealth['previousObservation']='NOT_CHECKED'):InstitutionalRunHealth=>({checkedAt,expectedSlot,condition,latest,previous,previousObservation,nextAction:actions[condition]});
export function notCheckedInstitutionalHealth(cutoff:string){return health(cutoff,scheduledInstitutionalSlots(cutoff)[0]??null,'NOT_CHECKED');}
type ReadSlot=(slot:string)=>PromiseLike<{data:Row[]|null;error:unknown}>;
export async function readInstitutionalRunHealth(cutoff:string,readSlot:ReadSlot):Promise<InstitutionalRunHealth>{
 const slots=scheduledInstitutionalSlots(cutoff);
 if(slots.length!==2)return health(cutoff,null,'READ_UNAVAILABLE');
 const rows=await Promise.all(slots.map(async slot=>{
  try {
   const result=await readSlot(slot);
   if(result.error||!Array.isArray(result.data))return {error:true,ambiguous:false,receipt:null};
   if(result.data.length>1)return {error:false,ambiguous:true,receipt:null};
   const r=result.data[0]?receipt(result.data[0],slot,cutoff):null;
   return {error:false,ambiguous:Boolean(result.data.length&&!r),receipt:r};
  }catch{return {error:true,ambiguous:false,receipt:null};}
 }));
 const [current,prior]=rows;
 const previousObservation=prior.error?'READ_UNAVAILABLE':prior.ambiguous?'AMBIGUOUS_RECEIPTS':prior.receipt?'OBSERVED':'NOT_OBSERVED';
 if(current.error)return health(cutoff,slots[0],'READ_UNAVAILABLE',null,prior.receipt,previousObservation);
 if(current.ambiguous)return health(cutoff,slots[0],'AMBIGUOUS_RECEIPTS',null,prior.receipt,previousObservation);
 const latest=current.receipt,previous=prior.receipt;
 if(!latest)return health(cutoff,slots[0],'NOT_OBSERVED',null,previous,previousObservation);
 const condition=latest.status==='EVIDENCE_PENDING'&&previous?.status==='EVIDENCE_PENDING'?'PERSISTENT_EVIDENCE_PENDING':latest.status;
 return health(cutoff,slots[0],condition,latest,previous,previousObservation);
}
export function readScheduledInstitutionalHealth(db:ReturnType<typeof createServiceSupabaseClient>,cutoff:string){
 return readInstitutionalRunHealth(cutoff,slot=>executeAbortableQuery(db.from('sfi_cognitive_twin_runs')
  .select('id,role,status,started_at,finished_at,created_at,limitations,trigger:input_snapshot->>trigger')
  .eq('role','institutional_cycle').eq('input_snapshot->>trigger','scheduled')
  .gte('started_at',slot).lt('started_at',nextSlot(slot))
  .lte('started_at',cutoff).lte('finished_at',cutoff).lte('created_at',cutoff)
  .order('started_at',{ascending:false}).order('created_at',{ascending:false}).order('id',{ascending:true}).limit(2)));
}
export function projectCognitiveHealth(transportStatus:CapabilityHealth,outcome:InstitutionalRunHealth){
 const outcomeEscalation=outcome.condition!=='CLOSED'&&outcome.condition!=='NOT_CHECKED';
 return {transportStatus,status:transportStatus==='OPERATIONAL'&&outcomeEscalation?'DEGRADED' as const:transportStatus,outcomeEscalation};
}
export function institutionalHealthFromChecks(checks:Row[],selectedPlane:string):InstitutionalRunHealth|null{
 if(selectedPlane!=='SUPABASE')return null;
 const latest=checks.find(row=>row.capability_id==='cognitive_runtime');
 const details=latest?.details as Row|undefined;
 if(details?.dataPlane!=='SUPABASE'||!details.institutionalCycleOutcome)return null;
 // Existing records without the new marker remain unknown; never borrow earlier state.
 return details.institutionalCycleOutcome as InstitutionalRunHealth;
}
