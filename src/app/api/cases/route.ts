import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuthenticatedUser } from '@/root/system/access/server';
import { createOperationalCase, listOperationalCases, listOperationalTenants } from '@/core/case-platform/repository';
import { sfiCaseApiFailure } from '@/core/case-platform/http';
import { projectDeclaredScopeContexts, projectRecordedCaseFieldRelations } from '@/core/case-platform/caseProjectAssignment';
import { WORLDSPECT_DOMAINS } from '@/world/spect/vector-contract';
import { WORLDSPECT_SOURCE_REGISTRY } from '@/world/spect/source-registry';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import type { SfiServiceProfileId, SfiTemporalWindowV1 } from '@/core/contracts/sfi';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const refSchema = z.object({ id:z.string().trim().min(1).max(500), version:z.string().trim().max(120).nullable().optional(), hash:z.string().trim().max(256).nullable().optional() }).strict();
const temporalSchema = z.object({
  mode:z.enum(['CROSS_SECTIONAL','LONGITUDINAL','RETROLONGITUDINAL','COUNTERFACTUAL','PROJECTIVE']),
  basis:z.enum(['OBSERVED_TIME','RECONSTRUCTED_TIME','SIMULATED_TIME','PROJECTED_TIME']),
  start:z.string().trim().nullable(), end:z.string().trim().nullable(), cutoff:z.string().trim().min(1).max(80), timezone:z.string().trim().min(1).max(120),
  reconstructionAsOf:z.string().trim().nullable().optional(), horizon:z.string().trim().nullable().optional(),
}).strict();
const createCaseSchema = z.object({
  resource:z.literal('CASE').optional(), tenantId:z.string().uuid().nullable().optional(), projectId:z.string().uuid().nullable().optional(), clientId:z.string().trim().max(240).nullable().optional(),
  serviceProfileId:z.string().trim().min(1).max(120), subject:z.string().trim().min(1).max(160), scope:z.string().trim().min(1).max(2000), systemBoundaryRef:refSchema, temporalWindow:temporalSchema,
}).strict();
const createProjectSchema = z.object({
  resource:z.literal('PROJECT'), tenantId:z.string().uuid(), projectKey:z.string().trim().min(3).max(100), name:z.string().trim().min(1).max(240), description:z.string().trim().max(4000).optional().default(''), attractorRef:refSchema, trajectoryRef:refSchema.nullable().optional(),
}).strict();

