-- ============================================================================
-- Games and activities on an event's plan
-- ============================================================================
-- The Planning tab gets an Activities part (src/lib/event-planning.ts). Each
-- game or activity is a row in event_plan_rows of a new kind, 'activity': its
-- name, how it works, how long it takes, who runs it and the supplies it
-- needs. A time on the schedule names its activities in data.activityIds, and
-- data.until says when something that stays out is put away ("end" for when
-- the party ends).
--
-- What this does:
--
-- 1. Lets event_plan_rows hold the new kind.
-- 2. Gives each ready-made plan that was saved before this a row for each of
--    its activities. Until now an activity was only its supplies, whose keys
--    say which one they're for ("activity.wishes.1"), and a time. The names and
--    words are the ones in src/lib/shower-plan.ts and src/lib/birthday-plan.ts.
-- 3. Points those times at the activity, and takes the activity's supplies off
--    the time, since they now come with the activity.
-- 4. Replaces the one time that listed everything that runs all party with a
--    time for each, which stays out until the end. One whose words a host
--    changed, or that has supplies of its own, stays as it is.
--
-- Run this before deploying the code that uses it. The live code skips rows of
-- a kind it doesn't know, so it keeps working. Running it again right away
-- changes nothing. Don't run it again later: it would bring back an activity
-- a host removed while keeping its supplies.

begin;

-- A later migration that allows more kinds may have run already. Leave it be then.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.event_plan_rows'::regclass and conname = 'event_plan_rows_kind_check'
      and pg_get_constraintdef(oid) like '%''activity''%'
  ) then
    alter table public.event_plan_rows drop constraint if exists event_plan_rows_kind_check;
    alter table public.event_plan_rows add constraint event_plan_rows_kind_check
      check (kind in ('todo', 'supply', 'time', 'activity', 'venue', 'quote', 'cost', 'note', 'picture'));
  end if;
end $$;

