import 'server-only';

import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { createHash } from 'node:crypto';
import { compareExternalNeed, qualifyExternalDemand, getOfferById } from '@/agents/services/sfiServiceCatalog';
import { resolveMemberWorkProject } from '@/core/case-platform/caseProjectAssignment';
import { SFI_SUPABASE_READ_BUDGET } from '@/integrations/supabase/readBudget';

export const COMMERCIAL_STATUSES = [
  'draft',
  'internal_review',
  'approved',
  'sent',
  'viewed',
  'negotiation',
  'accepted',
  'rejected',
  'expired',
  'converted',
] as const;

export type CommercialProposalStatus = typeof COMMERCIAL_STATUSES[number];

type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; details?: string };

type JsonRecord = Record<string, unknown>;
type CommercialDb=ReturnType<typeof createServiceSupabaseClient>;
type RadarDraftOrigin = {id?:string;proposalNumber?:string;provenance:JsonRecord};
function asRow(value:unknown):JsonRecord{return value&&typeof value==='object'&&!Array.isArray(value)?value as JsonRecord:{};}
function stableUuid(value:string){
  const h=createHash('sha256').update(value).digest('hex');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-5'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32);
}


function text(value: unknown, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback;
}

function optionalText(value: unknown) {
  const valueText = text(value);
  return valueText.length > 0 ? valueText : null;
}

function optionalNumber(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function bounded01(value: unknown) {
  const parsed = optionalNumber(value);
  return parsed === null ? 0 : Math.min(1, Math.max(0, parsed));
}

function stringList(value: unknown) {
  if (Array.isArray(value)) return value.map((item) => text(item)).filter(Boolean);
  return text(value).split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean);
}

function uuidList(value: unknown) {
  return stringList(value).filter((item) => /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(item));
}

function proposalNumber() {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const suffix = crypto.randomUUID().slice(0, 8).toUpperCase();
  return `SFI-CP-${date}-${suffix}`;
}

async function recordEvent(input: {
  eventType: string;
  actorId: string;
  clientId?: string | null;
  opportunityId?: string | null;
  proposalId?: string | null;
  payload?: JsonRecord;
}, service:CommercialDb=createServiceSupabaseClient()) {
  return service.from('commercial_proposal_events').insert({
    event_type: input.eventType,
    actor_id: input.actorId,
    client_id: input.clientId ?? null,
    opportunity_id: input.opportunityId ?? null,
    proposal_id: input.proposalId ?? null,
    payload: input.payload ?? {},
  });
}

export async function readCommercialWorkspace() {
  const service = createServiceSupabaseClient();
  const [clients, opportunities, proposals, sourceProposals] = await Promise.all([
    service.from('commercial_clients').select('*').order('updated_at', { ascending: false }).limit(SFI_SUPABASE_READ_BUDGET.commercialWorkspaceRows),
    service.from('commercial_opportunities').select('*').order('updated_at', { ascending: false }).limit(SFI_SUPABASE_READ_BUDGET.commercialWorkspaceRows),
    service.from('commercial_proposals').select('*').order('updated_at', { ascending: false }).limit(SFI_SUPABASE_READ_BUDGET.commercialWorkspaceRows),
    service
      .from('action_proposals')
      .select('id,title,status,risk_level,approval_required,objective,proposal_type,created_at,expected_field_delta')
      .order('created_at', { ascending: false })
      .limit(40),
  ]);

  const warnings = [
    clients.error ? `commercial_clients:${clients.error.message}` : '',
    opportunities.error ? `commercial_opportunities:${opportunities.error.message}` : '',
    proposals.error ? `commercial_proposals:${proposals.error.message}` : '',
    sourceProposals.error ? `action_proposals:${sourceProposals.error.message}` : '',
  ].filter(Boolean);

  const clientRows = clients.error ? [] : clients.data ?? [];
  const opportunityRows = opportunities.error ? [] : opportunities.data ?? [];
  const proposalRows = proposals.error ? [] : proposals.data ?? [];

  return {
    schemaReady: !clients.error && !opportunities.error && !proposals.error,
    warnings,
    clients: clientRows,
    opportunities: opportunityRows,
    proposals: proposalRows,
    sourceProposals: sourceProposals.error ? [] : sourceProposals.data ?? [],
    counts: {
      clients: clientRows.length,
      openOpportunities: opportunityRows.filter((row) => !['won', 'lost', 'archived'].includes(String(row.stage))).length,
      draftProposals: proposalRows.filter((row) => ['draft', 'internal_review'].includes(String(row.status))).length,
      activeProposals: proposalRows.filter((row) => ['approved', 'sent', 'viewed', 'negotiation'].includes(String(row.status))).length,
      acceptedProposals: proposalRows.filter((row) => ['accepted', 'converted'].includes(String(row.status))).length,
    },
  };
}

