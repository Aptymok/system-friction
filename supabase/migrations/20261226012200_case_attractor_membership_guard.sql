-- Physical integrity for the existing project/attractor ownership model.
-- The founder's existing cases have been administratively assigned with separate audit receipts.
-- Preserve tombstoned cases, status, evidence, and closure history; no data rewrite here.
alter table public.sfi_projects add constraint sfi_projects_attractor_required
  check (attractor_ref is not null and coalesce(btrim(attractor_ref->>'id'),'') <> '') not valid;
alter table public.sfi_projects validate constraint sfi_projects_attractor_required;
alter table public.sfi_projects add constraint sfi_projects_id_tenant_unique unique (id,tenant_id);
alter table public.sfi_cases add constraint sfi_cases_live_project_required
  check (deleted_at is not null or project_id is not null) not valid;
alter table public.sfi_cases validate constraint sfi_cases_live_project_required;
alter table public.sfi_cases add constraint sfi_cases_project_tenant_fk
  foreign key (project_id,tenant_id) references public.sfi_projects(id,tenant_id) on delete restrict not valid;
alter table public.sfi_cases validate constraint sfi_cases_project_tenant_fk;

create or replace function public.sfi_guard_project_attractor_membership()
returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if tg_op='UPDATE' and new.attractor_ref is distinct from old.attractor_ref then
    raise exception 'SFI_PROJECT_ATTRACTOR_REASSIGNMENT_REQUIRES_GOVERNED_HISTORY';
  end if;
  if tg_op='INSERT' and current_user in ('anon','authenticated') and
    coalesce(new.attractor_ref->>'id','') <> 'ATTRACTOR:'||new.project_key then
    raise exception 'SFI_PROJECT_ATTRACTOR_DECLARATION_REQUIRED';
  end if;
  return new;
end $$;
create trigger sfi_guard_project_attractor_membership_trg
before insert or update of attractor_ref on public.sfi_projects
for each row execute function public.sfi_guard_project_attractor_membership();

create or replace function public.sfi_guard_case_project_membership()
returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if tg_op='UPDATE' and new.project_id is distinct from old.project_id and current_user in ('anon','authenticated') then
    raise exception 'SFI_CASE_PROJECT_REASSIGNMENT_REQUIRES_GOVERNED_HISTORY';
  end if;
  if new.deleted_at is null and (tg_op='INSERT' or new.project_id is distinct from old.project_id or new.tenant_id is distinct from old.tenant_id) then
    if not exists(select 1 from public.sfi_projects p where p.id=new.project_id and p.tenant_id=new.tenant_id and p.status='ACTIVE' and coalesce(btrim(p.attractor_ref->>'id'),'')<>'') then
      raise exception 'SFI_CASE_ATTRACTOR_PROJECT_REQUIRED';
    end if;
  end if;
  return new;
end $$;
create trigger sfi_guard_case_project_membership_trg
before insert or update of project_id,tenant_id on public.sfi_cases
for each row execute function public.sfi_guard_case_project_membership();