-- Every activity a ready-made plan can have: the kind of event, its id, its
-- name, its minutes (0 runs all party), how it works, whether it's played while
-- gifts are opened, and whether it takes any supplies.
create temporary table plan_ideas (event_type text, id text, label text, minutes integer, about text, with_gifts boolean, has_needs boolean) on commit drop;
insert into plan_ideas values
    ('baby_shower', 'wishes', 'Wishes for the baby', 0, 'Guests finish lines like "I hope you love…" on a card. The parents keep them.', false, true),
    ('baby_shower', 'stats', 'Guess the birthday', 0, 'Everyone guesses the baby''s birth date, time and weight. The closest wins once the baby is here.', false, true),
    ('baby_shower', 'books', 'Books instead of cards', 0, 'Guests bring a children''s book with a note inside. The baby starts out with a small library.', false, true),
    ('baby_shower', 'raffle', 'Diaper raffle', 0, 'A guest who brings a pack of diapers gets a raffle ticket.', false, true),
    ('baby_shower', 'photos', 'Photo corner', 0, 'A plain wall or a backdrop, good light and a few props.', false, true),
    ('baby_shower', 'onesies', 'Decorate bodysuits', 30, 'Guests draw on plain bodysuits for the baby to wear.', false, true),
    ('baby_shower', 'alphabet', 'Alphabet book', 20, 'Each guest draws a page for one letter. Bind them into the baby''s first ABC book.', false, true),
    ('baby_shower', 'diaper-notes', 'Late-night diaper notes', 15, 'Guests write a note on a diaper for the parents to read at 3 AM.', false, true),
    ('baby_shower', 'bouquets', 'Make a small bouquet', 20, 'Guests fill a jar from buckets of flowers and take it home, so you can skip favors.', false, true),
    ('baby_shower', 'clothespins', 'Don''t say "baby"', 0, 'Everyone gets a clothespin. Say "baby" and whoever hears it takes yours.', false, true),
    ('baby_shower', 'jar', 'How many in the jar?', 0, 'Guess how many candies are in the jar. The closest takes it home.', false, true),
    ('baby_shower', 'bingo', 'Gift bingo', 0, 'Guests fill a card with gifts they expect, and mark them off as the gifts are opened.', true, true),
    ('baby_shower', 'price', 'Guess the price', 10, 'Show eight baby things, like wipes and a thermometer. The closest total wins.', false, true),
    ('baby_shower', 'baby-faces', 'Whose baby photo?', 15, 'Match each guest to their baby photo.', false, true),
    ('baby_shower', 'names', 'Baby name alphabet', 10, 'Two minutes to write a baby name for every letter. The most names wins.', false, true),
    ('baby_shower', 'songs', 'Name that tune', 15, 'Play ten seconds of songs with "baby" in them.', false, true),
    ('baby_shower', 'baby-food', 'Guess the baby food', 15, 'Taste from unlabeled jars and write down each flavor.', false, true),
    ('baby_shower', 'bottle-race', 'Bottle race', 10, 'One person from each team drinks juice from a baby bottle. First to finish wins.', false, true),
    ('baby_shower', 'diaper-race', 'Diaper change race', 10, 'Change a doll''s diaper against the clock, or blindfolded.', false, true),
    ('birthday', 'memories', 'Memory jar', 0, 'Guests write down a favorite memory. Read a few out loud, or keep them for later.', false, true),
    ('birthday', 'photo-wall', 'Photos through the years', 0, 'One photo from each year or so, on a string or a wall.', false, true),
    ('birthday', 'photos', 'Photo corner', 0, 'A plain wall or a backdrop, good light and a few props.', false, true),
    ('birthday', 'lawn-games', 'Lawn games', 0, 'Cornhole, bocce or ring toss, set up to play whenever.', false, true),
    ('birthday', 'board-games', 'Board and card games', 0, 'A few quick ones on a side table.', false, true),
    ('birthday', 'tasting', 'Blind tasting', 25, 'Wrap five of one thing, like chocolate, hot sauce or wine. Guests rank them and guess which is which.', false, true),
    ('birthday', 'trivia', 'How well do you know them?', 15, 'Ten questions about the birthday person, in teams. They say who''s right.', false, true),
    ('birthday', 'years', 'Guess the year', 15, 'Read out news, songs and prices from their life so far. The closest guess wins.', false, true),
    ('birthday', 'two-truths', 'Two truths and a lie', 15, 'Good when guests don''t all know each other.', false, false),
    ('birthday', 'charades', 'Charades', 20, 'Use movies and songs from the years they grew up.', false, true),
    ('birthday', 'karaoke', 'Karaoke', 40, 'A microphone and lyrics on the TV. Hosts go first.', false, true),
    ('birthday', 'dancing', 'Dancing', 30, 'Clear some floor, turn the lights down and play songs from every decade of their life.', false, true),
    ('birthday', 'video', 'Video messages', 10, 'Short clips from people who can''t be there, played on the TV.', false, true),
    ('birthday', 'toasts', 'Toasts', 10, 'Two or three people say a few words, right before the cake.', false, false),
    ('kids_birthday', 'toys', 'Open play', 0, 'Blocks, soft balls and a tunnel on a mat. At this age they play side by side.', false, true),
    ('kids_birthday', 'sand', 'Sand and water table', 0, 'Tubs of sand and water with cups and scoops. An adult stays within reach the whole time.', false, true),
    ('kids_birthday', 'capsule', 'Time capsule', 0, 'Guests write a note to open on an 18th birthday.', false, true),
    ('kids_birthday', 'coloring', 'Coloring table', 0, 'Something to do while everyone arrives.', false, true),
    ('kids_birthday', 'photos', 'Photo corner', 0, 'A plain wall, good light and a few props.', false, true),
    ('kids_birthday', 'board-games', 'Board and card games', 0, 'A few quick ones on a side table, for anyone who wants a break.', false, true),
    ('kids_birthday', 'crowns', 'Decorate a crown', 15, 'Paper crowns, stickers and markers. They wear it and take it home.', false, true),
    ('kids_birthday', 'cupcakes', 'Decorate cupcakes', 15, 'Plain cupcakes, frosting and sprinkles. They can be the cake, too.', false, true),
    ('kids_birthday', 'bracelets', 'Make a bracelet', 20, 'Beads, letters and stretchy cord. Keep the beads away from little brothers and sisters.', false, true),
    ('kids_birthday', 'shirts', 'Tie-dye shirts', 30, 'Messy, so do it outside. They go home in a bag to wash the next day.', false, true),
    ('kids_birthday', 'songs', 'Songs and dancing', 10, 'A few songs they know, with shakers.', false, true),
    ('kids_birthday', 'bubbles', 'Bubbles', 10, 'An adult blows, and the kids chase and pop.', false, true),
    ('kids_birthday', 'pin', 'Pin the tail', 10, 'Draw one to match the theme. Anyone who doesn''t like a blindfold can close their eyes.', false, true),
    ('kids_birthday', 'simon', 'Simon Says', 10, 'Nobody has to be out. Just keep going.', false, false),
    ('kids_birthday', 'freeze', 'Freeze dance', 10, 'Dance until the music stops, then hold still.', false, true),
    ('kids_birthday', 'trivia', 'Birthday trivia', 15, 'Ten questions about the birthday kid, in teams.', false, true),
    ('kids_birthday', 'hunt', 'Treasure hunt', 15, 'Picture clues for little ones and riddles for big ones, with a treasure at the end to share.', false, true),
    ('kids_birthday', 'obstacles', 'Obstacle course', 15, 'Crawl under, hop over and run around. Pillows and chairs work inside.', false, true),
    ('kids_birthday', 'relay', 'Relay races', 15, 'An egg on a spoon, a sack race and a three-legged race.', false, true),
    ('kids_birthday', 'minute', 'One-minute games', 25, 'Stack cups, bounce a ball into a glass or move a cookie from your forehead to your mouth.', false, true),
    ('kids_birthday', 'photo-hunt', 'Photo scavenger hunt', 30, 'Teams take a photo of each thing on a list. Set where they can go and when to be back.', false, true),
    ('kids_birthday', 'karaoke', 'Karaoke', 30, 'A microphone and lyrics on the TV. Start with a song everyone knows.', false, true),
    ('kids_birthday', 'water', 'Water games', 20, 'A sprinkler, wet sponges and a bucket relay, outside on a warm day.', false, true),
    ('kids_birthday', 'pinata', 'Piñata', 15, 'One hits while the rest stand well back behind a line. Fill it with stickers and small toys, not hard candy, when anyone is under 4.', false, true);

