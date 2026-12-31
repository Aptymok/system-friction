-- Primary-only refresh families. Never replicate bearer credentials to continuity.
alter table public.sfi_oauth_authorization_codes add column if not exists resource text;
create table public.sfi_oauth_refresh_grants (
 id uuid primary key default gen_random_uuid(),
 authorization_code_id uuid not null unique references public.sfi_oauth_authorization_codes(id),
 client_id text not null, subject_id uuid not null, actor_id text not null,
 label text, role text not null, tenant_id text not null, resource text not null,
 scopes text[] not null, token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
 spent_hashes text[] not null default '{}',
 issued_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default (clock_timestamp() + interval '7 days'),
 rotated_at timestamptz, revoked_at timestamptz
);
alter table public.sfi_oauth_refresh_grants enable row level security;
revoke all on public.sfi_oauth_refresh_grants from public, anon, authenticated;
grant select, insert, update on public.sfi_oauth_refresh_grants to service_role;

-- Consume the code and create the grant in one transaction. It must have been
-- verified for client, redirect, PKCE and resource by the token endpoint.
create function public.sfi_oauth_issue_refresh(p_code_id uuid, p_client_id text, p_id uuid, p_hash text, p_resource text)
returns boolean language plpgsql security invoker set search_path = public, pg_temp as $$
declare c public.sfi_oauth_authorization_codes%rowtype;
begin
 update public.sfi_oauth_authorization_codes set consumed_at = clock_timestamp()
 where id=p_code_id and client_id=p_client_id and consumed_at is null
 and expires_at>clock_timestamp() and resource is not null
 and (resource=p_resource or p_resource in (resource||'/api/mcp/authenticated',resource||'/api/mcp/studio'))
 returning * into c;
 if not found then return false; end if;
 insert into public.sfi_oauth_refresh_grants(id,authorization_code_id,client_id,subject_id,actor_id,label,role,tenant_id,resource,scopes,token_hash)
 values(p_id,c.id,c.client_id,c.subject_id,c.actor_id,c.label,c.role,c.tenant_id,p_resource,c.scopes,p_hash);
 return true;
end; $$;

-- Row lock serializes rotations. Replay of any previously valid refresh token
-- revokes the family; arbitrary guesses neither rotate nor revoke it.
create function public.sfi_oauth_rotate_refresh(p_id uuid,p_client_id text,p_hash text,p_new_hash text,p_scopes text[],p_resource text)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare g public.sfi_oauth_refresh_grants%rowtype;
begin
 select * into g from public.sfi_oauth_refresh_grants where id=p_id and client_id=p_client_id for update;
 if not found or g.revoked_at is not null or g.expires_at<=clock_timestamp() then return 'invalid'; end if;
 if p_hash=any(g.spent_hashes) then
  update public.sfi_oauth_refresh_grants set revoked_at=clock_timestamp() where id=g.id;
  return 'replay';
 end if;
 if g.token_hash<>p_hash or g.resource<>p_resource or p_new_hash=p_hash
 or p_new_hash=any(g.spent_hashes) or cardinality(p_scopes)=0 or not p_scopes<@g.scopes then return 'invalid'; end if;
 -- Limit growth and lifetime, even if a client asks for needless rapid rotations.
 if cardinality(g.spent_hashes)>=256 then
  update public.sfi_oauth_refresh_grants set revoked_at=clock_timestamp() where id=g.id;
  return 'expired';
 end if;
 update public.sfi_oauth_refresh_grants set token_hash=p_new_hash,spent_hashes=array_append(g.spent_hashes,p_hash),scopes=p_scopes,rotated_at=clock_timestamp() where id=g.id;
 return 'rotated';
end; $$;

create function public.sfi_oauth_revoke_refresh(p_id uuid,p_client_id text,p_hash text)
returns void language sql security invoker set search_path=public,pg_temp as $$
 update public.sfi_oauth_refresh_grants set revoked_at=coalesce(revoked_at,clock_timestamp())
 where id=p_id and client_id=p_client_id and (token_hash=p_hash or p_hash=any(spent_hashes));
$$;
revoke all on function public.sfi_oauth_issue_refresh(uuid,text,uuid,text,text), public.sfi_oauth_rotate_refresh(uuid,text,text,text,text[],text), public.sfi_oauth_revoke_refresh(uuid,text,text) from public,anon,authenticated;
grant execute on function public.sfi_oauth_issue_refresh(uuid,text,uuid,text,text), public.sfi_oauth_rotate_refresh(uuid,text,text,text,text[],text), public.sfi_oauth_revoke_refresh(uuid,text,text) to service_role;
