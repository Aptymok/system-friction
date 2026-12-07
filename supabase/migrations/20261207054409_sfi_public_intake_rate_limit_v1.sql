create table if not exists public.sfi_public_intake_rate_limit_buckets (
  bucket_key text primary key,
  window_start timestamptz not null,
  used integer not null default 0 check (used >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists sfi_public_intake_rate_limit_buckets_updated_idx
  on public.sfi_public_intake_rate_limit_buckets (updated_at);

alter table public.sfi_public_intake_rate_limit_buckets enable row level security;
revoke all on table public.sfi_public_intake_rate_limit_buckets from public, anon, authenticated;
grant select, insert, update, delete on table public.sfi_public_intake_rate_limit_buckets to service_role;

comment on table public.sfi_public_intake_rate_limit_buckets is
  'Private atomic admission counters for public contact/newsletter intake. Stores only channel-scoped hashes and rolling-window counters, never raw IP addresses or email addresses.';

create or replace function public.sfi_admit_public_intake_request_v1(
  p_channel text,
  p_ip_hash text,
  p_email_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $function$
declare
  v_now timestamptz := transaction_timestamp();
  v_day text;
  v_minute text;
  v_global_key text;
  v_ip_key text;
  v_email_key text;
  v_global integer;
  v_ip integer;
  v_email integer;
begin
  if p_channel is null or p_channel not in ('contact', 'newsletter')
     or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$'
     or p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('admitted', false, 'reason', 'INVALID_ADMISSION_INPUT');
  end if;

  v_day := to_char(v_now at time zone 'UTC', 'YYYYMMDD');
  v_minute := to_char(v_now at time zone 'UTC', 'YYYYMMDDHH24MI');
  v_global_key := 'global:day:' || p_channel || ':' || v_day;
  v_ip_key := 'ip:minute:' || p_channel || ':' || p_ip_hash || ':' || v_minute;
  v_email_key := 'email:day:' || p_channel || ':' || p_email_hash || ':' || v_day;

  perform pg_advisory_xact_lock(hashtextextended('sfi_public_intake_rate_limit_v1:' || p_channel, 0));

  insert into public.sfi_public_intake_rate_limit_buckets (bucket_key, window_start, used)
  values
    (v_global_key, date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC', 0),
    (v_ip_key, date_trunc('minute', v_now at time zone 'UTC') at time zone 'UTC', 0),
    (v_email_key, date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC', 0)
  on conflict (bucket_key) do nothing;

  select used into v_global from public.sfi_public_intake_rate_limit_buckets
    where bucket_key = v_global_key for update;
  select used into v_ip from public.sfi_public_intake_rate_limit_buckets
    where bucket_key = v_ip_key for update;
  select used into v_email from public.sfi_public_intake_rate_limit_buckets
    where bucket_key = v_email_key for update;

  if v_global is null or v_ip is null or v_email is null then
    raise exception 'SFI_PUBLIC_INTAKE_ADMISSION_UNAVAILABLE';
  end if;

  if v_global >= 120 then
    return jsonb_build_object('admitted', false, 'reason', 'CHANNEL_DAILY_QUOTA_REACHED');
  end if;
  if v_ip >= 3 then
    return jsonb_build_object('admitted', false, 'reason', 'IP_MINUTE_QUOTA_REACHED');
  end if;
  if v_email >= 5 then
    return jsonb_build_object('admitted', false, 'reason', 'EMAIL_DAILY_QUOTA_REACHED');
  end if;

  update public.sfi_public_intake_rate_limit_buckets
    set used = used + 1, updated_at = v_now
    where bucket_key in (v_global_key, v_ip_key, v_email_key);

  delete from public.sfi_public_intake_rate_limit_buckets
    where updated_at < v_now - interval '3 days';

  return jsonb_build_object(
    'admitted', true,
    'reason', 'ADMITTED',
    'channelDailyUsed', v_global + 1,
    'ipMinuteUsed', v_ip + 1,
    'emailDailyUsed', v_email + 1,
    'limits', jsonb_build_object('channelDaily', 120, 'ipMinute', 3, 'emailDaily', 5)
  );
end;
$function$;

revoke all on function public.sfi_admit_public_intake_request_v1(text, text, text)
  from public, anon, authenticated;
grant execute on function public.sfi_admit_public_intake_request_v1(text, text, text)
  to service_role;

comment on function public.sfi_admit_public_intake_request_v1(text, text, text) is
  'Atomic fail-closed rate admission for intentional public contact/newsletter writes. Inputs are SHA-256 hashes; raw identifiers are never stored.';