-- 2. The activities each plan has.
with plans as (
  select plan.event_id, plan.starter, coalesce(plan.starter->>'kind', event.event_type) as event_type
  from public.event_plans plan
  join public.events event on event.id = plan.event_id
),
found as (
  select
    plans.event_id, ideas.*,
    (select jsonb_agg(supply.id order by supply.position)
     from public.event_plan_rows supply
     where supply.event_id = plans.event_id and supply.kind = 'supply'
       and supply.data->>'key' ~ ('^activity\.' || ideas.id || '\.[0-9]+$')) as supply_ids,
    exists (
      select 1 from public.event_plan_rows slot
      where slot.event_id = plans.event_id and slot.kind = 'time' and slot.data->>'key' = 'time.activity.' || ideas.id
    ) as has_time,
    -- One that takes no supplies and runs all party is only in the choices and that time's words.
    ideas.minutes = 0 and not ideas.has_needs and plans.starter->'activities' ? ideas.id and exists (
      select 1 from public.event_plan_rows slot
      where slot.event_id = plans.event_id and slot.kind = 'time' and slot.data->>'key' = 'time.all-party'
    ) as is_chosen
  from plans
  join plan_ideas ideas on ideas.event_type = plans.event_type
)
insert into public.event_plan_rows (id, event_id, kind, position, data)
select
  gen_random_uuid(),
  found.event_id,
  'activity',
  row_number() over (partition by found.event_id order by found.minutes, found.label) - 1,
  jsonb_build_object(
    'label', found.label, 'about', found.about, 'minutes', found.minutes, 'who', null,
    'supplyIds', coalesce(found.supply_ids, '[]'::jsonb), 'key', 'activity.' || found.id
  )
from found
where (found.supply_ids is not null or found.has_time or found.is_chosen)
  and not exists (
    select 1 from public.event_plan_rows made
    where made.event_id = found.event_id and made.kind = 'activity' and made.data->>'key' = 'activity.' || found.id
  );

-- 3. The ready-made times that are an activity's own, or list its supplies.
with uses as (
  select
    slot.id,
    jsonb_agg(distinct activity.id) as activity_ids,
    coalesce(array_agg(distinct supply.id) filter (where supply.id is not null), '{}') as supply_ids
  from public.event_plan_rows slot
  join public.event_plan_rows activity
    on activity.event_id = slot.event_id and activity.kind = 'activity' and activity.data->>'key' is not null
  left join lateral jsonb_array_elements_text(activity.data->'supplyIds') as supply(id) on true
  where slot.kind = 'time' and slot.data->>'key' is not null and not slot.data ? 'activityIds'
    and (slot.data->>'key' = 'time.' || (activity.data->>'key') or slot.data->'supplyIds' ? supply.id)
  group by slot.id
)
update public.event_plan_rows slot
set data = slot.data || jsonb_build_object('activityIds', uses.activity_ids, 'supplyIds', (slot.data->'supplyIds') - uses.supply_ids)
from uses
where slot.id = uses.id;

-- 4. A time for each activity that runs all party, in place of one for them all.
create temporary table all_party on commit drop as
select slot.id, slot.event_id, slot.position, slot.data
from public.event_plan_rows slot
where slot.kind = 'time' and slot.data->>'key' = 'time.all-party'
  and (slot.data->>'label' like 'All party long: %' or slot.data->>'label' = 'Start the activities that run all party')
  and coalesce(slot.data->'supplyIds', '[]'::jsonb) = '[]'::jsonb;

insert into public.event_plan_rows (id, event_id, kind, position, data)
select
  gen_random_uuid(),
  all_party.event_id,
  'time',
  all_party.position,
  all_party.data || jsonb_build_object(
    'label', activity.data->>'label',
    'key', 'time.' || (activity.data->>'key'),
    'activityIds', jsonb_build_array(activity.id),
    'until', 'end',
    -- They go out as guests arrive. One a host moved keeps its time.
    'fromStart', case when jsonb_typeof(all_party.data->'fromStart') = 'number' then 0 end
  )
from all_party
join public.event_plan_rows activity on activity.event_id = all_party.event_id and activity.kind = 'activity'
join public.event_plans plan on plan.event_id = all_party.event_id
join public.events event on event.id = all_party.event_id
join plan_ideas ideas
  on ideas.event_type = coalesce(plan.starter->>'kind', event.event_type)
  and 'activity.' || ideas.id = activity.data->>'key' and ideas.minutes = 0 and not ideas.with_gifts;

delete from public.event_plan_rows slot using all_party where slot.id = all_party.id;

commit;
