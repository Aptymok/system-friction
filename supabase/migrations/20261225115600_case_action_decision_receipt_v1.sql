-- Existing proposal/decision/ledger owners. A signed context and its decision
-- are validated and committed in one transaction; never update then compensate.
create or replace function public.sfi_case_action_decision_context_v1(p_case uuid,p_proposal uuid,p_actor uuid)
returns jsonb language plpgsql security definer set search_path=public,extensions,auth as $$
declare c sfi_cases%rowtype; p sfi_case_action_proposals%rowtype; authority text; refs jsonb; n integer; previous jsonb;
begin
 select * into c from sfi_cases where id=p_case and deleted_at is null for update;
 if not found then raise exception 'SFI_CASE_NOT_FOUND'; end if;
 select role into authority from sfi_tenant_members where tenant_id=c.tenant_id and user_id=p_actor and status='ACTIVE' and role in ('OWNER','ADMIN');
 if authority is null then raise exception 'SFI_CASE_ACTION_AUTHORITY_REQUIRED'; end if;
 select * into p from sfi_case_action_proposals where id=p_proposal and case_id=p_case and tenant_id=c.tenant_id for update;
 if not found or p.status<>'PENDING' then raise exception 'SFI_CASE_ACTION_DECISION_CONFLICT'; end if;
 if p.proposed_by=p_actor then raise exception 'SFI_CASE_ACTION_DISTINCT_APPROVER_REQUIRED'; end if;
 if c.status in ('CLOSED','REJECTED') then raise exception 'SFI_CASE_ACTION_FORBIDDEN'; end if;
 select count(*) into n from sfi_case_objects where case_id=p_case and tenant_id=c.tenant_id;
 if n>2000 then raise exception 'SFI_CASE_ACTION_CONTEXT_TOO_LARGE'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('ref',canonical_ref,'kind',object_kind,'recordedAt',created_at,'rowHash',encode(digest(convert_to(to_jsonb(o)::text,'UTF8'),'sha256'),'hex')) order by id),'[]'::jsonb) into refs from sfi_case_objects o where case_id=p_case and tenant_id=c.tenant_id;
 select jsonb_build_object('id',id,'hash',coalesce(context->>'anchorHash',context->>'receiptHash')) into previous from sfi_case_audit_events where case_id=p_case and tenant_id=c.tenant_id and action in ('CASE_SOURCE_BYTES_VERIFIED','CASE_ACTION_DECISION_SIGNED','CASE_EVIDENCE_REMOVAL_DECIDED','CASE_RECEIPT_ANCHOR_OBSERVED') and coalesce(context->>'anchorHash',context->>'receiptHash') is not null order by created_at desc,id desc limit 1;
 return jsonb_build_object('previousReceipt',previous,'contract','SFI-CASE-ACTION-DECISION-1.0','caseId',p_case,'tenantId',c.tenant_id,'proposalId',p_proposal,'requestedBy',p.proposed_by,'approverId',p_actor,'authorityRole',authority,'proposalCreatedAt',p.created_at,'action',p.action_payload,'recommendationRef',p.recommendation_ref,'risk',p.risk_level,'reversibility',p.reversibility,'contextRefs',refs,'contextBoundary','RECORDED_CASE_CONTEXT_NOT_PROOF_OF_ACTOR_COMPREHENSION');