export async function createCommercialClient(input: JsonRecord, actorId: string, origin?:RadarDraftOrigin, service:CommercialDb=createServiceSupabaseClient()): Promise<ServiceResult<unknown>> {
  const name = text(input.name);
  if (!name) return { ok: false, error: 'client_name_required' };

  const inserted = await service.from('commercial_clients').insert({
    ...(origin?.id?{id:origin.id}:{}),
    name,
    legal_name: optionalText(input.legalName),
    status: 'prospect',
    sector: optionalText(input.sector),
    website: optionalText(input.website),
    primary_contact: {
      name: optionalText(input.contactName),
      role: optionalText(input.contactRole),
      email: optionalText(input.contactEmail),
      phone: optionalText(input.contactPhone),
    },
    source: optionalText(input.source) ?? 'manual',
    notes: optionalText(input.notes),
    created_by: actorId,
    updated_at: new Date().toISOString(),
  }).select('*').single();

  if (inserted.error) return { ok: false, error: 'commercial_client_insert_failed', details: inserted.error.message };

  const event = await recordEvent({
    eventType: 'client.created',
    actorId,
    clientId: inserted.data.id,
    payload: { source: inserted.data.source, ...(origin?{radarOrigin:origin.provenance}:{}) },
  },service);
  if (event.error) return { ok: false, error: 'commercial_client_event_failed', details: event.error.message };

  return { ok: true, data: inserted.data };
}

export async function createCommercialOpportunity(input: JsonRecord, actorId: string, origin?:RadarDraftOrigin, service:CommercialDb=createServiceSupabaseClient()): Promise<ServiceResult<unknown>> {
  const clientId = text(input.clientId);
  const title = text(input.title);
  const problemStatement = text(input.problemStatement);
  if (!clientId) return { ok: false, error: 'opportunity_client_required' };
  if (!title) return { ok: false, error: 'opportunity_title_required' };
  if (!problemStatement) return { ok: false, error: 'opportunity_problem_required' };

  const inserted = await service.from('commercial_opportunities').insert({
    ...(origin?.id?{id:origin.id}:{}),
    client_id: clientId,
    title,
    problem_statement: problemStatement,
    recommended_offer: optionalText(input.recommendedOffer),
    stage: 'identified',
    estimated_value: optionalNumber(input.estimatedValue),
    currency: optionalText(input.currency) ?? 'MXN',
    probability: bounded01(input.probability),
    source_action_proposal_id: optionalText(input.sourceActionProposalId),
    source_evidence_ids: uuidList(input.sourceEvidenceIds),
    owner_id: actorId,
    next_action: optionalText(input.nextAction),
    next_action_at: optionalText(input.nextActionAt),
    created_by: actorId,
    updated_at: new Date().toISOString(),
  }).select('*').single();

  if (inserted.error) return { ok: false, error: 'commercial_opportunity_insert_failed', details: inserted.error.message };

  const event = await recordEvent({
    eventType: 'opportunity.created',
    actorId,
    clientId,
    opportunityId: inserted.data.id,
    payload: {
      sourceActionProposalId: inserted.data.source_action_proposal_id,
      recommendedOffer: inserted.data.recommended_offer,
      ...(origin?{radarOrigin:origin.provenance}:{}),
    },
  },service);
  if (event.error) return { ok: false, error: 'commercial_opportunity_event_failed', details: event.error.message };

  return { ok: true, data: inserted.data };
}

