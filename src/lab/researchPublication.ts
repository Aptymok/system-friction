import 'server-only';
import { createHash } from 'node:crypto';
import { recordValue, sha256, stringValue } from '@/core/operational/common';
import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { buildMethodLabPublicationPackage, isResearchDisclosureRestricted, projectMethodLabResearchObjects } from './researchObjects';
import { SFI_RESEARCH_EDITORIAL_CONTRACT, SFI_RESEARCH_EDITORIAL_FILE } from './researchPassportPreview';
import { assessMethodLabResearchAssurance } from './researchAssurance';
import { readGovernanceRuntime } from '@/root/governance/governanceRuntime';

/** Method Lab owns the public derivative. ROOT owns its exact disclosure authorization.
 * No GitHub writes, proposal state changes, scientific promotion, credentials or
 * transport success inferred here. A subsequent authorized executor must transport
 * and independently verify the exact versioned package on the public repository. */
type Row = Record<string, unknown>;
type Package = ReturnType<typeof buildMethodLabPublicationPackage>;
type Selector = { proposalId:string; expectedVersion:string; expectedPackageHash:string };
type FileIdentity = {path:string;sha256:string};
type Proposal = {id:string;objectId:string;objectClass:string;version:string;packageHash:string;files:FileIdentity[];snapshotEventId:string|null;createdAt:string;decisionActorId:string};

