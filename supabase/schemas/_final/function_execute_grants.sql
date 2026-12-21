-- Function access is an explicit allowlist.
-- Supabase grants EXECUTE on new public functions to anon and authenticated by default,
-- and Postgres grants it to PUBLIC, so every function starts locked down here and only the
-- RPCs the app calls are granted back. Internal helpers (stats, ratings, settlement)
-- run inside these RPCs as the owner and need no grant.
-- When you add an RPC the app calls, add it below and to the allowlist in
-- supabase/tests/security_hardening.sql.

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;

-- Called from RLS policies, so they run as the querying user.
grant execute on function private.get_player_id_from_auth() to authenticated;
grant execute on function private.is_room_member(uuid) to authenticated;
grant execute on function private.is_room_organizer(uuid) to authenticated;
grant execute on function private.shares_room_with(uuid) to authenticated;
grant execute on function private.can_view_prediction(uuid) to authenticated;
grant execute on function private.can_view_bet(uuid, uuid) to authenticated;
grant execute on function private.can_view_series(uuid) to authenticated;
-- Called from the Realtime policies (realtime_policies.sql).
grant execute on function private.can_use_pick_channel(text) to authenticated;

-- RPCs the web app calls.
-- Retired with series wallets: claim_weekly_points, get_room_leaderboard.
grant execute on function public.activate_series(uuid) to authenticated;
grant execute on function public.archive_series(uuid) to authenticated;
grant execute on function public.cancel_bet(uuid) to authenticated;
grant execute on function public.collect_series_rewards(uuid) to authenticated;
grant execute on function public.complete_series(uuid) to authenticated;
grant execute on function public.create_prediction(uuid, text, text[], timestamp with time zone, uuid, timestamp with time zone) to authenticated;
grant execute on function public.create_room(text) to authenticated;
grant execute on function public.create_series(uuid, text, text, integer, integer, integer, integer) to authenticated;
grant execute on function public.get_my_series_wallets(uuid) to authenticated;
grant execute on function public.get_player() to authenticated;
grant execute on function public.get_preferences(uuid) to authenticated;
grant execute on function public.get_room_activities(uuid, integer, timestamp with time zone, uuid, text, uuid) to authenticated;
grant execute on function public.get_room_by_code(text) to authenticated;
grant execute on function public.get_room_has_unseen_activities(uuid) to authenticated;
grant execute on function public.get_room_manage_queue(uuid) to authenticated;
grant execute on function public.get_room_member_recent_predictions(uuid, uuid, integer, integer) to authenticated;
grant execute on function public.get_room_member_stats(uuid, uuid) to authenticated;
grant execute on function public.get_room_overall_standings(uuid) to authenticated;
grant execute on function public.get_room_member_style(uuid, uuid) to authenticated;
grant execute on function public.get_player_profile(uuid) to authenticated;
grant execute on function public.get_pick_counts(uuid[]) to authenticated;
grant execute on function public.get_pickers(uuid[]) to authenticated;
grant execute on function public.get_head_to_head(uuid) to authenticated;
grant execute on function public.get_people_you_play_with() to authenticated;
grant execute on function public.get_invitable_rooms(uuid) to authenticated;
grant execute on function public.invite_to_room(uuid, uuid) to authenticated;
grant execute on function public.get_my_room_invites() to authenticated;
grant execute on function public.respond_to_room_invite(uuid, boolean) to authenticated;
grant execute on function public.get_room_prediction_history(uuid, integer, timestamp with time zone, uuid, text, text, uuid) to authenticated;
grant execute on function public.get_room_series(uuid) to authenticated;
grant execute on function public.get_room_series_selector(uuid, uuid, text) to authenticated;
grant execute on function public.get_room_stat_cards(uuid, integer) to authenticated;
grant execute on function public.get_series_awards(uuid, uuid) to authenticated;
grant execute on function public.get_series_leaderboard(uuid, uuid, text) to authenticated;
grant execute on function public.get_series_placements(uuid, uuid) to authenticated;
grant execute on function public.get_series_week_awards(uuid) to authenticated;
grant execute on function public.get_series_weekly_recap(uuid, uuid) to authenticated;
grant execute on function public.join_room(text, text) to authenticated;
grant execute on function public.record_share(uuid, text) to authenticated;

