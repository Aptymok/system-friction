import 'server-only';
import {projectCanonicalCognitiveTwinMemoryRow,type CanonicalCognitiveTwinMemory} from '@/core/cognitive-twin/canonicalMemoryView';
import {parseExplicitUtcInstant} from '@/core/validation/explicitUtcInstant';
import {createServiceSupabaseClient} from '@/integrations/supabase/server';
import {executeAbortableQuery} from '@/integrations/supabase/abortableQuery';

const CONTRACT='SFI-INSTITUTIONAL-MEMORY-LATEST-1.0' as const;
const RPC='sfi_read_institutional_memory_latest_v1' as const;
const POLICY='CANDIDATE_VERIFIED_OR_CANONICAL' as const;
type Args={p_cutoff:string;p_limit:number;p_include_candidates:true};
type RpcRead=(name:typeof RPC,args:Args)=>Promise<{data:unknown;error:unknown}>;
type Selection={status:'COMPLETE'|'UNAVAILABLE';latestKeyCount:number|null;excludedKeyCount:number|null;eligibleKeyCount:number|null;selectionShortfall:number|null;moreEligible:boolean|null;policy:typeof POLICY};
type Result={rows:CanonicalCognitiveTwinMemory[];error:string|null;selection:Selection};
export type InstitutionalMemorySelection=Selection;
const asRow=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const unavailable=(error:string):Result=>({rows:[],error,selection:{status:'UNAVAILABLE',latestKeyCount:null,excludedKeyCount:null,eligibleKeyCount:null,selectionShortfall:null,moreEligible:null,policy:POLICY}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Institutional cutoff only. No generic/dynamic-callback or continuity fallback.
 * Latest-per-key ordering and admission are resolved in one primary SQL snapshot;
 * the TS projector independently rejects any returned row that violates its policy.
 * This RPC is a release dependency, not an optional optimistic fallback.
 */
export async function readExactInstitutionalLatestMemoryAtCutoff(cutoff:string,limit:number,invoke:RpcRead=async(name,args)=>executeAbortableQuery(createServiceSupabaseClient().rpc(name,args))):Promise<Result>{
 const bound=parseExplicitUtcInstant(cutoff);
 if(!bound)return unavailable('INSTITUTIONAL_MEMORY_CUTOFF_INVALID');
 if(!Number.isSafeInteger(limit)||limit<1||limit>256)return unavailable('INSTITUTIONAL_MEMORY_LIMIT_INVALID');
 let data:unknown;
 try{
  const response=await invoke(RPC,{p_cutoff:bound.canonical,p_limit:limit,p_include_candidates:true});
  if(response.error)return unavailable('INSTITUTIONAL_MEMORY_RPC_UNAVAILABLE');
  data=response.data;
 }catch{return unavailable('INSTITUTIONAL_MEMORY_RPC_UNAVAILABLE');}
 const p=asRow(data);
 const latest=p.latestKeyCount,excluded=p.excludedKeyCount,eligible=p.eligibleKeyCount,shortfall=p.selectionShortfall;
 const invalid=()=>unavailable('INSTITUTIONAL_MEMORY_RPC_RESPONSE_INVALID');
 if(p.contract!==CONTRACT||p.complete!==true||p.policy!==POLICY||
  !count(latest)||!count(excluded)||!count(eligible)||!count(shortfall)||eligible+excluded>latest||
  shortfall!==Math.max(0,limit-eligible)||p.moreEligible!==(eligible>limit)||
  !Array.isArray(p.rows)||p.rows.length!==Math.min(limit,eligible))return invalid();
 const rows:CanonicalCognitiveTwinMemory[]=[],seenKeys=new Set<string>(),seenIds=new Set<string>();
 let priorClock:bigint|null=null,priorId:string|null=null;
 for(const item of p.rows){
  const raw=asRow(item);
  if(raw.module!=='institutionalEventPipeline'||typeof raw.id!=='string'||!uuid.test(raw.id)||seenIds.has(raw.id))return invalid();
  const at=parseExplicitUtcInstant(raw.created_at);
  if(!at||at.microseconds>bound.microseconds||priorClock!==null&&(at.microseconds>priorClock||(at.microseconds===priorClock&&priorId!==null&&raw.id>=priorId)))return invalid();
  const admission=projectCanonicalCognitiveTwinMemoryRow(raw,{cutoff:bound.canonical,includeCandidates:true});
  if(admission.excluded||!admission.memory||seenKeys.has(admission.memory.memory_key)||admission.memory.id!==raw.id)return invalid();
  seenIds.add(raw.id);seenKeys.add(admission.memory.memory_key);rows.push(admission.memory);
  priorClock=at.microseconds;priorId=raw.id;
 }
 return {rows,error:null,selection:{status:'COMPLETE',latestKeyCount:latest,excludedKeyCount:excluded,eligibleKeyCount:eligible,selectionShortfall:shortfall,moreEligible:eligible>limit,policy:POLICY}};
}