const SNAPSHOT='method_lab.research_hub.package_frozen';
const AUTHORIZATION='method_lab.research_hub.publication_authorized';
const CONTRACT='SFI-RESEARCH-HUB-PUBLICATION-AUTHORIZATION-1.0';
const REQUIRED=['README.md','FINDINGS.md','PUBLIC_TRACE.md','METRICS.json','PROVENANCE.md','THREATS_TO_VALIDITY.md',SFI_RESEARCH_EDITORIAL_FILE,'manifest.json'];
const HEX=/^[a-f0-9]{64}$/;
const SAFE_SEGMENT=/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
function assert(condition:unknown,error:string):asserts condition {if(!condition)throw Error(error);}
function files(value:unknown):FileIdentity[] {
  assert(Array.isArray(value),'publication_files_required');
  const items=value.map(v=>{const r=recordValue(v);assert(typeof r.path==='string'&&typeof r.sha256==='string'&&HEX.test(r.sha256),'publication_file_identity_invalid');return {path:r.path,sha256:r.sha256};});
  assert(items.length===REQUIRED.length&&new Set(items.map(f=>f.path)).size===items.length&&REQUIRED.every(p=>items.some(f=>f.path===p)),'publication_file_set_invalid');
  return items;
}
export function publicationTarget(input:{objectId:string;objectClass:string;version:string}) {
  assert(SAFE_SEGMENT.test(input.objectId)&&SAFE_SEGMENT.test(input.version),'publication_target_invalid');
  assert(['AUDIT','RESEARCH','SPECIFICATION','DERIVATIVE','CASE'].includes(input.objectClass),'publication_object_class_invalid');
  assert(!isResearchDisclosureRestricted(input.objectId),'research_disclosure_restricted');
  return `${input.objectClass==='AUDIT'?'05_AUDITS':'05_RESEARCH_OBJECTS'}/${input.objectId}/versions/${input.version}`;
}
export function inspectPublicationProposal(row:Row,select:Selector):Proposal {
  const delta=recordValue(row.expected_field_delta),p=recordValue(delta.payload),outcome=recordValue(recordValue(row.outcome).payloadPatch);
  assert(row.id===select.proposalId&&row.proposal_type==='research_hub_promotion'&&row.approval_required===true,'publication_proposal_invalid');
  // A generic queued/accepted status is necessary but NEVER sufficient.
  assert(['queued','accepted'].includes(String(row.status)), 'publication_proposal_not_eligible');
  assert(outcome.governanceDecision==='accept'&&outcome.decisionAuthority==='root'&&typeof outcome.decisionActorId==='string'&&outcome.decisionActorId,'publication_root_decision_required');
  assert(typeof p.objectId==='string'&&typeof p.objectClass==='string'&&typeof p.version==='string'&&typeof p.packageHash==='string'&&HEX.test(p.packageHash),'publication_proposal_identity_invalid');
  assert(p.publicationState==='PUBLIC_DERIVATIVE_READY'&&p.rawDataIncluded===false&&!isResearchDisclosureRestricted(p.objectId),'publication_private_or_restricted');
  assert(p.version===select.expectedVersion&&p.packageHash===select.expectedPackageHash&&delta.contentHash===p.packageHash,'publication_proposal_hash_mismatch');
  const target=publicationTarget({objectId:p.objectId,objectClass:p.objectClass,version:p.version});
  const legacyTarget=p.objectClass==='AUDIT'? `05_AUDITS/${p.objectId}` : `05_RESEARCH_OBJECTS/${p.objectId}`;
  const legacyNamed:Record<string,string>={'SFI-A':'01_INDIVIDUATION','SFI-B':'02_AI_OBSERVABILITY','SFI-C0':'03_SYSTEM_FRICTION_THEORY','SFI-C1':'03_SYSTEM_FRICTION_THEORY','SFI-CHI27':'04_CHI_2027'};
  assert([target,legacyTarget,legacyNamed[p.objectId]].filter(Boolean).map(v=>'SFI-RESEARCH-HUB/'+v).includes(String(p.target)),'publication_proposal_target_invalid');
  const listed=files(p.files);
  assert(sha256(listed)===p.packageHash,'publication_proposal_file_hash_mismatch');
  assert(typeof row.created_at==='string'&&Number.isFinite(Date.parse(row.created_at)),'publication_proposal_clock_missing');
  return {id:select.proposalId,objectId:p.objectId,objectClass:p.objectClass,version:p.version,packageHash:p.packageHash,files:listed,snapshotEventId:stringValue(p.snapshotEventId),createdAt:row.created_at,decisionActorId:outcome.decisionActorId};
}
export function matchPublicationSnapshot(p:Proposal, value:unknown):Package {
  const pkg=recordValue(value),manifest=recordValue(pkg.manifest),obj=recordValue(manifest.object);
  assert(pkg.objectId===p.objectId&&pkg.version===p.version&&pkg.packageHash===p.packageHash,'publication_snapshot_identity_mismatch');
  assert(manifest.schema==='SFI-METHOD-LAB-RESEARCH-PACKAGE-1.1'&&manifest.editorialContract===SFI_RESEARCH_EDITORIAL_CONTRACT&&manifest.sourceOfTruth==='METHOD_LAB_EVENT_LEDGER'&&manifest.promotionRequired===true&&manifest.rawDataIncluded===false,'publication_snapshot_manifest_invalid');
  assert(obj.objectId===p.objectId&&obj.objectClass===p.objectClass&&obj.version===p.version&&obj.publicationState==='PUBLIC_DERIVATIVE_READY','publication_snapshot_state_invalid');
  assert(Array.isArray(pkg.files),'publication_snapshot_files_missing');
  const listed=files(pkg.files);
  assert(sha256(listed)===p.packageHash&&JSON.stringify(listed)===JSON.stringify(p.files),'publication_snapshot_file_list_mismatch');
  for(const value of pkg.files){
    const f=recordValue(value);
    assert(typeof f.content==='string'&&sha256(f.content)===f.sha256,'publication_snapshot_file_bytes_mismatch');
  }
  const mf=recordValue(pkg.files.find(f=>recordValue(f).path==='manifest.json'));
  assert(sha256(JSON.parse(String(mf.content)))===sha256(manifest),'publication_snapshot_manifest_binding_mismatch');
  // Return a projection with no caller-provided extra keys in the file entries.
  return {objectId:p.objectId,version:p.version,packageHash:p.packageHash,manifest:manifest as Package['manifest'],files:pkg.files.map(f=>({path:String(recordValue(f).path),content:String(recordValue(f).content),sha256:String(recordValue(f).sha256)}))};
}
export function validateRootPublicationDecision(p:Proposal,event:Row) {
  const d=recordValue(event.payload);
  assert(event.event_name==='acp.proposal.design_approved'&&typeof event.hash_self==='string'&&HEX.test(event.hash_self)&&event.event_id,'publication_root_decision_event_missing');
  assert(d.proposal_id===p.id&&d.governance_decision==='accept'&&d.decision_authority==='root'&&d.founder_decision==='accept'&&d.decision_actor_id===p.decisionActorId&&d.next_status==='design_approved','publication_root_decision_event_mismatch');
  return {hash:event.hash_self,eventId:String(event.event_id)};
}
function authorizationId(p:Proposal){return `research-hub-publication:${sha256([p.id,p.packageHash,publicationTarget(p)])}`;}
function expectedAuthorization(p:Proposal,decision:{hash:string}) {
 return {proposalId:p.id,proposalHash:sha256(p.id),objectId:p.objectId,objectClass:p.objectClass,version:p.version,packageHash:p.packageHash,target:publicationTarget(p),decisionEventHash:decision.hash,authority:'ROOT',explicitPublicationAuthorization:true,rawDataIncluded:false};
}
export function publicPublicationEnvelope(p:Proposal,pkgInput:unknown,decision:{hash:string},authorization:Row) {
  const pkg=matchPublicationSnapshot(p,pkgInput), a=recordValue(authorization.payload);
  assert(authorization.event_name===AUTHORIZATION&&typeof authorization.hash_self==='string'&&HEX.test(authorization.hash_self)&&typeof authorization.occurred_at==='string'&&Number.isFinite(Date.parse(authorization.occurred_at)), 'publication_explicit_authorization_required');
  for(const [k,v] of Object.entries(expectedAuthorization(p,decision)))assert(a[k]===v,'publication_authorization_binding_mismatch');
  const receiptCore={contract:CONTRACT,authority:'ROOT',explicitPublicationAuthorization:true,scope:'EXACT_PUBLIC_DERIVATIVE_ONLY',rawDataIncluded:false,objectId:p.objectId,objectClass:p.objectClass,version:p.version,packageHash:p.packageHash,target:publicationTarget(p),proposalHash:sha256(p.id),decisionEventHash:decision.hash,authorizationEventHash:authorization.hash_self,authorizedAt:new Date(authorization.occurred_at).toISOString(),files:pkg.files.map(f=>({path:f.path,sha256:f.sha256,byteSha256:createHash('sha256').update(f.content,'utf8').digest('hex'),bytes:Buffer.byteLength(f.content,'utf8')})),authorityVerification:'SFI_LEDGER_BOUND_RECEIPT_NOT_INDEPENDENT_SIGNATURE',publicationClaim:'AUTHORIZED_FOR_EXACT_TRANSPORT_NOT_YET_READ_BACK'};
  return {schema:'SFI-RESEARCH-HUB-TRANSPORT-1.0',receipt:{...receiptCore,receiptHash:sha256(receiptCore)},files:pkg.files};
}
function verifyEvent(event:Row) {
  const source=recordValue(event.source);
  assert(source.sourceId==='SYSTEM_FRICTION_INSTITUTE'&&source.sourceType==='operational_runtime','publication_event_source_invalid');
  assert(typeof event.occurred_at==='string'&&Number.isFinite(Date.parse(event.occurred_at))&&typeof event.hash_self==='string'&&HEX.test(event.hash_self),'publication_event_hash_missing');
  assert(sha256(event.payload)===event.checksum,'publication_event_checksum_mismatch');
  const material={eventId:event.event_id,eventName:event.event_name,logbookId:event.logbook_id,epistemicClass:event.epistemic_class,schemaVersion:event.schema_version,source:event.source,confidence:event.confidence,payload:event.payload,checksum:event.checksum,lineage:event.lineage??[],uncertainty:event.uncertainty??null,occurredAt:new Date(event.occurred_at).toISOString(),hashPrev:event.hash_prev??null};
  assert(sha256(material)===event.hash_self,'publication_event_integrity_mismatch');
}
export async function hasSovereignPublicationAuthority(actorId:string) {
  const result=await createServiceSupabaseClient().from('profiles').select('user_id,role,module_access').eq('user_id',actorId).maybeSingle();
  if(result.error||!result.data)return false;
  const profile=recordValue(result.data),access=recordValue(profile.module_access);
  return ['root','system'].includes(String(profile.role).toLowerCase())&&access.full_access===true&&access.root===true;
}
export async function freezePublicationPackage(pkg:Package,actorId:string) {
  const result=await appendEpistemicEvent({eventName:SNAPSHOT,epistemicClass:'derived',confidence:0,payload:{objectId:pkg.objectId,version:pkg.version,packageHash:pkg.packageHash,package:pkg,actorId,rawDataIncluded:false,publicationAuthorized:false},occurredAt:new Date().toISOString(),source:{sourceId:'SYSTEM_FRICTION_INSTITUTE',sourceType:'operational_runtime'},logbookId:'BR',lineage:[`package:${pkg.packageHash}`]});
  if(!result.ok)return result;
  const row=recordValue(result.data);
  assert(typeof row.event_id==='string','publication_frozen_snapshot_receipt_missing');
  const read=await createServiceSupabaseClient().from('epistemic_events').select('*').eq('event_id',row.event_id).maybeSingle();
  if(read.error||!read.data)return {ok:false as const,error:'publication_frozen_snapshot_readback_failed'};
  verifyEvent(recordValue(read.data));
  assert(sha256(recordValue(recordValue(read.data).payload).package)===sha256(pkg),'publication_frozen_snapshot_readback_mismatch');
  return {ok:true as const,data:{snapshotEventId:row.event_id}};
}
async function loadProposal(select:Selector) {
  const db=createServiceSupabaseClient();
  assert(select.proposalId&&SAFE_SEGMENT.test(select.expectedVersion)&&HEX.test(select.expectedPackageHash),'publication_exact_selector_required');
  const proposal=await db.from('action_proposals').select('*').eq('id',select.proposalId).maybeSingle();
  assert(!proposal.error&&proposal.data,'publication_proposal_read_failed');
  const p=inspectPublicationProposal(recordValue(proposal.data),select);
  // Real decision event is separate from mutable proposal outcome and must verify.
  const result=await db.from('epistemic_events').select('*').eq('event_name','acp.proposal.design_approved').contains('payload',{proposal_id:p.id,governance_decision:'accept',decision_authority:'root',decision_actor_id:p.decisionActorId}).order('sequence',{ascending:false}).limit(1).maybeSingle();
  assert(!result.error&&result.data,'publication_root_decision_event_missing');
  const event=recordValue(result.data);
  verifyEvent(event);
  const decision=validateRootPublicationDecision(p,event);
  return {p,decision,db};
}
async function recoverSnapshot(p:Proposal,db:ReturnType<typeof createServiceSupabaseClient>) {
  if(p.snapshotEventId){
    const result=await db.from('epistemic_events').select('*').eq('event_id',p.snapshotEventId).maybeSingle();
    assert(!result.error&&result.data,'publication_frozen_snapshot_missing');
    const event=recordValue(result.data), payload=recordValue(event.payload);
    verifyEvent(event);
    assert(event.event_name===SNAPSHOT&&payload.rawDataIncluded===false&&payload.packageHash===p.packageHash&&payload.objectId===p.objectId&&payload.version===p.version,'publication_frozen_snapshot_binding_mismatch');
    return matchPublicationSnapshot(p,payload.package);
  }
  // Legacy proposal: reproduce the same bounded ledger projection as the original
  // request, using insertion clock before the proposal (not mutable latest state).
  // Never guess an earlier version, timestamp or byte ordering. An exact mismatch blocks.
  const result=await db.from('epistemic_events').select('id,event_name,payload,lineage,occurred_at,created_at,sequence').in('event_name',['external.method_lab.record.persisted','method_lab.research_object.snapshot.persisted']).lte('created_at',p.createdAt).order('sequence',{ascending:false}).limit(500);
  assert(!result.error&&Array.isArray(result.data),'publication_historical_snapshot_read_failed');
  const object=projectMethodLabResearchObjects(result.data as Row[]).find(o=>o.objectId===p.objectId);
  assert(object&&object.publicationState==='PUBLIC_DERIVATIVE_READY','publication_historical_snapshot_missing');
  const pkg=buildMethodLabPublicationPackage(object);
  assert(assessMethodLabResearchAssurance(object,pkg).eligibleForGovernedReview,'publication_historical_snapshot_assurance_failed');
  return matchPublicationSnapshot(p,pkg);
}
async function readAuthorization(p:Proposal,db:ReturnType<typeof createServiceSupabaseClient>) {
  const result=await db.from('epistemic_events').select('*').eq('event_id',authorizationId(p)).maybeSingle();
  assert(!result.error,'publication_authorization_lookup_failed');
  if(!result.data)return null;
  const row=recordValue(result.data);
  verifyEvent(row);
  return row;
}
export async function authorizeExactHubPublication(select:Selector,actorId:string) {
  assert(await hasSovereignPublicationAuthority(actorId),'publication_sovereign_root_required');
  const {p,decision,db}=await loadProposal(select);
  const pkg=await recoverSnapshot(p,db);
  const recorded=await readAuthorization(p,db);
  if(recorded){
    assert(sha256(matchPublicationSnapshot(p,recordValue(recorded.payload).package))===sha256(pkg),'publication_authorization_snapshot_readback_mismatch');
    const envelope=publicPublicationEnvelope(p,pkg,decision,recorded);
    return {ok:true,idempotent:true,receipt:envelope.receipt};
  }
  const result=await appendEpistemicEvent({
    eventId:authorizationId(p),eventName:AUTHORIZATION,epistemicClass:'derived',confidence:1,
    actorId, payload:{...expectedAuthorization(p,decision),actorId,package:pkg},
    occurredAt:new Date().toISOString(),source:{sourceId:'SYSTEM_FRICTION_INSTITUTE',sourceType:'operational_runtime'},logbookId:'BR',
    lineage:[p.id,decision.eventId,`package:${p.packageHash}`],
  });
  // A duplicate concurrent append may have won. Only verified readback permits response.
  const event=await readAuthorization(p,db);
  assert(event,'publication_authorization_not_persisted');
  const envelope=publicPublicationEnvelope(p,pkg,decision,event);
  assert(sha256(recordValue(event.payload).package)===sha256(pkg),'publication_authorization_snapshot_readback_mismatch');
  return {ok:true,idempotent:!result.ok,receipt:envelope.receipt};
}
export async function exportAuthorizedHubPublication(select:Selector,actorId:string) {
  assert(await hasSovereignPublicationAuthority(actorId),'publication_sovereign_root_required');
  assert(!(await readGovernanceRuntime()).blindMode,'publication_blocked_by_governance');
  const {p,decision,db}=await loadProposal(select);
  const event=await readAuthorization(p,db);
  assert(event,'publication_explicit_authorization_required');
  // The authorized event carries exact previously recovered bytes; do not rebuild.
  // A second current proposal read prevents using a stale approved status.
  const current=await loadProposal(select);
  assert(current.decision.hash===decision.hash&&sha256(current.p)===sha256(p),'publication_proposal_changed_before_export');
  return publicPublicationEnvelope(current.p,recordValue(event.payload).package,current.decision,event);
}

