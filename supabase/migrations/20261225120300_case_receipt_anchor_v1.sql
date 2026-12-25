-- Record observed public third-party commitment; no automatic publication.
create or replace function public.sfi_record_case_receipt_anchor_v1(p_case uuid,p_actor uuid,p_receipt uuid,p_hash text,p_record text,p_doi text,p_record_created_at text,p_file_sha256 text)
returns jsonb language plpgsql security definer set search_path=public,extensions,auth as $$
declare c sfi_cases%rowtype; r sfi_case_audit_events%rowtype; rid uuid:=gen_random_uuid(); stamp text; at_time timestamptz; h text; packet jsonb;
begin
 select * into c from sfi_cases where id=p_case and deleted_at is null for update;
 if not found then raise exception 'SFI_CASE_NOT_FOUND'; end if;
 if not exists(select 1 from sfi_tenant_members where tenant_id=c.tenant_id and user_id=p_actor and status='ACTIVE' and role in ('OWNER','ADMIN','AUDITOR')) then raise exception 'SFI_ANCHOR_FORBIDDEN'; end if;
 select * into r from sfi_case_audit_events where id=p_receipt and case_id=p_case and tenant_id=c.tenant_id and action in ('CASE_ACTION_DECISION_SIGNED','CASE_EVIDENCE_REMOVAL_DECIDED','CASE_SOURCE_BYTES_VERIFIED');
 if not found or r.context->>'receiptHash' is distinct from p_hash then raise exception 'SFI_ANCHOR_RECEIPT_MISMATCH'; end if;
 if coalesce(p_hash,'') !~ '^[a-f0-9]{64}$' or coalesce(p_file_sha256,'') !~ '^[a-f0-9]{64}$' or coalesce(p_record,'') !~ '^[0-9]{1,18}$' or p_doi is distinct from '10.5281/zenodo.'||p_record or p_record_created_at is null or (p_record_created_at::timestamptz)<r.created_at then raise exception 'SFI_ANCHOR_RECORD_INVALID'; end if;
 at_time:=clock_timestamp(); stamp:=to_char(at_time at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
 h:=encode(digest(convert_to(concat_ws(chr(10),p_receipt::text,p_hash,p_record,p_doi,p_record_created_at,p_file_sha256,stamp,p_actor::text,rid::text),'UTF8'),'sha256'),'hex');
 packet:=jsonb_build_object('contract','SFI-CASE-RECEIPT-ANCHOR-1.0','receiptId',p_receipt,'receiptHash',p_hash,'recordId',p_record,'doi',p_doi,'recordCreatedAt',p_record_created_at,'fileSha256',p_file_sha256,'verifiedAt',stamp,'actorId',p_actor,'anchorId',rid,'anchorHash',h,'boundary','PUBLIC_RECORD_FILE_OBSERVED_NOT_INDEPENDENT_SIGNATURE_OR_IMMUTABILITY_GUARANTEE');
 insert into sfi_case_audit_events(id,case_id,tenant_id,actor_id,action,context,created_at) values(rid,p_case,c.tenant_id,p_actor,'CASE_RECEIPT_ANCHOR_OBSERVED',packet,at_time);
 update sfi_cases set updated_at=clock_timestamp() where id=p_case;
 return packet;
end $$;
revoke all on function public.sfi_record_case_receipt_anchor_v1(uuid,uuid,uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.sfi_record_case_receipt_anchor_v1(uuid,uuid,uuid,text,text,text,text,text) to service_role;
create or replace function public.sfi_receipt_anchor_immutable_v1() returns trigger language plpgsql set search_path=public as $$
begin
 if old.action='CASE_RECEIPT_ANCHOR_OBSERVED' then raise exception 'SFI_ANCHOR_IMMUTABLE'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger sfi_receipt_anchor_immutable before update or delete on sfi_case_audit_events for each row execute function public.sfi_receipt_anchor_immutable_v1();
create policy sfi_case_anchor_server_only on sfi_case_audit_events as restrictive for insert to authenticated with check(action<>'CASE_RECEIPT_ANCHOR_OBSERVED');
