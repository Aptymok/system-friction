/** Resolve project ownership before a Case Platform insert, never after. */
export type CaseProjectSelection={id:string;tenantId:string;status:string;attractorRefId?:string|null};
export function resolveCaseProjectAssignment(
 requestedTenantId:string|null|undefined,
 requestedProjectId:string|null|undefined,
 project:CaseProjectSelection|null,
):{tenantId:string|null;projectId:string|null}{
 const tenantId=requestedTenantId?.trim()||null;
 const projectId=requestedProjectId?.trim()||null;
 if(!projectId)return {tenantId,projectId:null};
 if(!project||project.id!==projectId||!project.tenantId.trim())throw new Error('SFI_PROJECT_NOT_FOUND');
 if(!project.attractorRefId?.trim())throw new Error('SFI_PROJECT_ATTRACTOR_REQUIRED');
 if(project.status!=='ACTIVE')throw new Error('SFI_PROJECT_NOT_ACTIVE');
 if(tenantId&&tenantId!==project.tenantId)throw new Error('SFI_PROJECT_TENANT_MISMATCH');
 return {tenantId:project.tenantId,projectId};
}

/** All new cases must belong to a real project declaration in the same tenant.
 * The only automatic choice is that tenant's explicitly recorded SFI umbrella.
 */
export function requireCaseAttractorProject(project:CaseProjectSelection|null,tenantId:string):CaseProjectSelection{
 if(!project||project.tenantId!==tenantId||project.status!=='ACTIVE'||!project.attractorRefId?.trim())throw new Error('SFI_CASE_ATTRACTOR_PROJECT_REQUIRED');
 return project;
}

/** Resolve an explicit project for external institutional material work using
 * the existing project, tenant and membership registry. Never infer a project
 * from a title, scope, token tenant alias or historical receipt. */
type ProjectDb=ReturnType<typeof import('@/integrations/supabase/server').createServiceSupabaseClient>;
export async function resolveExternalWorkProject(db:ProjectDb,credential:{authMethod?:string;subjectId?:string},requested:unknown,access:'read'|'write'='write'){
 const projectId=typeof requested==='string'?requested.trim():'';
 if(!projectId)return {ok:false as const,status:400,error:'SFI_PROJECT_REQUIRED'};
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId))return {ok:false as const,status:400,error:'SFI_PROJECT_ID_INVALID'};
 if(credential.authMethod!=='oauth'||!credential.subjectId)return {ok:false as const,status:403,error:'SFI_PROJECT_USER_BOUND_OAUTH_REQUIRED'};
 return resolveMemberWorkProject(db,credential.subjectId,projectId,access);
}
export async function resolveMemberWorkProject(db:ProjectDb,subjectId:string,projectId:string,access:'read'|'write'='write'){
 if(!subjectId||!projectId)return {ok:false as const,status:400,error:'SFI_PROJECT_REQUIRED'};
 const read=await db.from('sfi_projects').select('id,tenant_id,status,attractor_ref').eq('id',projectId).maybeSingle();
 if(read.error)return {ok:false as const,status:503,error:'SFI_PROJECT_READ_FAILED'};
 const row=read.data;
 if(!row||row.status!=='ACTIVE'||typeof row.tenant_id!=='string'||!row.tenant_id||!row.attractor_ref||typeof row.attractor_ref.id!=='string'||!row.attractor_ref.id.trim())return {ok:false as const,status:403,error:'SFI_PROJECT_NOT_AUTHORIZED_OR_INACTIVE'};
 const [tenant,member]=await Promise.all([
  db.from('sfi_tenants').select('status').eq('id',row.tenant_id).maybeSingle(),
  db.from('sfi_tenant_members').select('role,status').eq('tenant_id',row.tenant_id).eq('user_id',subjectId).maybeSingle(),
 ]);
 if(tenant.error||member.error)return {ok:false as const,status:503,error:'SFI_PROJECT_ACCESS_READ_FAILED'};
 if(tenant.data?.status!=='ACTIVE'||member.data?.status!=='ACTIVE'||!(access==='read'?['OWNER','ADMIN','OPERATOR','VIEWER','AUDITOR']:['OWNER','ADMIN','OPERATOR']).includes(member.data?.role??''))return {ok:false as const,status:403,error:'SFI_PROJECT_NOT_AUTHORIZED_OR_INACTIVE'};
 return {ok:true as const,projectId:row.id as string,projectTenantId:row.tenant_id as string,attractorRefId:row.attractor_ref.id as string};
}
export function boundWorkProjectMatches(openingPayload:unknown,project:{projectId:string;projectTenantId:string}){
 const p=openingPayload&&typeof openingPayload==='object'&&!Array.isArray(openingPayload)?openingPayload as Record<string,unknown>:{};
 return p.projectId===project.projectId&&p.projectTenantId===project.projectTenantId;
}

/**
 * Read-only disclosed field relationships. A relationship is emitted only if
 * the relevant record is authorized in the same read. It is not a measured
 * interaction, causal edge, evidence admission or observer response.
 */
