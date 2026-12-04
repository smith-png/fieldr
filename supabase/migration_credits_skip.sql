-- Credits "Skip rolling" button. Run once in the Fieldr-home SQL Editor BEFORE deploying the app update.

alter table public.projector_state
  add column if not exists credits_skip_at timestamptz;

create or replace function public.skip_credits_roll(p_season_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized';
  end if;

  update public.projector_state
  set credits_skip_at = now()
  where season_id = p_season_id
    and mode = 'credits';
end;
$$;

revoke all on function public.skip_credits_roll(uuid) from public, anon;
grant execute on function public.skip_credits_roll(uuid) to authenticated;

-- Check: should return one row with the new column
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'projector_state' and column_name = 'credits_skip_at';
