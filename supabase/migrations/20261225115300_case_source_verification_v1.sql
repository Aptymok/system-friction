-- Existing case audit ledger; no source payload or new persistence owner.
create or replace function public.sfi_verify_case_source_bytes_v1(p_case uuid,p_actor uuid,p_object uuid,p_observed_hash text,p_byte_count integer)
returns jsonb language plpgsql security definer set search_path=public,extensions,auth as $$
declare c sfi_cases%rowtype; o sfi_case_objects%rowtype; rid uuid:=gen_random_uuid(); stamp text; at_time timestamptz; outcome text; packet jsonb; h text;
begin
 select * into c from sfi_cases where id=p_case and deleted_at is null for update;
 if not found then raise exception 'SFI_CASE_NOT_FOUND'; end if;
 if not exists(select 1 from sfi_tenant_members where tenant_id=c.tenant_id and user_id=p_actor and status='ACTIVE' and role in ('OWNER','ADMIN','AUDITOR')) then raise exception 'SFI_SOURCE_AUDITOR_FORBIDDEN'; end if;
 select * into o from sfi_case_objects where id=p_object and case_id=p_case and tenant_id=c.tenant_id and object_kind='SOURCE' and epistemic_role='SOURCE' for share;
 if not found then raise exception 'SFI_SOURCE_NOT_FOUND'; end if;
 -- A semantic or opaque identifier is not a source byte commitment.
 if coalesce(o.canonical_ref->>'hash','') !~ '^[a-f0-9]{64}$' or o.canonical_ref->>'id' is distinct from 'case-source:local-sha256:'||(o.canonical_ref->>'hash') then raise exception 'SFI_SOURCE_BYTE_HASH_NOT_ESTABLISHED'; end if;
 if coalesce(p_observed_hash,'') !~ '^[a-f0-9]{64}$' or p_byte_count is null or p_byte_count not between 1 and 2000000 then raise exception 'SFI_SOURCE_BYTES_INVALID'; end if;
 at_time:=clock_timestamp(); stamp:=to_char(at_time at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
 outcome:=case when p_observed_hash=o.canonical_ref->>'hash' then 'MATCH' else 'MISMATCH' end;
 h:=encode(digest(convert_to(concat_ws(chr(10),rid::text,o.canonical_ref->>'id',coalesce(o.canonical_ref->>'version',''),o.canonical_ref->>'hash',p_actor::text,stamp,p_observed_hash,p_byte_count::text,outcome),'UTF8'),'sha256'),'hex');
 packet:=jsonb_build_object('contract','SFI-CASE-SOURCE-VERIFICATION-1.0','receiptId',rid,'sourceRef',jsonb_build_object('id',o.canonical_ref->>'id','version',o.canonical_ref->>'version','hash',o.canonical_ref->>'hash'),'auditorId',p_actor,'checkedAt',stamp,'observedHash',p_observed_hash,'byteCount',p_byte_count,'result',outcome,'receiptHash',h,'boundary','AUDITOR_SUPPLIED_BYTES_MATCH_RECORDED_DIGEST_NOT_ORIGINAL_SOURCE_TRUTH_OR_EXTERNAL_CUSTODY');
 insert into sfi_case_audit_events(id,case_id,tenant_id,actor_id,action,context,created_at) values(rid,p_case,c.tenant_id,p_actor,'CASE_SOURCE_BYTES_VERIFIED',packet,at_time);
 update sfi_cases set updated_at=clock_timestamp() where id=c.id;
 return packet;
end $$;
revoke all on function public.sfi_verify_case_source_bytes_v1(uuid,uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.sfi_verify_case_source_bytes_v1(uuid,uuid,uuid,text,integer) to service_role;
create or replace function public.sfi_source_verification_immutable_v1() returns trigger language plpgsql set search_path=public as $$
begin
 if old.action='CASE_SOURCE_BYTES_VERIFIED' then raise exception 'SFI_SOURCE_VERIFICATION_IMMUTABLE'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger sfi_source_verification_immutable before update or delete on sfi_case_audit_events for each row execute function public.sfi_source_verification_immutable_v1();
create policy sfi_case_source_verification_server_only on sfi_case_audit_events as restrictive for insert to authenticated with check(action<>'CASE_SOURCE_BYTES_VERIFIED');