export async function createCommercialProposal(input: JsonRecord, actorId: string, origin?:RadarDraftOrigin, service:CommercialDb=createServiceSupabaseClient()): Promise<ServiceResult<unknown>> {
  const opportunityId = text(input.opportunityId);
  const title = text(input.title);
  const diagnosis = text(input.diagnosis);
  const serviceScope = text(input.serviceScope);
  if (!opportunityId) return { ok: false, error: 'proposal_opportunity_required' };
  if (!title) return { ok: false, error: 'proposal_title_required' };
  if (!diagnosis) return { ok: false, error: 'proposal_diagnosis_required' };
  if (!serviceScope) return { ok: false, error: 'proposal_scope_required' };

  const opportunity = await service
    .from('commercial_opportunities')
    .select('id,client_id,stage')
    .eq('id', opportunityId)
    .maybeSingle();

  if (opportunity.error) return { ok: false, error: 'proposal_opportunity_lookup_failed', details: opportunity.error.message };
  if (!opportunity.data) return { ok: false, error: 'proposal_opportunity_not_found' };

  const payload = {
    ...(origin?.id?{id:origin.id}:{}),
    proposal_number: origin?.proposalNumber??proposalNumber(),
    client_id: opportunity.data.client_id,
    opportunity_id: opportunityId,
    status: 'draft',
    title,
    diagnosis,
    service_scope: serviceScope,
    deliverables: stringList(input.deliverables),
    duration_days: optionalNumber(input.durationDays),
    price_amount: optionalNumber(input.priceAmount),
    currency: optionalText(input.currency) ?? 'MXN',
    assumptions: stringList(input.assumptions),
    exclusions: stringList(input.exclusions),
    confidence: bounded01(input.confidence),
    evidence_ids: uuidList(input.evidenceIds),
    source_action_proposal_ids: uuidList(input.sourceActionProposalIds),
    valid_until: optionalText(input.validUntil),
    created_by: actorId,
    updated_at: new Date().toISOString(),
  };

  const inserted = await service.from('commercial_proposals').insert(payload).select('*').single();
  if (inserted.error) return { ok: false, error: 'commercial_proposal_insert_failed', details: inserted.error.message };

  const version = await service.from('commercial_proposal_versions').insert({
    proposal_id: inserted.data.id,
    version: 1,
    snapshot: inserted.data,
    created_by: actorId,
  });

  if (version.error) {
    await service.from('commercial_proposals').delete().eq('id', inserted.data.id);
    return { ok: false, error: 'commercial_proposal_version_failed', details: version.error.message };
  }

  const opportunityUpdate = await service.from('commercial_opportunities').update({
    stage: 'proposal',
    updated_at: new Date().toISOString(),
  }).eq('id', opportunityId);

  if (opportunityUpdate.error) {
    return { ok: false, error: 'commercial_opportunity_stage_failed', details: opportunityUpdate.error.message };
  }

  const event = await recordEvent({
    eventType: 'proposal.created',
    actorId,
    clientId: inserted.data.client_id,
    opportunityId,
    proposalId: inserted.data.id,
    payload: { proposalNumber: inserted.data.proposal_number, version: 1, ...(origin?{radarOrigin:origin.provenance}:{}) },
  },service);
  if (event.error) return { ok: false, error: 'commercial_proposal_event_failed', details: event.error.message };

  return { ok: true, data: inserted.data };
}

const ALLOWED_TRANSITIONS: Record<CommercialProposalStatus, CommercialProposalStatus[]> = {
  draft: ['internal_review'],
  internal_review: ['draft', 'approved'],
  approved: ['sent'],
  sent: ['viewed', 'negotiation', 'accepted', 'rejected', 'expired'],
  viewed: ['negotiation', 'accepted', 'rejected', 'expired'],
  negotiation: ['accepted', 'rejected', 'expired'],
  accepted: ['converted'],
  rejected: [],
  expired: [],
  converted: [],
};

