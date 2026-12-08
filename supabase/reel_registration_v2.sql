-- ============================================================================
-- Fieldr: reel registration v2
-- Run manually in the Supabase SQL Editor of the NEW (Mumbai) project only.
-- Does NOT touch the existing public.submit_reel_registration function, so the
-- live form keeps working until the new code is deployed.
--
-- What it does
--   1. Adds instagram, concept and ref_code columns to reel_submissions
--   2. Gives existing rows a reference code (R-0001 ...) in order of creation
--   3. Adds submit_reel_registration_v2 with stronger validation:
--        - a team needs at least 2 people (lead + 1 member)
--        - members need name, roll and academic year (WhatsApp optional)
--        - no roll number twice inside one registration
--        - a roll number cannot appear (as lead OR member) in more
--          registrations than reel_settings.max_per_roll (rejected ones ignored)
--        - registrations are serialised with an advisory lock so two people
--          submitting the same roll at the same moment cannot both get in
--        - returns a reference code
--
-- Rollback (only if needed, after reverting the code):
--   drop function if exists public.submit_reel_registration_v2(text,text,text,text,text,text,text,jsonb,text,text,boolean,boolean,boolean,text,integer);
--   alter table public.reel_submissions drop column if exists instagram, drop column if exists concept, drop column if exists ref_code;
--   drop sequence if exists public.reel_ref_seq;
-- ============================================================================

alter table public.reel_submissions
  add column if not exists instagram text not null default '',
  add column if not exists concept text not null default '',
  add column if not exists ref_code text;

create sequence if not exists public.reel_ref_seq;

do $$
declare
  r record;
  n bigint;
begin
  for r in
    select id from public.reel_submissions where ref_code is null order by created_at, id
  loop
    n := nextval('public.reel_ref_seq');
    update public.reel_submissions
       set ref_code = 'R-' || lpad(n::text, greatest(4, length(n::text)), '0')
     where id = r.id;
  end loop;
end
$$;

create unique index if not exists reel_submissions_ref_code_key
  on public.reel_submissions (ref_code)
  where ref_code is not null;