const DELIVERY='SFI_RESEARCH_HUB_TRANSPORT_RETURN_RECORDED';
type Envelope=ReturnType<typeof publicPublicationEnvelope>;
function deliveryId(envelope:Envelope){return `research-hub-delivery:${sha256([envelope.receipt.proposalHash,envelope.receipt.packageHash])}`;}
/** Independently read the public repository and live generated Hub. No credentials,
 * arbitrary URL, Git write or assumption that a committed package has deployed. */
export async function verifyPublicHubReadback(envelope:Envelope,fetcher:typeof fetch=fetch) {
  const {receipt,files}=envelope;
  const root='https://api.github.com/repos/Aptymok/SFI-RESEARCH-HUB';
  const opts={cache:'no-store' as const,signal:AbortSignal.timeout(12000),headers:{Accept:'application/vnd.github+json','User-Agent':'SFI-research-hub-readback'}};
  const main=await fetcher(root+'/git/ref/heads/main',opts);
  assert(main.ok,'publication_repository_main_readback_failed');
  const commit=String(recordValue(recordValue(await main.json()).object).sha??'');
  assert(/^[a-f0-9]{40}$/.test(commit),'publication_repository_main_readback_invalid');
  const base='https://raw.githubusercontent.com/Aptymok/SFI-RESEARCH-HUB/'+commit+'/'+receipt.target.split('/').map(encodeURIComponent).join('/')+'/';
  const rawOpts={cache:'no-store' as const,signal:AbortSignal.timeout(12000)};
  await Promise.all(files.map(async file=>{
    const response=await fetcher(base+encodeURIComponent(file.path),rawOpts);
    assert(response.ok,'publication_repository_file_readback_failed');
    const bytes=Buffer.from(await response.arrayBuffer());
    assert(bytes.equals(Buffer.from(file.content,'utf8')),'publication_repository_file_readback_mismatch');
  }));
  const publicReceipt=await fetcher(base+'PUBLICATION_RECEIPT.json',rawOpts);
  assert(publicReceipt.ok&&sha256(await publicReceipt.json())===sha256(receipt),'publication_repository_receipt_readback_mismatch');
  const objectUrl='https://research.systemfriction.org/objects/'+encodeURIComponent(receipt.objectId)+'/';
  const checkedAt=new Date().toISOString();
  try {
    const index=await fetcher('https://research.systemfriction.org/data/authorized-publication-index.json',rawOpts);
    if(!index.ok)return {state:'REPOSITORY_VERIFIED_SITE_PENDING' as const,commit,objectUrl,checkedAt};
    const value=recordValue(await index.json());
    const versions=Array.isArray(value.versions)?value.versions:[];
    if(!versions.some(v=>{const row=recordValue(v);return row.objectId===receipt.objectId&&row.version===receipt.version&&row.packageHash===receipt.packageHash&&row.receiptHash===receipt.receiptHash&&row.target===receipt.target&&row.objectUrl===objectUrl;}))return {state:'REPOSITORY_VERIFIED_SITE_PENDING' as const,commit,objectUrl,checkedAt};
    const liveBase='https://research.systemfriction.org/documents/'+receipt.target.split('/').map(encodeURIComponent).join('/')+'/';
    const liveChecks=await Promise.all(files.map(async file=>{
      const response=await fetcher(liveBase+encodeURIComponent(file.path),rawOpts);
      return response.ok&&Buffer.from(await response.arrayBuffer()).equals(Buffer.from(file.content,'utf8'));
    }));
    if(!liveChecks.every(Boolean))return {state:'REPOSITORY_VERIFIED_SITE_PENDING' as const,commit,objectUrl,checkedAt};
    const liveReceipt=await fetcher(liveBase+'PUBLICATION_RECEIPT.json',rawOpts);
    if(!liveReceipt.ok||sha256(await liveReceipt.json())!==sha256(receipt))return {state:'REPOSITORY_VERIFIED_SITE_PENDING' as const,commit,objectUrl,checkedAt};
    const object=await fetcher(objectUrl,rawOpts);
    if(!object.ok||!(await object.text()).includes(receipt.packageHash))return {state:'REPOSITORY_VERIFIED_SITE_PENDING' as const,commit,objectUrl,checkedAt};
    return {state:'REPOSITORY_AND_SITE_VERIFIED' as const,commit,objectUrl,checkedAt};
  }catch{return {state:'REPOSITORY_VERIFIED_SITE_PENDING' as const,commit,objectUrl,checkedAt};}
}
async function readDelivery(envelope:Envelope,db:ReturnType<typeof createServiceSupabaseClient>){
  const result=await db.from('epistemic_events').select('*').eq('event_id',deliveryId(envelope)).maybeSingle();
  assert(!result.error,'publication_delivery_lookup_failed');
  if(!result.data)return null;
  const row=recordValue(result.data),p=recordValue(row.payload);
  verifyEvent(row);
  assert(row.event_name===DELIVERY&&row.epistemic_class==='observed'&&p.packageHash===envelope.receipt.packageHash&&p.receiptHash===envelope.receipt.receiptHash&&p.state==='REPOSITORY_AND_SITE_VERIFIED','publication_delivery_receipt_mismatch');
  return {state:'REPOSITORY_AND_SITE_VERIFIED' as const,commit:String(p.commit),objectUrl:String(p.objectUrl),checkedAt:String(p.checkedAt),observedEventHash:String(row.hash_self)};
}
export async function recordVerifiedHubDelivery(select:Selector,actorId:string) {
  const envelope=await exportAuthorizedHubPublication(select,actorId);
  const db=createServiceSupabaseClient();
  const existing=await readDelivery(envelope,db);
  if(existing)return {...existing,idempotent:true};
  const readback=await verifyPublicHubReadback(envelope);
  if(readback.state!=='REPOSITORY_AND_SITE_VERIFIED')return {...readback,idempotent:false};
  // Transport observation only. It is not the scientific experiment's RETURN,
  // a general approval, or a rewrite of its historical publication state.
  await appendEpistemicEvent({eventId:deliveryId(envelope),eventName:DELIVERY,epistemicClass:'observed',confidence:1,actorId,payload:{proposalId:select.proposalId,objectId:envelope.receipt.objectId,version:envelope.receipt.version,packageHash:envelope.receipt.packageHash,receiptHash:envelope.receipt.receiptHash,...readback,epistemicBoundary:'Exact repository and live Hub delivery observed; no scientific RETURN, adoption or canon promotion.'},occurredAt:new Date().toISOString(),source:{sourceId:'SYSTEM_FRICTION_INSTITUTE',sourceType:'operational_runtime'},logbookId:'BR',lineage:[select.proposalId,`package:${envelope.receipt.packageHash}`]});
  const confirmed=await readDelivery(envelope,db);
  assert(confirmed,'publication_delivery_readback_not_persisted');
  return {...confirmed,idempotent:false};
}
/** Executor-only bounded discovery. Does not issue, extend or mutate authority.
 * Internal selectors are returned only to the already-authenticated executor;
 * exported envelopes and public receipts remain free of private UUIDs. */
