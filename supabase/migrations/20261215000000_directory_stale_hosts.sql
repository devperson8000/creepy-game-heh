-- Hide servers whose host has stopped sending heartbeats (clients send one every 10 s).
-- Listing only: nothing is deleted sooner, so cleanup and host recovery behave as before.
begin;
create or replace function public.game_directory() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.game_user(); perform public.game_cleanup();
  return coalesce((select jsonb_agg(row_data order by created_at desc) from (
    select l.created_at, jsonb_build_object('id',l.id,'name',l.name,'hostName',m.name,'count',(select count(*) from public.game_members where lobby_id=l.id),'maxPlayers',4,'status',l.status) row_data
    from public.game_lobbies l join public.game_members m on m.user_id=l.owner_id and m.lobby_id=l.id
    where l.heartbeat_at >= clock_timestamp() - interval '45 seconds' order by l.created_at desc limit 200
  ) rooms), '[]'::jsonb);
end $$;
commit;