end $$;
create or replace function public.sfi_decide_case_action_v1(p_case uuid,p_proposal uuid,p_actor uuid,p_signed_utf8 text,p_signature text,p_public_key jsonb,p_key_id text)
returns jsonb language plpgsql security definer set search_path=public,extensions,auth as $$
declare packet jsonb; m jsonb:=p_signed_utf8::jsonb; disposition text:=m->>'decision'; rationale text:=m->>'justification'; rid uuid:=gen_random_uuid(); at_time timestamptz; stamp text; h text; receipt jsonb; updated sfi_case_action_proposals%rowtype;
begin
 packet:=sfi_case_action_decision_context_v1(p_case,p_proposal,p_actor);
 if disposition is null or disposition not in ('APPROVE','REJECT') or coalesce(length(trim(rationale)),0) not between 1 and 4000 or m is distinct from jsonb_build_object('request',packet,'approverId',p_actor,'decision',disposition,'justification',rationale,'keyId',p_key_id) then raise exception 'SFI_CASE_ACTION_SIGNED_CONTEXT_MISMATCH'; end if;
 if coalesce(p_signature,'') !~ '^[A-Za-z0-9_-]{86}$' or coalesce(p_key_id,'') !~ '^[a-f0-9]{64}$' or p_public_key->>'kty' is distinct from 'OKP' or p_public_key->>'crv' is distinct from 'Ed25519' or coalesce(p_public_key->>'x','') !~ '^[A-Za-z0-9_-]{43}$' or p_public_key ? 'd' then raise exception 'SFI_CASE_ACTION_SIGNATURE_INVALID'; end if;
 if disposition='APPROVE' then
  if coalesce(length(trim(packet#>>'{action,details,purpose}')),0)=0
   or coalesce(length(trim(packet#>>'{action,details,hypothesis}')),0)=0
   or coalesce(length(trim(packet#>>'{action,details,contrast}')),0)=0
   or jsonb_typeof(packet#>'{action,details,minimumReturn}') is distinct from 'object'
   or coalesce(length(trim(packet#>>'{action,details,minimumReturn,metric}')),0)=0
   or coalesce(packet#>>'{action,details,minimumReturn,operator}','') not in ('PRESENT','AT_LEAST','AT_MOST')
   or (packet#>>'{action,details,minimumReturn,operator}' in ('AT_LEAST','AT_MOST') and jsonb_typeof(packet#>'{action,details,minimumReturn,threshold}') is distinct from 'number')
   or coalesce(length(trim(packet#>>'{action,details,expectedReturn,metric}')),0)=0
   or jsonb_typeof(packet#>'{action,details,expectedReturn,expected}') is distinct from 'number'
   or coalesce(packet#>>'{action,details,validFrom}','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' or coalesce(packet#>>'{action,details,validUntil}','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$'
   or clock_timestamp() not between (packet#>>'{action,details,validFrom}')::timestamptz and (packet#>>'{action,details,validUntil}')::timestamptz
   or not exists(select 1 from jsonb_array_elements(packet->'contextRefs') r where r->>'kind'='EVIDENCE' and coalesce(r->'ref'->>'hash','')<>'')
  then raise exception 'SFI_CASE_ACTION_ACCEPTANCE_CONTRACT_INCOMPLETE'; end if;
 end if;
 at_time:=clock_timestamp(); stamp:=to_char(at_time at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
 insert into sfi_case_action_decisions(id,proposal_id,case_id,tenant_id,decision,authority_role,decided_by,rationale,created_at) values(rid,p_proposal,p_case,(packet->>'tenantId')::uuid,disposition,packet->>'authorityRole',p_actor,rationale,at_time);
 update sfi_case_action_proposals set status=case when disposition='APPROVE' then 'APPROVED' else 'REJECTED' end where id=p_proposal and case_id=p_case and status='PENDING' returning * into updated;
 if not found then raise exception 'SFI_CASE_ACTION_DECISION_CONFLICT'; end if;
 h:=encode(digest(convert_to(concat_ws(chr(10),p_signed_utf8,p_signature,rid::text,stamp,disposition),'UTF8'),'sha256'),'hex');
 receipt:=jsonb_build_object('contract','SFI-CASE-ACTION-DECISION-1.0','decisionId',rid,'recordedAt',stamp,'receiptHash',h,'signedBytes',p_signed_utf8,'signature',p_signature,'publicKey',p_public_key,'keyId',p_key_id,'externalAnchor','NOT_ESTABLISHED');
 insert into sfi_case_audit_events(id,case_id,tenant_id,actor_id,action,context,created_at) values(rid,p_case,updated.tenant_id,p_actor,'CASE_ACTION_DECISION_SIGNED',receipt,at_time);
 update sfi_cases set updated_at=clock_timestamp() where id=p_case;
 return jsonb_build_object('proposal',to_jsonb(updated),'receipt',receipt);
end $$;
revoke all on function public.sfi_case_action_decision_context_v1(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.sfi_decide_case_action_v1(uuid,uuid,uuid,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.sfi_case_action_decision_context_v1(uuid,uuid,uuid) to service_role;
grant execute on function public.sfi_decide_case_action_v1(uuid,uuid,uuid,text,text,jsonb,text) to service_role;
create or replace function public.sfi_action_decision_immutable_v1() returns trigger language plpgsql set search_path=public as $$
begin
 if tg_table_name='sfi_case_action_decisions' then raise exception 'SFI_CASE_ACTION_DECISION_IMMUTABLE'; end if;
 if to_jsonb(old)->>'action'='CASE_ACTION_DECISION_SIGNED' then raise exception 'SFI_CASE_ACTION_RECEIPT_IMMUTABLE'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger sfi_case_action_decision_immutable before update or delete on sfi_case_action_decisions for each row execute function public.sfi_action_decision_immutable_v1();
create trigger sfi_case_action_receipt_immutable before update or delete on sfi_case_audit_events for each row execute function public.sfi_action_decision_immutable_v1();
create policy sfi_case_action_receipt_server_only on sfi_case_audit_events as restrictive for insert to authenticated with check(action<>'CASE_ACTION_DECISION_SIGNED');

create or replace function public.sfi_guard_action_proposal_identity_v1() returns trigger language plpgsql set search_path=public as $$
begin
 if (to_jsonb(new)-'status'-'intervention_ref'-'return_ref'-'updated_at') is distinct from (to_jsonb(old)-'status'-'intervention_ref'-'return_ref'-'updated_at') then raise exception 'SFI_CASE_ACTION_PROPOSAL_IDENTITY_IMMUTABLE'; end if;
 return new;
end $$;
create trigger sfi_case_action_proposal_identity_immutable before update on sfi_case_action_proposals for each row execute function public.sfi_guard_action_proposal_identity_v1();