export async function listPendingHubPublications(actorId:string,beforeSequence?:number) {
  assert(await hasSovereignPublicationAuthority(actorId),'publication_sovereign_root_required');
  assert(!(await readGovernanceRuntime()).blindMode,'publication_blocked_by_governance');
  const db=createServiceSupabaseClient();
  let query=db.from('epistemic_events').select('*').eq('event_name',AUTHORIZATION).order('sequence',{ascending:false}).limit(20);
  if(Number.isSafeInteger(beforeSequence)&&Number(beforeSequence)>0)query=query.lt('sequence',Number(beforeSequence));
  const result=await query;
  assert(!result.error&&Array.isArray(result.data),'publication_authorization_queue_read_failed');
  const pending: Array<Selector&{objectId:string;target:string;authorizedAt:string}>=[];let blockedOrDelivered=0;
  for(const raw of result.data){
    try{
      const event=recordValue(raw),payload=recordValue(event.payload);
      verifyEvent(event);
      const select={proposalId:String(payload.proposalId??''),expectedVersion:String(payload.version??''),expectedPackageHash:String(payload.packageHash??'')};
      const {p,decision}=await loadProposal(select);
      assert(event.event_id===authorizationId(p),'publication_authorization_identity_mismatch');
      const envelope=publicPublicationEnvelope(p,payload.package,decision,event);
      if(await readDelivery(envelope,db)){blockedOrDelivered++;continue;}
      pending.push({...select,objectId:p.objectId,target:envelope.receipt.target,authorizedAt:envelope.receipt.authorizedAt});
    }catch{blockedOrDelivered++;}
  }
  return {pending,blockedOrDelivered,nextBeforeSequence:result.data.length===20?Number(recordValue(result.data.at(-1)).sequence):null,boundary:'Only explicit ROOT-authorized public packages currently passing exact proposal and ledger checks. No transport or publication claim.'};
}