-- Server-only: the invite-preview edge function, using the service key.
grant execute on function public.get_room_invite_preview(text) to service_role;
grant execute on function public.mark_how_to_play_seen() to authenticated;
grant execute on function public.mark_ratings_tip_seen() to authenticated;
grant execute on function public.mark_room_activities_seen(uuid) to authenticated;
grant execute on function public.place_bet(uuid, uuid, integer) to authenticated;
grant execute on function public.register_player(text) to authenticated;
grant execute on function public.reset_room_preferences(uuid) to authenticated;
grant execute on function public.resolve_prediction_v2(uuid, uuid, text, uuid, character varying) to authenticated;
grant execute on function public.correct_prediction_result(uuid, uuid, text, uuid, character varying) to authenticated;
grant execute on function public.set_last_visited_room(uuid) to authenticated;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.set_theme(text) to authenticated;
grant execute on function public.transfer_ownership(uuid, uuid) to authenticated;
grant execute on function public.update_global_preferences(boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean) to authenticated;
grant execute on function public.update_prediction(uuid, text, timestamp with time zone, text[], timestamp with time zone) to authenticated;
grant execute on function public.update_room(uuid, text, text, integer, boolean, text) to authenticated;
grant execute on function public.update_room_preferences(uuid, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean) to authenticated;
grant execute on function public.update_series(uuid, text, text, integer, integer, integer, integer) to authenticated;
grant execute on function public.upsert_user_push_subscription(jsonb) to authenticated;
grant execute on function public.delete_my_push_subscription(text) to authenticated;
grant execute on function public.get_series_suggestions(uuid) to authenticated;
grant execute on function public.suggest_series(uuid, text) to authenticated;
grant execute on function public.toggle_series_suggestion_vote(uuid) to authenticated;
grant execute on function public.remove_series_suggestion(uuid) to authenticated;
grant execute on function public.mark_series_suggestion_played(uuid, uuid) to authenticated;
grant execute on function public.get_my_unseen_results(uuid, uuid) to authenticated;
grant execute on function public.get_my_results_recap(timestamptz) to authenticated;
grant execute on function public.get_my_recap_standings(uuid[], timestamptz) to authenticated;
grant execute on function public.get_my_rivals() to authenticated;
grant execute on function public.get_my_top_crows() to authenticated;
grant execute on function public.get_my_missed_week(uuid) to authenticated;
grant execute on function public.get_my_topups() to authenticated;
grant execute on function public.get_my_unseen_milestones(timestamptz) to authenticated;
grant execute on function public.mark_milestones_seen(uuid[]) to authenticated;
grant execute on function public.mark_results_seen(uuid[]) to authenticated;
grant execute on function public.get_my_weekly_recap(uuid, uuid) to authenticated;
grant execute on function public.dismiss_weekly_recap(uuid, text) to authenticated;
grant execute on function public.set_prediction_details(uuid, text, text[]) to authenticated;
grant execute on function public.get_room_tags(uuid) to authenticated;
grant execute on function public.remove_room_member(uuid, uuid) to authenticated;
grant execute on function public.leave_room(uuid) to authenticated;
grant execute on function public.allow_room_member_back(uuid, uuid) to authenticated;
grant execute on function public.get_room_former_members(uuid) to authenticated;
grant execute on function public.request_account_deletion(text) to authenticated;
grant execute on function public.cancel_account_deletion() to authenticated;
grant execute on function public.get_my_account_deletion() to authenticated;
grant execute on function public.get_prediction_talk(uuid) to authenticated;
grant execute on function public.set_prediction_reaction(uuid, text) to authenticated;
grant execute on function public.post_prediction_phrase(uuid, smallint) to authenticated;
grant execute on function public.publish_prediction_now(uuid) to authenticated;
grant execute on function public.delete_scheduled_prediction(uuid) to authenticated;
grant execute on function public.cancel_join_request(uuid) to authenticated;
grant execute on function public.decide_join_request(uuid, uuid, boolean) to authenticated;
grant execute on function public.get_room_join_requests(uuid) to authenticated;
grant execute on function public.create_predictions(uuid, uuid, jsonb, timestamp with time zone, timestamp with time zone, text, text[]) to authenticated;
grant execute on function public.resolve_predictions(uuid, jsonb) to authenticated;
grant execute on function public.get_room_prediction_history_counts(uuid, uuid, text) to authenticated;

