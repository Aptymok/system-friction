-- Bounded removal of the specific CASE evidence copy, not the source,
-- backups, previously exported reports, other cases or institutional evidence.
-- Only the authenticated server's service role may call these RPCs; it verifies
-- Ed25519 against a separately provisioned user-bound public key before decide.
create or replace function public.sfi_request_case_evidence_removal_v1(p_case uuid,p_requester uuid,p_object uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,extensions,auth as $$
declare c sfi_cases%rowtype; o sfi_case_objects%rowtype; rid uuid:=gen_random_uuid(); at_time timestamptz:=clock_timestamp(); packet jsonb;
begin
 select * into c from sfi_cases where id=p_case and deleted_at is null for update;
 if not found then raise exception 'SFI_CASE_NOT_FOUND'; end if;
 if not exists(select 1 from sfi_tenant_members where tenant_id=c.tenant_id and user_id=p_requester and status='ACTIVE' and role in ('OWNER','ADMIN','OPERATOR')) then raise exception 'SFI_REMOVAL_FORBIDDEN'; end if;
 if coalesce(length(trim(p_reason)),0) not between 1 and 1000 then raise exception 'SFI_REMOVAL_REASON_REQUIRED'; end if;
 at_time:=clock_timestamp();
 select * into o from sfi_case_objects where id=p_object and case_id=p_case and tenant_id=c.tenant_id and object_kind='EVIDENCE' and epistemic_role='EVIDENCE' for update;
 if not found then raise exception 'SFI_REMOVAL_EVIDENCE_NOT_FOUND'; end if;
 if coalesce(o.canonical_ref->>'hash','')='' then raise exception 'SFI_REMOVAL_EVIDENCE_HASH_REQUIRED'; end if;
 packet:=jsonb_build_object('contract','SFI-CASE-EVIDENCE-REMOVAL-1.0','scope','CASE_OBJECT_ONLY','requestId',rid,'caseId',p_case,'tenantId',c.tenant_id,'objectId',o.id,'requestedBy',p_requester,'reason',trim(p_reason),'requestedAt',to_char(at_time at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'validUntil',to_char((at_time+interval '24 hours') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'evidenceRecordedAt',to_char(o.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'evidenceRef',jsonb_build_object('id',o.canonical_ref->>'id','version',o.canonical_ref->>'version','hash',o.canonical_ref->>'hash'),'rowDigest',encode(digest(convert_to(to_jsonb(o)::text,'UTF8'),'sha256'),'hex'));
 insert into sfi_case_audit_events(id,case_id,tenant_id,actor_id,action,context,created_at) values(rid,p_case,c.tenant_id,p_requester,'CASE_EVIDENCE_REMOVAL_REQUESTED',packet,at_time);
 update sfi_cases set updated_at=clock_timestamp() where id=p_case;
 return packet;
end $$;

create or replace function public.sfi_decide_case_evidence_removal_v1(p_case uuid,p_approver uuid,p_request uuid,p_signed_utf8 text,p_signature text,p_public_key jsonb,p_key_id text)
returns jsonb language plpgsql security definer set search_path=public,extensions,auth as $$
declare c sfi_cases%rowtype; r sfi_case_audit_events%rowtype; o sfi_case_objects%rowtype; m jsonb; decision text; justification text; disposition text; receipt jsonb; rid uuid:=gen_random_uuid(); stamp text; at_time timestamptz:=clock_timestamp(); receipt_hash text;
begin
 select * into c from sfi_cases where id=p_case and deleted_at is null for update;
 if not found then raise exception 'SFI_CASE_NOT_FOUND'; end if;
 if not exists(select 1 from sfi_tenant_members where tenant_id=c.tenant_id and user_id=p_approver and status='ACTIVE' and role in ('OWNER','ADMIN')) then raise exception 'SFI_REMOVAL_APPROVER_FORBIDDEN'; end if;
 select * into r from sfi_case_audit_events where id=p_request and case_id=p_case and tenant_id=c.tenant_id and action='CASE_EVIDENCE_REMOVAL_REQUESTED';
 if not found then raise exception 'SFI_REMOVAL_REQUEST_NOT_FOUND'; end if;
 if r.actor_id is null or r.actor_id=p_approver then raise exception 'SFI_REMOVAL_DISTINCT_APPROVER_REQUIRED'; end if;
 if exists(select 1 from sfi_case_audit_events where case_id=p_case and action='CASE_EVIDENCE_REMOVAL_DECIDED' and context->>'requestId'=p_request::text) then raise exception 'SFI_REMOVAL_ALREADY_DECIDED'; end if;
 at_time:=clock_timestamp();
 if at_time>(r.context->>'validUntil')::timestamptz then raise exception 'SFI_REMOVAL_REQUEST_EXPIRED'; end if;
 if not exists(select 1 from sfi_tenant_members where tenant_id=c.tenant_id and user_id=r.actor_id and status='ACTIVE' and role in ('OWNER','ADMIN','OPERATOR')) then raise exception 'SFI_REMOVAL_REQUESTER_FORBIDDEN'; end if;
 m:=p_signed_utf8::jsonb; decision:=m->>'decision'; justification:=m->>'justification';
 if decision is null or decision not in ('APPROVE','DENY') or coalesce(length(trim(justification)),0) not between 1 and 1000 or m is distinct from jsonb_build_object('request',r.context,'approverId',p_approver,'decision',decision,'justification',justification,'keyId',p_key_id) then raise exception 'SFI_REMOVAL_SIGNED_CONTEXT_MISMATCH'; end if;
 if coalesce(p_signature,'') !~ '^[A-Za-z0-9_-]{86}$' or coalesce(p_key_id,'') !~ '^[a-f0-9]{64}$' or p_public_key->>'kty' is distinct from 'OKP' or p_public_key->>'crv' is distinct from 'Ed25519' or coalesce(p_public_key->>'x','') !~ '^[A-Za-z0-9_-]{43}$' or p_public_key ? 'd' then raise exception 'SFI_REMOVAL_SIGNATURE_PACKET_INVALID'; end if;
 select * into o from sfi_case_objects where id=(r.context->>'objectId')::uuid and case_id=p_case and tenant_id=c.tenant_id and object_kind='EVIDENCE' for update;
 if decision='APPROVE' and (not found or encode(digest(convert_to(to_jsonb(o)::text,'UTF8'),'sha256'),'hex') is distinct from r.context->>'rowDigest') then raise exception 'SFI_REMOVAL_EVIDENCE_CHANGED'; end if;
 disposition:=case when decision='APPROVE' then 'REMOVED_FROM_CASE' else 'DENIED' end;
 stamp:=to_char(at_time at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
 receipt_hash:=encode(digest(convert_to(p_signed_utf8||chr(10)||p_signature||chr(10)||rid::text||chr(10)||stamp||chr(10)||disposition,'UTF8'),'sha256'),'hex');
 receipt:=jsonb_build_object('contract','SFI-CASE-EVIDENCE-REMOVAL-1.0','receiptId',rid,'requestId',p_request,'scope','CASE_OBJECT_ONLY','disposition',disposition,'recordedAt',stamp,'receiptHash',receipt_hash,'signedBytes',p_signed_utf8,'signature',p_signature,'publicKey',p_public_key,'keyId',p_key_id,'externalAnchor','NOT_ESTABLISHED','otherCopies','NOT_VERIFIED');
 insert into sfi_case_audit_events(id,case_id,tenant_id,actor_id,action,context,created_at) values(rid,p_case,c.tenant_id,p_approver,'CASE_EVIDENCE_REMOVAL_DECIDED',receipt,at_time);
 if decision='APPROVE' then delete from sfi_case_objects where id=o.id and case_id=p_case and tenant_id=c.tenant_id; end if;
 update sfi_cases set updated_at=clock_timestamp() where id=p_case;
 return receipt;
end $$;

-- Keep lifecycle audit rows append-only and prevent silent reinsertion of a
-- retired semantic identity. Administrative database ownership is not an
-- external cryptographic anchor; that is deliberately not claimed.
create or replace function public.sfi_removal_audit_immutable_v1() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if old.action in ('CASE_EVIDENCE_REMOVAL_REQUESTED','CASE_EVIDENCE_REMOVAL_DECIDED') then raise exception 'SFI_REMOVAL_AUDIT_IMMUTABLE'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
drop trigger if exists sfi_removal_audit_immutable on sfi_case_audit_events;
create trigger sfi_removal_audit_immutable before update or delete on sfi_case_audit_events for each row execute function public.sfi_removal_audit_immutable_v1();
create or replace function public.sfi_guard_case_evidence_mutation_v1() returns trigger language plpgsql security definer set search_path=public,extensions as $$
begin
 if old.object_kind='EVIDENCE' then
  if tg_op='UPDATE' then
   if new is distinct from old then raise exception 'SFI_REMOVAL_EVIDENCE_IMMUTABLE'; end if;
  elsif not exists(
   select 1 from sfi_case_audit_events a join sfi_case_audit_events r on r.id::text=a.context->>'requestId' and r.case_id=a.case_id and r.tenant_id=a.tenant_id
   where a.case_id=old.case_id and a.tenant_id=old.tenant_id and a.action='CASE_EVIDENCE_REMOVAL_DECIDED'
   and a.context->>'disposition'='REMOVED_FROM_CASE' and r.context->>'objectId'=old.id::text
   and r.context->>'rowDigest'=encode(digest(convert_to(to_jsonb(old)::text,'UTF8'),'sha256'),'hex')
  ) then raise exception 'SFI_GOVERNED_REMOVAL_REQUIRED';
  end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
drop trigger if exists sfi_guard_case_evidence_mutation on sfi_case_objects;
create trigger sfi_guard_case_evidence_mutation before update or delete on sfi_case_objects for each row execute function public.sfi_guard_case_evidence_mutation_v1();

create or replace function public.sfi_prevent_retired_case_evidence_v1() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.object_kind='EVIDENCE' and exists(select 1 from sfi_case_audit_events a join sfi_case_audit_events r on r.id::text=a.context->>'requestId' and r.case_id=a.case_id where a.case_id=new.case_id and a.action='CASE_EVIDENCE_REMOVAL_DECIDED' and a.context->>'disposition'='REMOVED_FROM_CASE' and r.context->'evidenceRef'->>'id'=new.canonical_ref->>'id') then raise exception 'SFI_REMOVAL_EVIDENCE_RETIRED'; end if;
 return new;
end $$;
drop trigger if exists sfi_prevent_retired_case_evidence on sfi_case_objects;
create trigger sfi_prevent_retired_case_evidence before insert or update on sfi_case_objects for each row execute function public.sfi_prevent_retired_case_evidence_v1();

revoke all on function public.sfi_request_case_evidence_removal_v1(uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.sfi_decide_case_evidence_removal_v1(uuid,uuid,uuid,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.sfi_request_case_evidence_removal_v1(uuid,uuid,uuid,text) to service_role;
grant execute on function public.sfi_decide_case_evidence_removal_v1(uuid,uuid,uuid,text,text,jsonb,text) to service_role;

-- Defense in depth for older deployments that still have a client audit insert policy.
drop policy if exists sfi_case_removal_server_only on sfi_case_audit_events;
create policy sfi_case_removal_server_only on sfi_case_audit_events as restrictive for insert to authenticated
with check (action not in ('CASE_EVIDENCE_REMOVAL_REQUESTED','CASE_EVIDENCE_REMOVAL_DECIDED'));