function normalizedProjectKey(value:string){return value.trim().toLowerCase().replace(/[^a-z0-9:_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,100)}
function transientPoolPressure(error:unknown){const message=error instanceof Error?error.message:String(error??'');return ['Timed out acquiring connection from connection pool','statement timeout','request_timeout','context deadline exceeded','PGRST003','Connection terminated due to connection timeout'].some(marker=>message.includes(marker))}

async function writableTenant(userId:string,tenantId:string){
  const db=createServiceSupabaseClient();
  const membership=await db.from('sfi_tenant_members').select('role,status').eq('tenant_id',tenantId).eq('user_id',userId).maybeSingle();
  if(membership.error)throw new Error(`SFI_PROJECT_TENANT_READ_FAILED:${membership.error.message}`);
  if(!membership.data||membership.data.status!=='ACTIVE'||!['OWNER','ADMIN','OPERATOR'].includes(String(membership.data.role)))throw new Error('SFI_TENANT_WRITE_FORBIDDEN');
}

export async function GET(request:Request){
  try{
    const {user}=await requireAuthenticatedUser();
    // Deliberately serial: this endpoint is navigation metadata, not a latency benchmark.
    // Under pool pressure, retries/concurrent reads create a thundering herd and starve auth/OAuth.
    const cases=await listOperationalCases(user.id);
    const tenants=await listOperationalTenants(user.id);
    const db=createServiceSupabaseClient();
    const tenantIds=tenants.map(tenant=>tenant.id);
    const projectRows=tenantIds.length
      ? await db.from('sfi_projects').select('id,tenant_id,project_key,name,description,attractor_ref,trajectory_ref,status,created_at,updated_at').in('tenant_id',tenantIds).order('updated_at',{ascending:false})
      : {data:[],error:null};
    if(projectRows.error)throw new Error(`SFI_PROJECT_LIST_FAILED:${projectRows.error.message}`);
    const projects=(projectRows.data??[]).map(row=>({
      id:String(row.id),tenantId:String(row.tenant_id),key:String(row.project_key),name:String(row.name),description:String(row.description??''),attractorRef:row.attractor_ref??null,trajectoryRef:row.trajectory_ref??null,status:String(row.status),createdAt:String(row.created_at),updatedAt:String(row.updated_at),caseCount:cases.filter(item=>item.projectId===String(row.id)).length,
    }));
    if(new URL(request.url).searchParams.get('view')==='field'){
      const personal=await db.from('sfi_user_attractors').select('id,case_id,label,objective,status').eq('owner_id',user.id).order('updated_at',{ascending:false}).limit(100);
      const ids=cases.map(item=>item.id);
      const objects=ids.length?await db.from('sfi_case_objects').select('case_id,canonical_ref,object_kind,evidence_refs,payload').in('case_id',ids).eq('object_kind','EVIDENCE').order('created_at',{ascending:false}).limit(200):{data:[],error:null};
      const refs=[...new Set(projects.map(p=>p.attractorRef?.id).filter((id):id is string=>typeof id==='string'&&id.startsWith('SFI-')))];
      const institutional=refs.length?await db.from('sfi_attractors').select('id,attractor_key,label,status,owner_node_key').in('attractor_key',refs):{data:[],error:null};
      const directAttractors=ids.length?await db.from('sfi_case_objects').select('case_id,canonical_ref,payload').in('case_id',ids).eq('object_kind','ATTRACTOR').limit(200):{data:[],error:null};
      // Only narrow, typed references from already-authorized case rows. Never expose raw case payload or infer domains from title keywords.
      const relationRows=ids.length?await db.from('sfi_case_objects')
        .select('case_id,object_kind,canonical_ref,source_refs,contract:payload->>contract,referencedCaseId:payload->>referencedCaseId,worldDomain:payload->>worldDomain,worldDomains:payload->worldDomains,worldSourceId:payload->>worldSourceId,sourceId:payload->>sourceId')
        .in('case_id',ids).in('object_kind',['SOURCE','OBSERVATION','EVIDENCE','RECORD']).order('created_at',{ascending:false}).limit(500):{data:[],error:null};
      const fieldRelations=projectRecordedCaseFieldRelations(relationRows.data??[],ids,WORLDSPECT_DOMAINS,WORLDSPECT_SOURCE_REGISTRY);
      const contextRows=ids.length?await db.from('sfi_case_audit_events').select('id,case_id,actor_id,action,after_state,context')
        .in('case_id',ids).eq('action','CASE_WORLD_CONTEXT_DECLARED').order('created_at',{ascending:false}).limit(500):{data:[],error:null};
      const caseBoundaries=new Map(cases.map(c=>[c.id,c.systemBoundaryRef.id]));
      const scopeContexts=projectDeclaredScopeContexts(contextRows.data??[],caseBoundaries,WORLDSPECT_DOMAINS);
      const hypothesisRows=ids.length?await db.from('sfi_case_objects').select('case_id,canonical_ref,title:payload->>title,label:payload->>label,statement:payload->>statement,hypothesis:payload->>hypothesis')
        .in('case_id',ids).eq('object_kind','HYPOTHESIS').order('created_at',{ascending:false}).limit(200):{data:[],error:null};
      const caseHypotheses=(hypothesisRows.data??[]).flatMap(r=>{
        const ref=r.canonical_ref?.id;
        if(typeof ref!=='string'||!ids.includes(r.case_id))return [];
        const label=[r.title,r.label,r.statement,r.hypothesis].find(v=>typeof v==='string'&&v.trim());
        return [{caseId:r.case_id,recordRef:ref,label:typeof label==='string'?label.slice(0,160):'Recorded hypothesis'}];
      });
      const links=(objects.data??[]).flatMap(row=>{
        const refs=[row.canonical_ref];
        return refs.filter(ref=>ref&&typeof ref.id==='string').map(ref=>({case_id:row.case_id,evidence_id:[ref.id,ref.version??'',ref.hash??''].join('|'),evidence_source:'canonical',relation_type:'references evidence',label:row.object_kind==='EVIDENCE'&&typeof row.payload?.title==='string'?row.payload.title:undefined}));
      });
      const uniqueLinks=[...new Map(links.map(link=>[link.case_id+'|'+link.evidence_id,link])).values()].slice(0,200);
      return NextResponse.json({ok:true,contract:'SFI-CASE-1.0',projects,cases,personalAttractors:personal.data??[],institutionalAttractors:institutional.data??[],caseAttractorRefs:directAttractors.data??[],evidenceLinks:uniqueLinks,caseConnections:fieldRelations.caseConnections,caseWorldContexts:[...fieldRelations.caseWorldContexts,...scopeContexts],caseHypotheses,fieldWarnings:[contextRows.error?'Declared scope contexts unavailable':null,hypothesisRows.error?'Recorded hypotheses unavailable':null,(hypothesisRows.data?.length??0)===200?'Hypothesis view is bounded to 200 records':null,(contextRows.data?.length??0)===500?'Scope context view bounded to 500 records':null,relationRows.error?'Recorded case/domain relations unavailable':null,(relationRows.data?.length??0)===500?'Case relations bounded to 500 recent records; empty is not proof of absence':null,institutional.error?'Institutional attractors unavailable':null,directAttractors.error?'Direct case attractors unavailable':null,personal.error?'Personal attractors unavailable':null,objects.error?'Evidence relations unavailable':null,((objects.data?.length??0)===200||links.length>200)?'Evidence view is bounded to 200 admitted case objects and links':null].filter(Boolean)},{headers:{'Cache-Control':'private, no-store'}});
    }
    return NextResponse.json({ok:true,contract:'SFI-CASE-1.0',projects,cases:cases});
  }catch(error){
    if(transientPoolPressure(error))return NextResponse.json({ok:false,error:'SFI_DATA_PLANE_TEMPORARILY_UNAVAILABLE',details:'Database pool pressure; request was not retried to avoid amplifying the incident.'},{status:503,headers:{'Retry-After':'3','Cache-Control':'no-store'}});
    return sfiCaseApiFailure(error);
  }
}

export async function POST(request:Request){
  try{
    const {user}=await requireAuthenticatedUser(); const raw=await request.json();
    if(raw&&typeof raw==='object'&&raw.resource==='PROJECT'){
      const body=createProjectSchema.parse(raw); await writableTenant(user.id,body.tenantId); const projectKey=normalizedProjectKey(body.projectKey); if(!projectKey)throw new Error('SFI_PROJECT_KEY_INVALID');
      if(body.attractorRef.id!==('ATTRACTOR:'+projectKey))throw new Error('SFI_PROJECT_ATTRACTOR_DECLARATION_REQUIRED');
      const db=createServiceSupabaseClient();
      const inserted=await db.from('sfi_projects').insert({tenant_id:body.tenantId,owner_id:user.id,project_key:projectKey,name:body.name,description:body.description,attractor_ref:body.attractorRef??null,trajectory_ref:body.trajectoryRef??null}).select('id,tenant_id,project_key,name,description,attractor_ref,trajectory_ref,status,created_at,updated_at').single();
      if(inserted.error||!inserted.data)throw new Error(`SFI_PROJECT_CREATE_FAILED:${inserted.error?.message??'unknown'}`);
      return NextResponse.json({ok:true,project:inserted.data},{status:201});
    }
    const body=createCaseSchema.parse(raw);
    const caseRecord=await createOperationalCase({userId:user.id,userEmail:user.email,tenantId:body.tenantId,projectId:body.projectId,clientId:body.clientId,serviceProfileId:body.serviceProfileId as SfiServiceProfileId,subject:body.subject,scope:body.scope,systemBoundaryRef:body.systemBoundaryRef,temporalWindow:body.temporalWindow as SfiTemporalWindowV1});
    return NextResponse.json({ok:true,case:caseRecord},{status:201});
  }catch(error){return sfiCaseApiFailure(error)}
}
