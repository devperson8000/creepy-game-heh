-- Join requests wait 5 minutes for the host instead of 45 seconds.
-- A trigger, so the existing database functions are left exactly as they are.
begin;
create or replace function public.game_request_lifetime() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'pending' then new.expires_at := new.created_at + interval '5 minutes'; end if;
  return new;
end $$;
drop trigger if exists game_request_lifetime on public.game_requests;
create trigger game_request_lifetime before insert or update of status, created_at, expires_at
  on public.game_requests for each row execute function public.game_request_lifetime();
commit;