create or replace function public.submit_reel_registration_v2(
  p_full_name text,
  p_roll_no text,
  p_academic_year text,
  p_whatsapp text,
  p_instagram text,
  p_participation text,
  p_team_name text,
  p_team_members jsonb,
  p_concept text,
  p_category text,
  p_consent_original boolean,
  p_consent_rules boolean,
  p_consent_share boolean,
  p_honeypot text,
  p_elapsed_ms integer
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  s public.reel_settings%rowtype;
  v_name text := regexp_replace(btrim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  v_roll text := btrim(coalesce(p_roll_no, ''));
  v_phone text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_insta text := regexp_replace(btrim(coalesce(p_instagram, '')), '^@+', '');
  v_concept text := btrim(coalesce(p_concept, ''));
  v_cat text := btrim(coalesce(p_category, ''));
  v_team text := regexp_replace(btrim(coalesce(p_team_name, '')), '\s+', ' ', 'g');
  v_members jsonb := '[]'::jsonb;
  v_member jsonb;
  v_mname text;
  v_mroll text;
  v_myear text;
  v_mphone text;
  v_rolls text[];
  v_r text;
  v_id uuid;
  v_ref text;
  v_seq bigint;
  v_count int;
  v_n int;
begin
  select * into s from public.reel_settings where id = 1;
  if not found or not s.is_visible or not s.is_open
     or (s.opens_at is not null and now() < s.opens_at)
     or (s.closes_at is not null and now() > s.closes_at) then
    return jsonb_build_object('ok', false, 'error',
      coalesce(nullif(s.closed_message, ''), 'Reel registrations are not open right now.'));
  end if;

  if btrim(coalesce(p_honeypot, '')) <> '' then
    return jsonb_build_object('ok', false, 'error', 'Registration could not be completed.');
  end if;
  if coalesce(p_elapsed_ms, 0) < 4000 then
    return jsonb_build_object('ok', false, 'error', 'Please review your details before registering.');
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 100 then
    return jsonb_build_object('ok', false, 'error', 'Enter your full name (2 to 100 characters).');
  end if;
  if v_roll !~ '^\d{1,5}$' then
    return jsonb_build_object('ok', false, 'error', 'Roll number must be digits only, up to 5 digits.');
  end if;
  if coalesce(p_academic_year, '') not in ('1st','2nd','3rd','Final') then
    return jsonb_build_object('ok', false, 'error', 'Choose your academic year.');
  end if;

  if char_length(v_phone) = 12 and left(v_phone, 2) = '91' then
    v_phone := right(v_phone, 10);
  end if;
  if v_phone !~ '^[6-9]\d{9}$' then
    return jsonb_build_object('ok', false, 'error', 'Enter a valid 10 digit WhatsApp number.');
  end if;

  if v_insta <> '' and v_insta !~ '^[A-Za-z0-9._]{1,30}$' then
    return jsonb_build_object('ok', false, 'error', 'Instagram handle can only use letters, numbers, dots and underscores (max 30).');
  end if;
  if char_length(v_concept) > 300 then
    return jsonb_build_object('ok', false, 'error', 'Keep the reel idea within 300 characters.');
  end if;

  if not (s.categories ? v_cat) then
    return jsonb_build_object('ok', false, 'error', 'Choose a valid category.');
  end if;
  if not (coalesce(p_consent_original, false) and coalesce(p_consent_rules, false) and coalesce(p_consent_share, false)) then
    return jsonb_build_object('ok', false, 'error', 'Tick all three confirmations to register.');
  end if;

  v_rolls := array[v_roll];

  if p_participation = 'team' then
    if char_length(v_team) < 2 or char_length(v_team) > 60 then
      return jsonb_build_object('ok', false, 'error', 'Enter a team name (2 to 60 characters).');
    end if;
    if jsonb_typeof(coalesce(p_team_members, '[]'::jsonb)) <> 'array' then
      return jsonb_build_object('ok', false, 'error', 'Team members are not valid.');
    end if;
    v_n := jsonb_array_length(coalesce(p_team_members, '[]'::jsonb));
    if v_n < 1 then
      return jsonb_build_object('ok', false, 'error', 'A team needs at least 2 people. Add at least one more member.');
    end if;
    if v_n > s.max_team_size - 1 then
      return jsonb_build_object('ok', false, 'error',
        'Too many team members. A team can have at most ' || s.max_team_size || ' people including you.');
    end if;

    for v_member in select * from jsonb_array_elements(p_team_members) loop
      v_mname := regexp_replace(btrim(coalesce(v_member->>'name', '')), '\s+', ' ', 'g');
      v_mroll := btrim(coalesce(v_member->>'roll_no', ''));
      v_myear := btrim(coalesce(v_member->>'academic_year', ''));
      v_mphone := regexp_replace(coalesce(v_member->>'whatsapp', ''), '\D', '', 'g');

      if char_length(v_mname) < 2 or char_length(v_mname) > 100 or v_mroll !~ '^\d{1,5}$' then
        return jsonb_build_object('ok', false, 'error', 'Each team member needs a name and a roll number (digits only).');
      end if;
      if v_myear not in ('1st','2nd','3rd','Final') then
        return jsonb_build_object('ok', false, 'error', 'Choose an academic year for every team member.');
      end if;
      if char_length(v_mphone) = 12 and left(v_mphone, 2) = '91' then
        v_mphone := right(v_mphone, 10);
      end if;
      if v_mphone <> '' and v_mphone !~ '^[6-9]\d{9}$' then
        return jsonb_build_object('ok', false, 'error', 'A team member WhatsApp number is not valid (10 digits, or leave it empty).');
      end if;
      if v_mroll = any(v_rolls) then
        return jsonb_build_object('ok', false, 'error',
          'Roll number ' || v_mroll || ' is used more than once in this registration.');
      end if;

      v_rolls := v_rolls || v_mroll;
      v_members := v_members || jsonb_build_array(jsonb_build_object(
        'name', v_mname,
        'roll_no', v_mroll,
        'academic_year', v_myear,
        'whatsapp', v_mphone
      ));
    end loop;
  elsif p_participation = 'solo' then
    v_team := '';
  else
    return jsonb_build_object('ok', false, 'error', 'Choose solo or team.');
  end if;

  -- One registration at a time, so the roll checks below cannot race.
  perform pg_advisory_xact_lock(hashtext('fieldr_reel_registration'));

  foreach v_r in array v_rolls loop
    select count(*) into v_count
      from public.reel_submissions rs
     where rs.status <> 'rejected'
       and (
         rs.roll_no = v_r
         or exists (
           select 1
             from jsonb_array_elements(coalesce(rs.team_members, '[]'::jsonb)) m
            where m->>'roll_no' = v_r
         )
       );
    if v_count >= s.max_per_roll then
      return jsonb_build_object('ok', false, 'error',
        case when s.max_per_roll = 1
          then 'Roll number ' || v_r || ' is already registered (alone or in a team).'
          else 'Roll number ' || v_r || ' has reached the limit of ' || s.max_per_roll || ' registrations.'
        end);
    end if;
  end loop;

  select count(*) into v_count from public.reel_submissions
   where created_at > now() - interval '1 minute';
  if v_count >= 60 then
    return jsonb_build_object('ok', false, 'error', 'Too many registrations right now. Try again in a minute.');
  end if;

  v_seq := nextval('public.reel_ref_seq');
  v_ref := 'R-' || lpad(v_seq::text, greatest(4, length(v_seq::text)), '0');

  insert into public.reel_submissions (
    full_name, roll_no, academic_year, whatsapp, participation, team_name, team_members,
    category, consent_original, consent_rules, consent_share,
    instagram, concept, ref_code
  ) values (
    v_name, v_roll, p_academic_year, v_phone, p_participation, v_team, v_members,
    v_cat, true, true, true,
    v_insta, v_concept, v_ref
  ) returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'ref_code', v_ref);
end;
$function$;

revoke all on function public.submit_reel_registration_v2(text,text,text,text,text,text,text,jsonb,text,text,boolean,boolean,boolean,text,integer) from public;
grant execute on function public.submit_reel_registration_v2(text,text,text,text,text,text,text,jsonb,text,text,boolean,boolean,boolean,text,integer) to anon, authenticated;