type CaseFieldRow={case_id?:unknown;object_kind?:unknown;canonical_ref?:unknown;source_refs?:unknown;contract?:unknown;referencedCaseId?:unknown;worldDomain?:unknown;worldDomains?:unknown;worldSourceId?:unknown;sourceId?:unknown};
type WorldSourceKey<D extends string>={sourceId:string;domain:D};
export function projectRecordedCaseFieldRelations<D extends string>(
 rows:readonly CaseFieldRow[],authorizedCases:readonly string[],domains:readonly D[],sources:readonly WorldSourceKey<D>[],
){
 const authorized=new Set(authorizedCases),domainSet=new Set<string>(domains),sourceDomains=new Map(sources.map(s=>[s.sourceId,s.domain]));
 const caseConnections=new Map<string,{sourceCaseId:string;targetCaseId:string;label:string;recordRef:string}>();
 const caseWorldContexts=new Map<string,{caseId:string;domain:D;label:string;recordRef:string;sourceId?:string;basis:'RECORDED_WORLD_SOURCE'|'DECLARED_SCOPE'}>();
 const id=(ref:unknown)=>ref&&typeof ref==='object'&&!Array.isArray(ref)&&typeof (ref as {id?:unknown}).id==='string'?(ref as {id:string}).id.trim():'';
 for(const row of rows){
  if(typeof row.case_id!=='string'||!authorized.has(row.case_id))continue;
  const caseId=row.case_id,recordRef=id(row.canonical_ref);if(!recordRef)continue;
  if(row.object_kind==='RECORD'&&row.contract==='SFI-CROSS-CASE-SOURCE-REFERENCE-1.0'){
   const target=row.referencedCaseId;
   if(typeof target==='string'&&target!==caseId&&authorized.has(target)){
    caseConnections.set(caseId+'|'+target+'|'+recordRef,{sourceCaseId:caseId,targetCaseId:target,label:'Recorded cross-case reference · not shared admission',recordRef});
   }
  }
  if(!['SOURCE','OBSERVATION','EVIDENCE'].includes(String(row.object_kind)))continue;
  const explicit=[row.worldDomain,...(Array.isArray(row.worldDomains)?row.worldDomains:[])];
  for(const d of explicit){
   if(typeof d==='string'&&domainSet.has(d)){
    caseWorldContexts.set(caseId+'|'+d+'|'+recordRef,{caseId,domain:d as D,label:'Recorded domain context · not case effect',recordRef,basis:'DECLARED_SCOPE'});
   }
  }
  const sourceIds=[row.worldSourceId,row.sourceId,recordRef,...(Array.isArray(row.source_refs)?row.source_refs.map(id):[])];
  for(const ref of sourceIds){
   if(typeof ref!=='string')continue;
   const d=sourceDomains.get(ref);if(!d)continue;
   caseWorldContexts.set(caseId+'|'+d+'|'+recordRef+'|'+ref,{caseId,domain:d,label:'Recorded World source context · not case effect',recordRef,sourceId:ref,basis:'RECORDED_WORLD_SOURCE'});
  }
 }
 return {caseConnections:[...caseConnections.values()],caseWorldContexts:[...caseWorldContexts.values()]};
}

/** Administrative scope classification is a new declared record, never a
 * modification to the original case or an admission of world influence.
 * Any untrusted or orphan audit row abstains rather than making an edge.
 */
export function projectDeclaredScopeContexts<D extends string>(
 rows:readonly {id?:unknown;case_id?:unknown;actor_id?:unknown;action?:unknown;after_state?:unknown;context?:unknown}[],
 caseBoundaries:ReadonlyMap<string,string>,domains:readonly D[],
){
 const valid=new Set<string>(domains);
 const result=new Map<string,{caseId:string;domain:D;label:string;recordRef:string;basis:'DECLARED_SCOPE'}>();
 const rec=(v:unknown)=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
 for(const row of rows){
  const caseId=row.case_id,recordId=row.id,context=rec(row.context),after=rec(row.after_state);
  if(typeof caseId!=='string'||!caseBoundaries.has(caseId)||typeof recordId!=='string'||!recordId||
    row.actor_id!==null||row.action!=='CASE_WORLD_CONTEXT_DECLARED'||
    context.contract!=='SFI-CASE-WORLD-CONTEXT-DECLARATION-1.0'||context.epistemicClass!=='DECLARED'||
    after.boundaryId!==caseBoundaries.get(caseId)||!Array.isArray(after.worldContexts))continue;
  for(const raw of after.worldContexts){
   const w=rec(raw),domain=w.domain;
   if(typeof domain!=='string'||!valid.has(domain)||w.basis!=='DECLARED_SCOPE'||typeof w.reason!=='string'||!w.reason.trim())continue;
   const key=caseId+'|'+domain;if(result.has(key))continue;
   result.set(key,{caseId,domain:domain as D,label:'Declared scope context · '+w.reason.slice(0,240)+' · no measured effect',recordRef:'case-audit:'+recordId,basis:'DECLARED_SCOPE'});
  }
 }
 return [...result.values()];
}