export async function transitionCommercialProposal(input: JsonRecord, actorId: string): Promise<ServiceResult<unknown>> {
  const proposalId = text(input.proposalId);
  const nextStatus = text(input.status) as CommercialProposalStatus;
  if (!proposalId) return { ok: false, error: 'proposal_id_required' };
  if (!COMMERCIAL_STATUSES.includes(nextStatus)) return { ok: false, error: 'proposal_status_invalid' };

  const service = createServiceSupabaseClient();
  const current = await service.from('commercial_proposals').select('*').eq('id', proposalId).maybeSingle();
  if (current.error) return { ok: false, error: 'commercial_proposal_lookup_failed', details: current.error.message };
  if (!current.data) return { ok: false, error: 'commercial_proposal_not_found' };

  const currentStatus = String(current.data.status) as CommercialProposalStatus;
  if (!ALLOWED_TRANSITIONS[currentStatus]?.includes(nextStatus)) {
    return { ok: false, error: 'commercial_transition_not_allowed', details: `${currentStatus}->${nextStatus}` };
  }

  const now = new Date().toISOString();
  const patch: JsonRecord = { status: nextStatus, updated_at: now };
  if (nextStatus === 'approved') {
    patch.approved_by = actorId;
    patch.approved_at = now;
  }
  if (nextStatus === 'sent') patch.sent_at = now;
  if (nextStatus === 'accepted') patch.accepted_at = now;

  const updated = await service.from('commercial_proposals').update(patch).eq('id', proposalId).select('*').single();
  if (updated.error) return { ok: false, error: 'commercial_proposal_transition_failed', details: updated.error.message };

  const opportunityStage =
    nextStatus === 'negotiation' ? 'negotiation'
      : nextStatus === 'accepted' || nextStatus === 'converted' ? 'won'
        : nextStatus === 'rejected' || nextStatus === 'expired' ? 'lost'
          : nextStatus === 'approved' || nextStatus === 'sent' || nextStatus === 'viewed' ? 'proposal'
            : null;

  if (opportunityStage) {
    const opportunityUpdate = await service.from('commercial_opportunities').update({
      stage: opportunityStage,
      updated_at: now,
    }).eq('id', updated.data.opportunity_id);
    if (opportunityUpdate.error) {
      return { ok: false, error: 'commercial_opportunity_transition_failed', details: opportunityUpdate.error.message };
    }
  }

  const event = await recordEvent({
    eventType: 'proposal.status_changed',
    actorId,
    clientId: updated.data.client_id,
    opportunityId: updated.data.opportunity_id,
    proposalId,
    payload: { from: currentStatus, to: nextStatus },
  });
  if (event.error) return { ok: false, error: 'commercial_transition_event_failed', details: event.error.message };

  return { ok: true, data: updated.data };
}

/** Private commercial draft plan from a persisted, current primary notice.
 * No buyer intent, quote, eligibility, acceptance, payment or outreach is inferred.
 * This pure check is also replayable on actual retained radar rows. */
