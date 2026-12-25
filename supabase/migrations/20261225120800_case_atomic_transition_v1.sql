-- Existing case owner and ledger. Revision detects concurrent changes to any
-- child used by the reconstruction. No backfill of historical source dates.
alter table public.sfi_cases add column if not exists closure_revision bigint not null default 0;
create or replace function public.sfi_case_revision_bump_v1() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op='DELETE' then
   update sfi_cases set closure_revision=closure_revision+1 where id=old.case_id;
   return old;
 end if;
 update sfi_cases set closure_revision=closure_revision+1 where id=new.case_id;
 if tg_op='UPDATE' and old.case_id<>new.case_id then update sfi_cases set closure_revision=closure_revision+1 where id=old.case_id; end if;
 return new;
end $$;
create trigger sfi_case_revision_objects after insert or update or delete on sfi_case_objects for each row execute function public.sfi_case_revision_bump_v1();
create trigger sfi_case_revision_reports after insert or update or delete on sfi_case_reports for each row execute function public.sfi_case_revision_bump_v1();
create trigger sfi_case_revision_actions after insert or update or delete on sfi_case_action_proposals for each row execute function public.sfi_case_revision_bump_v1();
create trigger sfi_case_revision_decisions after insert or update or delete on sfi_case_action_decisions for each row execute function public.sfi_case_revision_bump_v1();
create trigger sfi_case_revision_audits after insert or update or delete on sfi_case_audit_events for each row execute function public.sfi_case_revision_bump_v1();
-- State changes are routed through the canonical server, never by a browser's
-- table update. Other authorized case metadata is still governed by existing RLS.
create or replace function public.sfi_case_status_authority_v1() returns trigger language plpgsql set search_path=public as $$
begin
 if current_user in ('anon','authenticated') and (new.status is distinct from old.status or new.closed_at is distinct from old.closed_at or new.closure_revision is distinct from old.closure_revision) then raise exception 'SFI_CASE_TRANSITION_FORBIDDEN'; end if;
 return new;
