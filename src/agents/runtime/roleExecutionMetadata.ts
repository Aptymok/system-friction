import 'server-only';
import type {createServiceSupabaseClient} from '@/integrations/supabase/server';
import {parseExplicitUtcInstant} from '@/core/cycle/universalReturnContrastIdempotency';

export const ROLE_EXECUTION_METADATA_SELECT='event_id,event_name,epistemic_class,confidence,occurred_at,created_at,source';
type Row=Record<string,unknown>;
export type RoleExecutionMetadata={status:'OBSERVED'|'NO_RECEIPT_AT_CUTOFF'|'UNVERIFIED'|'READ_UNAVAILABLE';receipt:Row|null};

export function projectLatestRoleExecutionMetadata(role:string,cutoff:string,value:unknown,error=false):RoleExecutionMetadata{
 if(error)return {status:'READ_UNAVAILABLE',receipt:null};
 const limit=parseExplicitUtcInstant(cutoff);
 if(!limit)return {status:'UNVERIFIED',receipt:null};
 if(value===null)return {status:'NO_RECEIPT_AT_CUTOFF',receipt:null};
 const v=value&&typeof value==='object'&&!Array.isArray(value)?value as Row:{};
 const s=v.source&&typeof v.source==='object'&&!Array.isArray(v.source)?v.source as Row:{};
 const at=parseExplicitUtcInstant(v.occurred_at),created=parseExplicitUtcInstant(v.created_at);
 if(v.event_name!=='SFI_AGENT_EXECUTED'||s.sourceId!==role||typeof v.event_id!=='string'||!v.event_id||!at||!created||at.microseconds>created.microseconds||created.microseconds>limit.microseconds)return {status:'UNVERIFIED',receipt:null};
 return {status:'OBSERVED',receipt:v};
}

/** Metadata-only direct primary latest read (one bounded row per requested
 * canonical role), not a hash verification, assignment or access grant. A
 * failure on one role stays local. Never falls back to the global event slice. */
export async function readLatestRoleExecutionMetadata(db:ReturnType<typeof createServiceSupabaseClient>,roleIds:readonly string[],cutoff:string):Promise<Record<string,RoleExecutionMetadata>>{
 const entries:Array<[string,RoleExecutionMetadata]>=[];
 // Bound concurrency without querying whole receipt payloads or invoking models.
 for(let i=0;i<roleIds.length;i+=6){
  const batch=await Promise.all(roleIds.slice(i,i+6).map(async role=>{
   try{
    const r=await db.from('epistemic_events').select(ROLE_EXECUTION_METADATA_SELECT).eq('source->>sourceId',role).eq('event_name','SFI_AGENT_EXECUTED').lte('occurred_at',cutoff).lte('created_at',cutoff).order('occurred_at',{ascending:false}).order('created_at',{ascending:false}).order('event_id',{ascending:true}).limit(1).maybeSingle();
    return [role,projectLatestRoleExecutionMetadata(role,cutoff,r.data,Boolean(r.error))] as [string,RoleExecutionMetadata];
   }catch{return [role,{status:'READ_UNAVAILABLE',receipt:null}] as [string,RoleExecutionMetadata];}
  }));
  entries.push(...batch);
 }
 return Object.fromEntries(entries);
}