export function buildRadarCommercialDraft(input:{projectId:string;reportId:string;offerId:string;source:JsonRecord;need:JsonRecord;runId:string;asOf:string}){
  const {source,need,runId}=input;
  const qualification=qualifyExternalDemand(need,input.asOf.slice(0,10));
  const url=text(need.sourceUrl), organization=text(need.organization), title=text(need.title), demand=text(need.demand);
  const retrieved=Date.parse(text(source.retrieved_at)), now=Date.parse(input.asOf);
  const sameSource=source.run_id===runId&&source.url===url&&['official','regulator'].includes(text(source.source_type))&&
    !!text(source.id)&&!!title&&text(source.title)===title&&!!demand&&text(source.snippet).includes(demand)&&
    Number.isFinite(retrieved)&&Number.isFinite(now)&&retrieved<=now&&now-retrieved<=7*86400000;
  const comparison=compareExternalNeed(title+' '+demand);
  const offer=getOfferById(input.offerId);
  const match=comparison.existing.some(o=>o.id===input.offerId&&o.status==='canonical_public');
  if(qualification.state!=='PRIMARY_NOTICE_REVIEW_REQUIRED'||!sameSource||!organization||!offer||!match||comparison.disposition!=='CATALOG_FIT_TO_VALIDATE'){
    return {ok:false as const,error:'RADAR_DEMAND_NOT_DRAFT_READY',qualification:qualification.state,sourceVerified:sameSource,fit:comparison.disposition,missing:comparison.missing};
  }
  const fingerprint=createHash('sha256').update(JSON.stringify([input.projectId,url,input.offerId,organization,title,demand,qualification.dueDate,qualification.earlierParticipationDate])).digest('hex');
  const origin={projectId:input.projectId,reportId:input.reportId,runId,sourceId:source.id,sourceUrl:url,sourceRetrievedAt:source.retrieved_at,offerId:offer.id,fingerprint};
  const opportunityId=stableUuid('sfi-radar-opportunity:'+input.projectId+':'+url+':'+offer.id);
  const proposalId=stableUuid('sfi-radar-draft:'+fingerprint);
  return {ok:true as const,origin,opportunityId,proposalId,proposalNumber:'SFI-RADAR-'+fingerprint.slice(0,24).toUpperCase(),
    client:{name:organization,source:'prospect_radar',notes:'Identified public organization, not a confirmed customer.'},
    opportunity:{title,problemStatement:demand,recommendedOffer:offer.id,nextAction:'Review full notice, eligibility and scope; source: '+url},
    proposal:{title:offer.name+' · '+title,diagnosis:'Publicly stated requirement: '+demand,
      serviceScope:offer.method.join('; '),deliverables:offer.deliverables,durationDays:offer.defaultDurationDays,
      assumptions:['Private draft. Published notice, not a confirmed customer or accepted bid.','Confirm full procurement requirements, eligibility, current dates and scope before contact.','Source: '+url,'Project: '+input.projectId],
      exclusions:offer.exclusions,confidence:0,priceAmount:null,currency:'MXN'}};
}

async function readRadarCommercialDraft(input:JsonRecord,actorId:string,service:CommercialDb){
  const projectId=text(input.projectId),reportId=text(input.reportId),url=text(input.sourceUrl),offerId=text(input.offerId);
  if(!projectId||!reportId||!url||!offerId)return {ok:false as const,error:'RADAR_DRAFT_REQUIRES_EXACT_PROJECT_REPORT_SOURCE_OFFER'};
  const access=await resolveMemberWorkProject(service,actorId,projectId,'write');
  if(!access.ok)return {ok:false as const,error:access.error};
  const report=await service.from('prospect_opportunity_reports').select('id,run_id,payload').eq('id',reportId).maybeSingle();
  if(report.error||!report.data)return {ok:false as const,error:'RADAR_REPORT_UNAVAILABLE'};
  const needs=asRow(report.data.payload).externalNeeds;
  const matches=Array.isArray(needs)?needs.map(asRow).filter(n=>n.sourceUrl===url):[];
  if(matches.length!==1)return {ok:false as const,error:'RADAR_EXACT_UNIQUE_NEED_REQUIRED'};
  const source=await service.from('prospect_research_sources').select('id,run_id,url,title,snippet,retrieved_at,source_type').eq('run_id',report.data.run_id).eq('url',url).maybeSingle();
  if(source.error||!source.data)return {ok:false as const,error:'RADAR_PRIMARY_SOURCE_UNAVAILABLE'};
  return buildRadarCommercialDraft({projectId,reportId,offerId,source:asRow(source.data),need:matches[0],runId:String(report.data.run_id),asOf:new Date().toISOString()});
}

/** Draft-only operation, delegated from a sovereign user-bound ROOT route.
 * Stable IDs use the existing primary/unique keys. Interruption is reported,
 * not masked; existing artifacts require matching provenance receipts. */