end $$;
create trigger sfi_case_status_authority before update on sfi_cases for each row execute function public.sfi_case_status_authority_v1();
create or replace function public.sfi_transition_case_atomic_v1(p_case uuid,p_actor uuid,p_expected_revision bigint,p_from text,p_to text,p_closure jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions,auth as $$
declare c sfi_cases%rowtype; authority text; mode text; updated sfi_cases%rowtype; stamp timestamptz;
begin
 select * into c from sfi_cases where id=p_case and deleted_at is null for update;
 if not found then raise exception 'SFI_CASE_NOT_FOUND'; end if;
 select role into authority from sfi_tenant_members where tenant_id=c.tenant_id and user_id=p_actor and status='ACTIVE' and role in ('OWNER','ADMIN','OPERATOR');
 if authority is null then raise exception 'SFI_CASE_TRANSITION_FORBIDDEN'; end if;
 if c.status is distinct from p_from or c.closure_revision is distinct from p_expected_revision then raise exception 'SFI_CASE_TRANSITION_CONFLICT'; end if;
 if not(case p_from
  when 'DRAFT' then p_to in ('OPEN','REJECTED')
  when 'OPEN' then p_to in ('OBSERVING','ANALYZING','CLOSED','REJECTED')
  when 'OBSERVING' then p_to in ('ANALYZING','AWAITING_GOVERNANCE','CLOSED','REJECTED')
  when 'ANALYZING' then p_to in ('OBSERVING','AWAITING_GOVERNANCE','INTERVENING','CLOSED','REJECTED')
  when 'AWAITING_GOVERNANCE' then p_to in ('ANALYZING','INTERVENING','CLOSED','REJECTED')
  when 'INTERVENING' then p_to in ('AWAITING_RETURN','ANALYZING')
  when 'AWAITING_RETURN' then p_to in ('ANALYZING','OBSERVING','CLOSED')
  when 'AWAITING_USER_CLOSE' then p_to in ('ANALYZING','CLOSED')
  else false end) then raise exception 'SFI_CASE_TRANSITION_FORBIDDEN'; end if;
 if p_to='CLOSED' then
  mode:=p_closure->>'mode';
  if mode is null or mode not in ('ADMINISTRATIVE','INCONCLUSIVE','CERTIFIED') or coalesce(length(trim(p_closure->>'reason')),0)=0 or jsonb_typeof(p_closure->'gaps') is distinct from 'array' then raise exception 'SFI_CASE_CLOSURE_CONTRACT_REQUIRED'; end if;
  if mode in ('CERTIFIED','INCONCLUSIVE') then
   if authority not in ('OWNER','ADMIN') then raise exception 'SFI_CASE_CLOSURE_AUTHORITY_FORBIDDEN'; end if;
   if coalesce(p_closure->>'inputHash','') !~ '^[a-f0-9]{64}$' or not exists(select 1 from sfi_case_reports r where r.case_id=p_case and r.tenant_id=c.tenant_id and r.id::text=p_closure#>>'{reportRef,id}' and r.report_payload#>>'{reconstruction,inputHash}'=p_closure->>'inputHash') then raise exception 'SFI_CASE_CLOSURE_REPORT_REQUIRED'; end if;
   if mode='CERTIFIED' and jsonb_array_length(p_closure->'gaps')<>0 then raise exception 'SFI_CASE_CLOSURE_BLOCKED'; end if;
   if mode='INCONCLUSIVE' and jsonb_array_length(p_closure->'gaps')=0 then raise exception 'SFI_CASE_CLOSURE_GAPS_REQUIRED'; end if;
  end if;
 elsif p_closure is not null then raise exception 'SFI_CASE_CLOSURE_INVALID'; end if;
 stamp:=clock_timestamp();
 update sfi_cases set status=p_to,closed_at=case when p_to in ('CLOSED','REJECTED') then stamp else null end,closure_revision=closure_revision+1 where id=p_case returning * into updated;
 insert into sfi_case_audit_events(case_id,tenant_id,actor_id,action,before_state,after_state,context,created_at) values(p_case,c.tenant_id,p_actor,'CASE_STATUS_CHANGED',jsonb_build_object('status',p_from,'revision',p_expected_revision),jsonb_build_object('status',p_to,'closure',p_closure),jsonb_build_object('contract','SFI-CASE-ATOMIC-TRANSITION-1.0'),stamp);
 return to_jsonb(updated);
end $$;
revoke all on function public.sfi_transition_case_atomic_v1(uuid,uuid,bigint,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.sfi_transition_case_atomic_v1(uuid,uuid,bigint,text,text,jsonb) to service_role;
-- A direct authorized metadata update also invalidates a previously prepared
-- reconstruction. Run after the status-authority trigger so the client cannot
-- supply its own revision while ordinary metadata updates remain possible.
create or replace function public.sfi_case_metadata_revision_v1() returns trigger language plpgsql set search_path=public as $$
begin
 if (to_jsonb(new)-'updated_at'-'closure_revision') is distinct from (to_jsonb(old)-'updated_at'-'closure_revision') then
  new.closure_revision:=greatest(new.closure_revision,old.closure_revision+1);
 end if;
 return new;
end $$;
create trigger z_sfi_case_metadata_revision before update on sfi_cases for each row execute function public.sfi_case_metadata_revision_v1();

-- Serialize admission with the exact parent row used by closure, not merely
-- an AFTER revision bump. A delayed writer sees terminal status under lock.
create or replace function public.sfi_case_child_admission_v1() returns trigger language plpgsql security definer set search_path=public as $$
declare c sfi_cases%rowtype; v jsonb; existing jsonb;
begin
 v:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 if tg_op='UPDATE' then
  existing:=to_jsonb(old);
  if v->>'case_id' is distinct from existing->>'case_id' or v->>'tenant_id' is distinct from existing->>'tenant_id' then raise exception 'SFI_CASE_CHILD_IDENTITY_IMMUTABLE'; end if;
 end if;
 select * into c from sfi_cases where id=(v->>'case_id')::uuid and deleted_at is null for update;
 if not found or c.tenant_id::text is distinct from v->>'tenant_id' then raise exception 'SFI_CASE_CHILD_SCOPE_INVALID'; end if;
 -- Governed removal is independently receipt-gated by the evidence
 -- mutation trigger, including after closure. Appending a report after
 -- CLOSED is allowed; no other terminal-case child writes are permitted.
 if c.status in ('CLOSED','REJECTED') then
  if not (tg_table_name='sfi_case_objects' and tg_op='DELETE' and v->>'object_kind'='EVIDENCE')
    and not(c.status='CLOSED' and (tg_table_name='sfi_case_reports' or (tg_table_name='sfi_case_objects' and v->>'object_kind'='REPORT')) and tg_op='INSERT')
  then raise exception 'SFI_CASE_CHILD_TERMINAL_FORBIDDEN:%',c.status; end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger sfi_case_child_admission_objects before insert or update or delete on sfi_case_objects for each row execute function public.sfi_case_child_admission_v1();
create trigger sfi_case_child_admission_reports before insert or update or delete on sfi_case_reports for each row execute function public.sfi_case_child_admission_v1();
create trigger sfi_case_child_admission_actions before insert or update or delete on sfi_case_action_proposals for each row execute function public.sfi_case_child_admission_v1();
create trigger sfi_case_child_admission_decisions before insert or update or delete on sfi_case_action_decisions for each row execute function public.sfi_case_child_admission_v1();

-- The actual governed event, proposal state, and audit events commit together.
-- Server validates the stored approval signature against configured trust;
-- database independently checks identity, state, linkage and exact time.
create or replace function public.sfi_record_case_action_event_v1(p_case uuid,p_proposal uuid,p_actor uuid,p_kind text,p_observed timestamptz,p_details jsonb,p_evidence jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions,auth as $$
declare c sfi_cases%rowtype; p sfi_case_action_proposals%rowtype; d sfi_case_action_decisions%rowtype; intervention sfi_case_objects%rowtype; inserted sfi_case_objects%rowtype; updated sfi_case_action_proposals%rowtype; ref jsonb; rec_refs jsonb:='[]'; evidence_refs jsonb:='[]'; payload jsonb; v_ref_id text; v_status text; v_audit text; stamp timestamptz:=clock_timestamp(); h text;
begin
 select * into c from sfi_cases where id=p_case and deleted_at is null for update;
 if not found or c.status in ('CLOSED','REJECTED') then raise exception 'SFI_CASE_ACTION_FORBIDDEN'; end if;
 if not exists(select 1 from sfi_tenant_members where tenant_id=c.tenant_id and user_id=p_actor and status='ACTIVE' and role in ('OWNER','ADMIN','OPERATOR')) then raise exception 'SFI_TENANT_WRITE_FORBIDDEN'; end if;
 select * into p from sfi_case_action_proposals where id=p_proposal and case_id=p_case and tenant_id=c.tenant_id for update;
 if not found or p_observed is null or p_observed>clock_timestamp() or jsonb_typeof(p_details) is distinct from 'object' then raise exception 'SFI_CASE_ACTION_EVENT_INVALID'; end if;
 select * into d from sfi_case_action_decisions where case_id=p_case and tenant_id=c.tenant_id and proposal_id=p_proposal and decision='APPROVE';
 if not found or not exists(select 1 from sfi_case_audit_events a where a.id=d.id and a.case_id=p_case and a.tenant_id=c.tenant_id and a.action='CASE_ACTION_DECISION_SIGNED') then raise exception 'SFI_CASE_ACTION_SIGNED_APPROVAL_REQUIRED'; end if;
 if p_kind='INTERVENTION' then
  if p.status<>'APPROVED' or p_observed<d.created_at or p_observed not between (p.action_payload#>>'{details,validFrom}')::timestamptz and (p.action_payload#>>'{details,validUntil}')::timestamptz or p.action_payload#>>'{details,validFrom}' is null or p.action_payload#>>'{details,validUntil}' is null then raise exception 'SFI_CASE_ACTION_EVENT_CONFLICT'; end if;
  v_ref_id:='case-intervention:'||p_proposal::text; v_status:='EXECUTED'; v_audit:='CASE_INTERVENTION_RECORDED';
  payload:=jsonb_build_object('contract','SFI-CASE-ACTION-1.0','proposalId',p_proposal,'recommendationRef',p.recommendation_ref,'approved',true,'action',p.action_payload,'executionDetails',p_details,'platformPerformedExternalAction',false);
 elsif p_kind='RETURN' then
  if p.status<>'EXECUTED' or coalesce(length(trim(p_details->>'outcome')),0)=0 or jsonb_typeof(p_details->'measurements') is distinct from 'object' or jsonb_typeof(p_evidence) is distinct from 'array' then raise exception 'SFI_CASE_ACTION_EVENT_CONFLICT'; end if;
  select o.* into intervention from sfi_case_objects o where o.case_id=p_case and o.tenant_id=c.tenant_id and o.object_kind='INTERVENTION' and o.canonical_ref=p.intervention_ref and o.payload->>'proposalId'=p_proposal::text;
  if not found or intervention.observed_at is null or p_observed<intervention.observed_at then raise exception 'SFI_CASE_RETURN_TIME_INVALID'; end if;
  if jsonb_array_length(p_evidence)<1 or jsonb_array_length(p_evidence)>100 or exists(select 1 from jsonb_array_elements(p_evidence) x where coalesce(x->>'version','')='' or coalesce(x->>'hash','')='' or not exists(select 1 from sfi_case_objects e where e.case_id=p_case and e.tenant_id=c.tenant_id and e.object_kind='EVIDENCE' and e.epistemic_role='EVIDENCE' and e.canonical_ref->>'id'=x->>'id' and e.canonical_ref->>'version'=x->>'version' and e.canonical_ref->>'hash'=x->>'hash')) then raise exception 'SFI_CASE_RETURN_EVIDENCE_REQUIRED'; end if;
  v_ref_id:='case-return:'||p_proposal::text; v_status:='RETURN_RECORDED'; v_audit:='CASE_RETURN_RECORDED';
  rec_refs:=jsonb_build_array(p.intervention_ref); evidence_refs:=p_evidence;
  payload:=jsonb_build_object('contract','SFI-CASE-ACTION-1.0','proposalId',p_proposal,'interventionRef',p.intervention_ref,'outcome',trim(p_details->>'outcome'),'measurements',p_details->'measurements','causalEffectClaimed',false);
 else raise exception 'SFI_CASE_ACTION_EVENT_INVALID'; end if;
 -- This digest covers canonical database JSON, including exact observed time.
 h:=encode(digest(convert_to(jsonb_build_object('caseId',p_case,'kind',p_kind,'epistemicRole','RECORD','refId',v_ref_id,'sourceRefs','[]'::jsonb,'recordRefs',rec_refs,'evidenceRefs',evidence_refs,'payload',payload,'observedAt',p_observed)::text,'UTF8'),'sha256'),'hex');
 ref:=jsonb_build_object('id',v_ref_id,'version','1.0','hash',h);
 insert into sfi_case_objects(case_id,owner_id,tenant_id,object_kind,epistemic_role,canonical_ref,source_refs,record_refs,evidence_refs,payload,observed_at) values(p_case,c.owner_id,c.tenant_id,p_kind,'RECORD',ref,'[]',rec_refs,evidence_refs,payload,p_observed) returning * into inserted;
 update sfi_case_action_proposals set status=v_status,intervention_ref=case when p_kind='INTERVENTION' then ref else p.intervention_ref end,return_ref=case when p_kind='RETURN' then ref else p.return_ref end where id=p_proposal and status=p.status returning * into updated;
 if not found then raise exception 'SFI_CASE_ACTION_EVENT_CONFLICT'; end if;
 insert into sfi_case_audit_events(case_id,tenant_id,actor_id,action,after_state,context,created_at) values
 (p_case,c.tenant_id,p_actor,'CASE_OBJECT_RECORDED',jsonb_build_object('kind',p_kind,'epistemicRole','RECORD','canonicalRef',ref),jsonb_build_object('contract','SFI-CASE-ACTION-EVENT-1.0'),stamp),
 (p_case,c.tenant_id,p_actor,v_audit,jsonb_build_object('proposalId',p_proposal,'canonicalRef',ref,'interventionRef',updated.intervention_ref,'returnRef',updated.return_ref,'causalEffectClaimed',false,'platformPerformedExternalAction',false),jsonb_build_object('contract','SFI-CASE-ACTION-EVENT-1.0'),stamp);
 return jsonb_build_object('proposal',to_jsonb(updated),'event',to_jsonb(inserted));
end $$;
revoke all on function public.sfi_record_case_action_event_v1(uuid,uuid,uuid,text,timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.sfi_record_case_action_event_v1(uuid,uuid,uuid,text,timestamptz,jsonb,jsonb) to service_role;

-- REPORT payload, exact canonical hash pointer and audit commit together.
-- A closed case may append reports; a rejected one may not create records.
create or replace function public.sfi_record_case_report_v1(p_case uuid,p_actor uuid,p_expected_revision bigint,p_report jsonb,p_hash text)
returns jsonb language plpgsql security definer set search_path=public,extensions,auth as $$
declare c sfi_cases%rowtype; rid uuid; ref jsonb; stamp timestamptz:=clock_timestamp();
begin
 select * into c from sfi_cases where id=p_case and deleted_at is null for update;
 if not found or c.status='REJECTED' then raise exception 'SFI_CASE_REPORT_FORBIDDEN'; end if;
 if not exists(select 1 from sfi_tenant_members where tenant_id=c.tenant_id and user_id=p_actor and status='ACTIVE' and role in ('OWNER','ADMIN','OPERATOR')) then raise exception 'SFI_CASE_REPORT_FORBIDDEN'; end if;
 if c.closure_revision is distinct from p_expected_revision then raise exception 'SFI_CASE_REPORT_REVISION_CONFLICT'; end if;
 if p_report->>'caseId' is distinct from p_case::text or p_report->>'contract' is distinct from 'SFI-REPORT-1.0' or p_report->'executionAuthority' is distinct from 'false'::jsonb or coalesce(p_hash,'') !~ '^[a-f0-9]{64}$' or coalesce(p_report->>'version','')='' or jsonb_typeof(p_report->'deliveryFormats') is distinct from 'array' then raise exception 'SFI_CASE_REPORT_CONTRACT_INVALID'; end if;
 rid:=(p_report->>'id')::uuid;
 ref:=jsonb_build_object('id',rid,'version',p_report->>'version','hash',p_hash);
 insert into sfi_case_reports(id,case_id,owner_id,tenant_id,report_contract,version,report_payload,execution_authority,generated_at) values(rid,p_case,c.owner_id,c.tenant_id,p_report->>'contract',p_report->>'version',p_report,false,(p_report->>'generatedAt')::timestamptz);
 insert into sfi_case_objects(case_id,owner_id,tenant_id,object_kind,epistemic_role,canonical_ref,payload) values(p_case,c.owner_id,c.tenant_id,'REPORT','RECORD',ref,jsonb_build_object('reportContract',p_report->>'contract','deliveryFormats',p_report->'deliveryFormats','executionAuthority',false));
 insert into sfi_case_audit_events(case_id,tenant_id,actor_id,action,after_state,context,created_at) values
 (p_case,c.tenant_id,p_actor,'CASE_OBJECT_RECORDED',jsonb_build_object('kind','REPORT','epistemicRole','RECORD','canonicalRef',ref),jsonb_build_object('contract','SFI-CASE-REPORT-ATOMIC-1.0'),stamp),
 (p_case,c.tenant_id,p_actor,'CASE_REPORT_GENERATED',jsonb_build_object('reportId',rid,'canonicalRef',ref,'executionAuthority',false),jsonb_build_object('contract','SFI-CASE-REPORT-ATOMIC-1.0'),stamp);
 return jsonb_build_object('reportId',rid,'canonicalRef',ref);
end $$;
revoke all on function public.sfi_record_case_report_v1(uuid,uuid,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.sfi_record_case_report_v1(uuid,uuid,bigint,jsonb,text) to service_role;
