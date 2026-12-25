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