export async function operateCommercialRadarDraft(input:JsonRecord,actorId:string,service:CommercialDb=createServiceSupabaseClient()){
  const plan=await readRadarCommercialDraft(input,actorId,service);
  if(!plan.ok)return plan;
  if(input.mode!=='persist')return {ok:true as const,state:'PRIVATE_DRAFT_PLAN',plan,writesPerformed:false};
  if(input.expectedFingerprint!==plan.origin.fingerprint)return {ok:false as const,error:'RADAR_DRAFT_REVISION_CHANGED'};
  const origin=plan.origin;
  const clientRead=await service.from('commercial_clients').select('*').eq('name',plan.client.name).maybeSingle();
  if(clientRead.error)return {ok:false as const,error:'RADAR_CLIENT_READ_FAILED'};
  let client=asRow(clientRead.data);
  if(!client.id){
    const result=await createCommercialClient(plan.client,actorId,{id:stableUuid('sfi-radar-client:'+plan.client.name.toLowerCase()),provenance:origin},service);
    if(!result.ok)return {...result,stage:'CLIENT',mayHavePersisted:true};
    client=asRow(result.data);
  }
  if(client.id===stableUuid('sfi-radar-client:'+plan.client.name.toLowerCase())&&client.source==='prospect_radar'){
    const creation=await service.from('commercial_proposal_events').select('payload').eq('event_type','client.created').eq('client_id',String(client.id)).limit(10);
    if(creation.error||!creation.data?.some(r=>!!asRow(asRow(r.payload).radarOrigin).sourceId))return {ok:false as const,error:'RADAR_CLIENT_RECEIPT_RECONCILIATION_REQUIRED'};
  }
  if(!client.id||client.status==='archived')return {ok:false as const,error:'RADAR_CLIENT_NOT_AVAILABLE'};
  const opportunityRead=await service.from('commercial_opportunities').select('*').eq('id',plan.opportunityId).maybeSingle();
  if(opportunityRead.error)return {ok:false as const,error:'RADAR_OPPORTUNITY_READ_FAILED'};
  let opportunity=asRow(opportunityRead.data);
  if(!opportunity.id){
    const result=await createCommercialOpportunity({...plan.opportunity,clientId:client.id},actorId,{id:plan.opportunityId,provenance:origin},service);
    if(!result.ok)return {...result,stage:'OPPORTUNITY',mayHavePersisted:true};
    opportunity=asRow(result.data);
  }else{
    const receipts=await service.from('commercial_proposal_events').select('payload').eq('event_type','opportunity.created').eq('opportunity_id',plan.opportunityId).limit(10);
    const linked=receipts.data?.some(r=>{const p=asRow(asRow(r.payload).radarOrigin);return p.projectId===origin.projectId&&p.sourceUrl===origin.sourceUrl&&p.offerId===origin.offerId;});
    if(receipts.error||!linked||opportunity.client_id!==client.id||opportunity.recommended_offer!==origin.offerId)return {ok:false as const,error:'RADAR_OPPORTUNITY_RECEIPT_RECONCILIATION_REQUIRED'};
  }
  if(!['identified','qualified','scoping','proposal'].includes(text(opportunity.stage)))return {ok:false as const,error:'RADAR_OPPORTUNITY_NOT_OPEN'};
  const existing=await service.from('commercial_proposals').select('*').eq('id',plan.proposalId).maybeSingle();
  if(existing.error)return {ok:false as const,error:'RADAR_PROPOSAL_READ_FAILED'};
  if(existing.data){
    const [events,version]=await Promise.all([
      service.from('commercial_proposal_events').select('payload').eq('event_type','proposal.created').eq('proposal_id',plan.proposalId).limit(10),
      service.from('commercial_proposal_versions').select('version').eq('proposal_id',plan.proposalId).eq('version',1).maybeSingle(),
    ]);
    if(events.error||version.error||!version.data||!events.data?.some(r=>asRow(asRow(r.payload).radarOrigin).fingerprint===origin.fingerprint)||existing.data.opportunity_id!==plan.opportunityId)
      return {ok:false as const,error:'RADAR_PROPOSAL_RECEIPT_RECONCILIATION_REQUIRED'};
    return {ok:true as const,state:'PRIVATE_DRAFT_ALREADY_RECORDED',proposalId:plan.proposalId,opportunityId:plan.opportunityId,status:existing.data.status,writesPerformed:false};
  }
  const result=await createCommercialProposal({...plan.proposal,opportunityId:plan.opportunityId},actorId,{id:plan.proposalId,proposalNumber:plan.proposalNumber,provenance:origin},service);
  if(!result.ok)return {...result,stage:'PROPOSAL',mayHavePersisted:true};
  return {ok:true as const,state:'PRIVATE_DRAFT_RECORDED',proposalId:plan.proposalId,opportunityId:plan.opportunityId,writesPerformed:true,contactSent:false,priceApproved:false,receivedRevenue:false};
}

