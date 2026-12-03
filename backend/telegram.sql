create function public.telegram_user_lookup(p_telegram_id text)
returns uuid language sql stable security definer set search_path = '' as $$
 select id from auth.users where raw_app_meta_data->>'telegram_id' = p_telegram_id limit 1
$$;
revoke all on function public.telegram_user_lookup(text) from public,anon,authenticated;
grant execute on function public.telegram_user_lookup(text) to service_role;
create schema if not exists admin;
revoke all on schema admin from public,anon,authenticated;
create view admin.players as select u.id, u.raw_app_meta_data->>'telegram_id' as telegram_id, u.raw_user_meta_data->>'preferred_username' as username, u.raw_user_meta_data->>'name' as name, u.created_at,u.last_sign_in_at,p.name as pet_name,p.species from auth.users u left join public.player_pets p on p.owner=u.id;
revoke all on admin.players from public,anon,authenticated;