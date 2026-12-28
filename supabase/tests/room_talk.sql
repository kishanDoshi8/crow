begin;

create extension if not exists pgtap with schema extensions;

select plan(37);

insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-0000-0000-00000000a11c', 'authenticated', 'authenticated', 'alice@example.com'),
  ('00000000-0000-0000-0000-000000000b0b', 'authenticated', 'authenticated', 'bob@example.com'),
  ('00000000-0000-0000-0000-00000000ca01', 'authenticated', 'authenticated', 'carol@example.com'),
  ('00000000-0000-0000-0000-00000000da7e', 'authenticated', 'authenticated', 'dave@example.com'),
  ('00000000-0000-0000-0000-00000000e7e0', 'authenticated', 'authenticated', 'eve@example.com');

create function pg_temp.login(p_user_id uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claim.sub', p_user_id::text, true);
  select set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
$$;

create function pg_temp.setting(p_name text)
returns uuid
language sql
as $$ select current_setting('test.' || p_name)::uuid $$;

-- Phrase ids are looked up before switching to the member's role: members
-- can't read talk_phrases directly, only through get_prediction_talk.
create function pg_temp.phrase(p_stage text, p_text text)
returns smallint
language sql
as $$ select current_setting('test.ph_' || md5(p_stage || p_text))::smallint $$;

select set_config('test.ph_' || md5(stage || text), id::text, false) from public.talk_phrases;

create function pg_temp.option(p_label text)
returns uuid
language sql
as $$ select id from public.prediction_options where prediction_id = pg_temp.setting('pred') and label = p_label $$;

-- Alice owns the room; Bob, Carol and Dave join; Eve is an outsider.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.register_player('alice');
select set_config('test.room_id', (public.create_room('Talk room')->>'id'), true);
select set_config('test.room_code', (select room_code from public.rooms where id = pg_temp.setting('room_id')), true);
select set_config('test.cup', (public.create_series(pg_temp.setting('room_id'), 'Cup', null, 0, 1000, 100, 0)->>'id'), true);
select set_config('test.pred', (public.create_prediction(pg_temp.setting('room_id'), 'Game', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup'))->>'prediction_id'), true);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.register_player('bob');
select public.join_room(current_setting('test.room_code'));
select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
select public.register_player('carol');
select public.join_room(current_setting('test.room_code'));
select pg_temp.login('00000000-0000-0000-0000-00000000da7e');
select public.register_player('dave');
select public.join_room(current_setting('test.room_code'));
select pg_temp.login('00000000-0000-0000-0000-00000000e7e0');
select public.register_player('eve');

-- ------------------------------------------------------------
-- Access
-- ------------------------------------------------------------
set local role authenticated;
select throws_ok(
  format($$ select public.get_prediction_talk(%L) $$, pg_temp.setting('pred')),
  'P0002', 'Prediction not found',
  'outsiders can''t read a room''s talk'
);
select throws_ok(
  format($$ select public.set_prediction_reaction(%L, 'fire') $$, pg_temp.setting('pred')),
  'P0002', 'Prediction not found',
  'outsiders can''t react'
);
reset role;

-- ------------------------------------------------------------
-- Open: phrases and reactions
-- Alice and Carol pick Home while it's open: hidden, so it shapes nothing.
-- ------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.place_bet(pg_temp.setting('pred'), pg_temp.option('Home'), 10);
select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
select public.place_bet(pg_temp.setting('pred'), pg_temp.option('Home'), 10);
select is(
  private.talk_audiences(pg_temp.setting('pred'), (select id from public.players where username = 'carol')),
  array['any'],
  'while open, picks don''t shape anyone''s phrases'
);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select is(
  public.get_prediction_talk(pg_temp.setting('pred'))->>'stage',
  'open',
  'an open prediction offers open phrases'
);
select is(
  (select array_agg(a) from json_array_elements_text(public.get_prediction_talk(pg_temp.setting('pred'))->'audiences') a),
  array['any'],
  'and a member sees only everyone''s phrases'
);
select is(
  json_array_length(public.get_prediction_talk(pg_temp.setting('pred'))->'phrases'),
  6,
  'all six open phrases are offered (Bold call waits for the flip)'
);

select public.set_prediction_reaction(pg_temp.setting('pred'), 'fire');
select is(public.get_prediction_talk(pg_temp.setting('pred'))->>'my_reaction', 'fire', 'a member reacts');
select public.set_prediction_reaction(pg_temp.setting('pred'), 'laugh');
select is(
  (select count(*)::int from public.prediction_reactions where prediction_id = pg_temp.setting('pred')),
  1,
  'reacting again switches instead of adding'
);
select is(public.get_prediction_talk(pg_temp.setting('pred'))->>'my_reaction', 'laugh', 'to the new reaction');
select throws_ok(
  format($$ select public.set_prediction_reaction(%L, 'crown') $$, pg_temp.setting('pred')),
  'P0001', 'Unknown reaction',
  'only the six reactions are allowed'
);

select lives_ok(
  format($$ select public.post_prediction_phrase(%L, %s::smallint) $$, pg_temp.setting('pred'), pg_temp.phrase('open', 'Easy call')),
  'a member posts a phrase'
);
select throws_ok(
  format($$ select public.post_prediction_phrase(%L, %s::smallint) $$, pg_temp.setting('pred'), pg_temp.phrase('open', 'Easy call')),
  'P0001', 'You''ve already said that one',
  'each phrase once'
);
select throws_ok(
  format($$ select public.post_prediction_phrase(%L, %s::smallint) $$, pg_temp.setting('pred'), pg_temp.phrase('result', 'Unreal')),
  'P0001', 'That phrase isn''t available now',
  'phrases from another stage are refused'
);
select throws_ok(
  format($$ select public.post_prediction_phrase(%L, %s::smallint) $$, pg_temp.setting('pred'), pg_temp.phrase('open', 'Trust me')),
  'P0001', 'You''ve had your say at this stage',
  'one squawk per person per stage'
);
select is(
  (select (t->>'my_post_count')::int || '/' || (t->>'post_limit') from (select public.get_prediction_talk(pg_temp.setting('pred')) as t) x),
  '1/1',
  'the caller''s count at this stage and the limit are reported'
);
select is(
  (select count(*)::int from json_array_elements(public.get_prediction_talk(pg_temp.setting('pred'))->'phrases') p where (p->>'posted')::boolean),
  1,
  'phrases already posted are marked'
);
select is(
  (select count(*)::int from public.prediction_posts where prediction_id = pg_temp.setting('pred')),
  1,
  'members can read their room''s posts directly (for realtime)'
);
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.post_prediction_phrase(pg_temp.setting('pred'), pg_temp.phrase('open', 'Trust me'));
select is(
  (select p->>'text' from json_array_elements(public.get_prediction_talk(pg_temp.setting('pred'))->'posts') p limit 1),
  'Trust me',
  'posts come newest first, with their text'
);
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000e7e0');
set local role authenticated;
select is(
  (select count(*)::int from public.prediction_posts),
  0,
  'outsiders read no posts'
);
reset role;

-- ------------------------------------------------------------
-- Locked: phrases for where you stand
-- Alice and Carol on Home (the crowd), Bob alone on Away, Dave no pick.
-- ------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.place_bet(pg_temp.setting('pred'), pg_temp.option('Away'), 10);
update public.predictions set status = 'locked' where id = pg_temp.setting('pred');

select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select is(
  (select p->>'text' from json_array_elements(public.get_prediction_talk(pg_temp.setting('pred'))->'phrases') with ordinality as t(p, ord) order by ord limit 1),
  'Out on my own, no regrets',
  'alone on a pick: the lone phrases come first'
);
select is(
  (select array_agg(a order by a) from json_array_elements_text(public.get_prediction_talk(pg_temp.setting('pred'))->'audiences') a),
  array['alone', 'any'],
  'and the caller''s audiences are reported'
);
select lives_ok(
  format($$ select public.post_prediction_phrase(%L, %s::smallint) $$, pg_temp.setting('pred'), pg_temp.phrase('locked', 'Just me then')),
  'a new stage brings a new squawk'
);
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select is(
  (select count(*)::int from json_array_elements(public.get_prediction_talk(pg_temp.setting('pred'))->'phrases') p where p->>'audience' = 'crowd'),
  2,
  'with the most picks: the crowd phrases'
);
select throws_ok(
  format($$ select public.post_prediction_phrase(%L, %s::smallint) $$, pg_temp.setting('pred'), pg_temp.phrase('locked', 'Out on my own, no regrets')),
  'P0001', 'That phrase isn''t available now',
  'someone with company can''t post a lone phrase'
);
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000da7e');
set local role authenticated;
select is(
  (select array_agg(p->>'audience' order by ord) filter (where p->>'audience' <> 'any') from json_array_elements(public.get_prediction_talk(pg_temp.setting('pred'))->'phrases') with ordinality as t(p, ord)),
  array['sideline', 'sideline'],
  'no pick: the sideline phrases, and no stance phrases'
);
select public.post_prediction_phrase(pg_temp.setting('pred'), pg_temp.phrase('locked', 'Popcorn ready'));
select is(
  (select count(*)::int from json_array_elements(public.get_prediction_talk(pg_temp.setting('pred'))->'posts') p where p->>'receipt' is not null),
  0,
  'no receipts before the result'
);
reset role;
select is(
  (select string_agg(stage, ',' order by created_at) from public.prediction_posts where prediction_id = pg_temp.setting('pred')),
  'open,open,locked,locked',
  'each post keeps the stage it was posted at'
);

-- ------------------------------------------------------------
-- Result: phrases for who called it, and receipts
-- ------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.resolve_prediction_v2(pg_temp.setting('pred'), pg_temp.setting('room_id'), 'win', pg_temp.option('Home'));

set local role authenticated;
select is(
  (select array_agg(p->>'text' order by ord) from json_array_elements(public.get_prediction_talk(pg_temp.setting('pred'))->'phrases') with ordinality as t(p, ord)),
  array['Called it', 'Never in doubt', 'Told you so', 'Unreal', 'Well played'],
  'the winner sees their phrases first, then everyone''s'
);
select is(
  (select string_agg(p->>'username' || ':' || coalesce(p->>'receipt', '-'), ',' order by p->>'username', p->>'text')
   from json_array_elements(public.get_prediction_talk(pg_temp.setting('pred'))->'posts') p),
  'alice:aged_well,bob:aged_badly,bob:aged_badly,dave:-',
  'squawks from before the result carry a receipt, for everyone to see; none without a pick'
);
reset role;

select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select is(
  (select p->>'text' from json_array_elements(public.get_prediction_talk(pg_temp.setting('pred'))->'phrases') with ordinality as t(p, ord) order by ord limit 1),
  'Time to eat crow',
  'someone who missed it gets their own phrases first'
);
select is(
  (select count(*)::int from json_array_elements(public.get_prediction_talk(pg_temp.setting('pred'))->'phrases') p where p->>'audience' = 'winner'),
  0,
  'and not the winner phrases'
);
select throws_ok(
  format($$ select public.post_prediction_phrase(%L, %s::smallint) $$, pg_temp.setting('pred'), pg_temp.phrase('result', 'Called it')),
  'P0001', 'That phrase isn''t available now',
  'and can''t post them'
);
select is(
  (select (i->>'post_count')::int || ':' || (i->'top_reactions'->0->>'reaction')
   from json_array_elements(public.get_room_prediction_history(pg_temp.setting('room_id'))->'items') i),
  '4:laugh',
  'history cards carry the post count and top reactions'
);
reset role;

-- ------------------------------------------------------------
-- Called it alone
-- ------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select set_config('test.pred2', (public.create_prediction(pg_temp.setting('room_id'), 'Rematch', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup'))->>'prediction_id'), true);
select public.place_bet(pg_temp.setting('pred2'), (select id from public.prediction_options where prediction_id = pg_temp.setting('pred2') and label = 'Home'), 10);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.place_bet(pg_temp.setting('pred2'), (select id from public.prediction_options where prediction_id = pg_temp.setting('pred2') and label = 'Away'), 10);
select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
select public.place_bet(pg_temp.setting('pred2'), (select id from public.prediction_options where prediction_id = pg_temp.setting('pred2') and label = 'Away'), 10);
update public.predictions set status = 'locked' where id = pg_temp.setting('pred2');

select is(
  private.talk_audiences(pg_temp.setting('pred2'), (select id from public.players where username = 'carol')),
  array['any', 'crowd'],
  'locked: two on Away are the crowd'
);
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.resolve_prediction_v2(pg_temp.setting('pred2'), pg_temp.setting('room_id'), 'win', (select id from public.prediction_options where prediction_id = pg_temp.setting('pred2') and label = 'Home'));
select is(
  private.talk_audiences(pg_temp.setting('pred2'), (select id from public.players where username = 'alice')),
  array['any', 'winner', 'called_alone'],
  'the only one who called it called it alone'
);
select is(
  private.talk_audiences(pg_temp.setting('pred2'), (select id from public.players where username = 'dave')),
  array['any', 'sideline'],
  'revealed, no pick: the sideline'
);
select is(
  has_function_privilege('authenticated', 'private.talk_audiences(uuid, uuid)', 'execute'),
  false,
  'the audience helper is internal'
);

select * from finish();
rollback;