/** Existing weekly scanner: at most one source-bound private draft; no extra
 * scheduler, external requests, provider calls or contact. */
export async function runBoundedCommercialRadarDraft(runId:string,actorId:string,service:CommercialDb=createServiceSupabaseClient()){
  const report=await service.from('prospect_opportunity_reports').select('id,payload').eq('run_id',runId).maybeSingle();
  if(report.error||!report.data)return {ok:false as const,state:'RADAR_REPORT_UNAVAILABLE',writesPerformed:false};
  const raw=asRow(report.data.payload).externalNeeds;
  const candidates=(Array.isArray(raw)?raw.map(asRow):[]).flatMap(need=>{
    const q=qualifyExternalDemand(need),fit=compareExternalNeed(text(need.title)+' '+text(need.demand));
    if(q.state!=='PRIMARY_NOTICE_REVIEW_REQUIRED'||fit.disposition!=='CATALOG_FIT_TO_VALIDATE')return [];
    const offer=fit.existing.find(o=>o.status==='canonical_public');
    return offer?[{sourceUrl:text(need.sourceUrl),offerId:offer.id,dueDate:q.dueDate??''}]:[];
  }).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.sourceUrl.localeCompare(b.sourceUrl));
  if(!candidates.length)return {ok:true as const,state:'NO_DRAFT_READY_PRIMARY_DEMAND',writesPerformed:false};
  const mode=await service.from('sfi_continuity_state').select('mode').eq('id','institution').maybeSingle();
  if(mode.error||mode.data?.mode!=='NORMAL')return {ok:false as const,state:'COMMERCIAL_DRAFT_AUTHORITY_DEFERRED',writesPerformed:false};
  const memberships=await service.from('sfi_tenant_members').select('tenant_id').eq('user_id',actorId).eq('status','ACTIVE').in('role',['OWNER','ADMIN','OPERATOR']).limit(50);
  if(memberships.error)return {ok:false as const,state:'COMMERCIAL_PROJECT_ACCESS_UNAVAILABLE',writesPerformed:false};
  const tenantIds=[...new Set((memberships.data??[]).map(r=>String(r.tenant_id)))];
  if(!tenantIds.length)return {ok:false as const,state:'COMMERCIAL_PROJECT_MEMBERSHIP_REQUIRED',writesPerformed:false};
  const projects=await service.from('sfi_projects').select('id,attractor_ref').in('tenant_id',tenantIds).eq('project_key','sfi-institution').eq('status','ACTIVE').limit(2);
  const eligible=(projects.data??[]).filter(p=>asRow(p.attractor_ref).id==='SFI-INSTITUTIONAL-ATTRACTOR-001');
  if(projects.error||eligible.length!==1||projects.data?.length!==1)return {ok:false as const,state:'COMMERCIAL_EXACT_INSTITUTIONAL_PROJECT_REQUIRED',writesPerformed:false};
  const selected=candidates[0],input={projectId:String(eligible[0].id),reportId:String(report.data.id),sourceUrl:selected.sourceUrl,offerId:selected.offerId};
  const prepared=await operateCommercialRadarDraft({...input,mode:'prepare'},actorId,service);
  if(!prepared.ok||!('plan' in prepared)||!prepared.plan)return {ok:false as const,state:'COMMERCIAL_DRAFT_PREPARATION_BLOCKED',error:'error' in prepared?prepared.error:'EXACT_PLAN_REQUIRED',writesPerformed:false};
  return operateCommercialRadarDraft({...input,mode:'persist',expectedFingerprint:prepared.plan.origin.fingerprint},actorId,service);
}
