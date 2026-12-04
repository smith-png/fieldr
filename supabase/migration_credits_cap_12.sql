-- Raise the main (core) credits limit from 5 to 12.
-- Run once in the Supabase SQL Editor (Fieldr-home project) BEFORE adding a 6th main person.
create or replace function public.credits_limit_core()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if new.kind = 'core' and (
    select count(*) from public.credits_people
    where kind = 'core' and id is distinct from new.id
  ) >= 12 then
    raise exception 'Only 12 main people are allowed';
  end if;
  return new;
end;
$function$;