-- Event packs: following competitions and adding fixture questions.
grant execute on function public.get_room_fixtures(uuid, integer) to authenticated;
grant execute on function public.set_room_competition(uuid, uuid, boolean) to authenticated;
grant execute on function public.add_fixture_questions(uuid, uuid, uuid[], timestamp with time zone) to authenticated;

-- Server-only: the sync-fixtures edge function, using the service key.
grant execute on function public.get_fixture_sync_targets() to service_role;
grant execute on function public.sync_competition_fixtures(text, text, text, jsonb, boolean) to service_role;

-- Platform admin (/admin): match results, competitions, fixture questions.
-- Each checks private.is_platform_admin() itself.
grant execute on function public.get_my_platform_admin() to authenticated;
grant execute on function public.admin_get_results() to authenticated;
grant execute on function public.admin_set_fixture_result(uuid, text, jsonb) to authenticated;
grant execute on function public.admin_confirm_fixture(uuid, jsonb) to authenticated;
grant execute on function public.admin_get_competitions() to authenticated;
grant execute on function public.admin_set_competition_active(uuid, boolean) to authenticated;
grant execute on function public.admin_set_competition_auto_confirm(uuid, boolean) to authenticated;
grant execute on function public.admin_set_competition_tag(uuid, text) to authenticated;
grant execute on function public.admin_set_competition_archived(uuid, boolean) to authenticated;
grant execute on function public.admin_request_fixture_sync(text) to authenticated;
grant execute on function public.admin_get_fixtures(uuid, integer) to authenticated;
grant execute on function public.admin_update_fixture_question(uuid, boolean, text, text, boolean) to authenticated;

-- Event packs: the Fixtures home, Browse and one competition's page.
grant execute on function public.get_room_competitions(uuid) to authenticated;
grant execute on function public.get_room_competition_fixtures(uuid, uuid) to authenticated;
grant execute on function public.record_fixture_sync_error(text, text, text) to service_role;

-- Product analytics: the one function signed-out visitors can call, so the
-- landing page can count visits (see log_app_event for its limits).
grant execute on function public.log_app_event(text, uuid, text, text) to anon, authenticated;

-- Signed-out visitors can look around public rooms, read only: the Explore
-- list, and one public room's questions and standings (get_public_room
-- returns nothing for private rooms, and no player ids or stats).
grant execute on function public.get_explore_rooms(text, integer, integer) to anon, authenticated;
grant execute on function public.get_public_room(text) to anon;

-- Phase 3: cricket series from the provider's search, and one-off questions.
grant execute on function public.admin_add_competition(text, text, text, text, text, text, date, date, text) to authenticated;
grant execute on function public.admin_add_fixture_extra(uuid, text, text, text[]) to authenticated;
grant execute on function public.admin_delete_fixture_extra(uuid) to authenticated;
grant execute on function public.get_fixture_result_targets(text) to service_role;

-- Server-only: provider calls relayed through the database (pg_net), used
-- by the sync-fixtures and catalog-admin edge functions.
grant execute on function public.provider_http_get(text) to service_role;
grant execute on function public.provider_http_response(bigint) to service_role;
grant execute on function public.get_prediction_match_result(uuid) to authenticated;

-- Up next (up_next.sql).
grant execute on function public.get_up_next(uuid) to authenticated;
grant execute on function public.pick_up_next(uuid, uuid, text) to authenticated;
grant execute on function public.clear_up_next_pick(uuid) to authenticated;
grant execute on function public.start_series_from_idea(uuid, text, boolean) to authenticated;
grant execute on function public.admin_get_up_next_demand() to authenticated;

-- Guests: the owner's "Allow guests" switch.
grant execute on function public.set_room_allow_guests(uuid, boolean) to authenticated;
