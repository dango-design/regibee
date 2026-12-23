---
paths:
  - "src/lib/event-planning*"
  - "src/lib/event-plan-scene*"
  - "src/lib/plan-quick-add*"
  - "src/lib/plan-icons*"
  - "src/lib/ready-plan*"
  - "src/lib/shower-plan*"
  - "src/lib/birthday-plan*"
  - "src/lib/plan-looks*"
  - "src/lib/plan-week*"
  - "src/lib/plan-email-server*"
  - "scripts/plan-pictures/**"
  - "public/planning/**"
  - "src/lib/demo-planning*"
  - "src/lib/actions/event-planning.ts"
  - "src/lib/signup-removals-server.ts"
  - "src/components/event-planning*"
  - "src/components/event-planning/**"
  - "supabase/migrations/*event_plan*"
  - "supabase/migrations/*plan_helpers*"
  - "e2e/event-planning*"
  - "e2e/birthday-planning*"
  - "e2e/plan-helpers*"
  - "mobile/src/components/event/planning/**"
---

# Planning an event

## The Planning tab

- Hosts plan the party on the event's Planning tab: a summary, to-dos, supplies with rental quotes, games and activities, the day's schedule and costs. The places they're considering and the theme, with its board of pictures and links, open from the Summary, since each is decided once. The day-of sheet opens from the Schedule, which also shows the day on a map (`OPENS_FROM`). The rules and their tests are in `src/lib/event-planning.ts`, which has no imports. The tab is `EventPlanningPanel` (`src/components/event-planning-panel.tsx`), with a file per part in `src/components/event-planning`. `EventPlanning` (`src/components/event-planning.tsx`) puts it on the real page.
- Only hosts ever see a plan, and guests see none of it: not the theme, the schedule or the costs. Only the host's page loader reads it (`buildEventPage`, through `getSavedPlan` and `loadEventPlan` in `src/lib/event-planning-server.ts`). A loader for guests must never read `event_plans` or `event_plan_rows`. Showing the theme or the schedule on the invitation would be a new choice for hosts, off until they turn it on.
- Every host sees the tab. Changing the plan takes a host who can plan: every co-host role but "Can view" (`canPlan`, `requireHost` in `src/lib/actions/event-planning.ts`, checked by `src/lib/event-host-roles.test.ts`). That includes the sign-up rows a plan adds and starting a plan. Putting the plan's place or scene on the invitation changes the event, so it takes a host who can edit: for anyone else the tab has no "Put it on the invitation", "Use on the invitation" or "Use it on the invitation too" (`putPlaceOnInvitation` and `applyScene` are null). A view-only co-host, and the support team, gets the parts with nothing to click (`ReadOnly`). The row of parts and the Summary's links to them stay live. The Summary shuts off the rest itself, with `canEdit`.
- Every event has the tab, old and new, until a host hides it with the "Planning tab" switch on Settings (`PlanningRow` in `src/components/event-settings-panel.tsx`). An event with no `event_plans` row gets an empty plan (`NO_PLAN_YET` in `src/lib/event-planning-server.ts`), and nothing is saved until a host changes something. Hosts can use the tab, ignore it or hide it.
- An event with a ready-made plan has a card for it on its Overview (`PlanStarter`, `ReadyPlanCard`) until a host starts the plan, or shows or hides the tab (`planStarted`: the event has an `event_plans` row), and until the day has passed. It comes before the RSVPs card until the event has a guest, since there are no replies to read yet. "See the plan" calls `showPlanningTab`, which saves the row, so the card goes once it's been opened. The phone app has the same card and switch (see "The phone app").
- Turning the switch off hides the tab from every host and keeps the whole plan (`event_plans.hidden`, `20261219222544_event_plan_hidden.sql`). It saves the row if there isn't one yet. Rows the plan put on the sign-up sheet stay there, and guests can still sign up. While it's hidden, the page gets no plan (`planHidden` in its place), and the Overview offers no ready-made plan's card. Turning it on brings the same plan back. The switch says "Your plan is saved" only when something is on the plan (`isAnythingPlanned`, sent as `anythingPlanned`), since hiding a tab nobody used saves a row too. Right after a change, the open tab says so itself (`plannedOnTab`), before the page has the saved plan.
- The Summary opens with the countdown over the theme's picture (`Hero`): the invitation scene named like the theme (`sceneForTheme`), or the scene the invitation has. Below it are the place, the guests, the theme and the costs. Notes are folded to their titles.
- The tab doesn't say that only hosts see it. Guests see none of the event's host page, so a line on one tab makes the others sound public.
- The open part is in the address as `?part=`, so a reload keeps it and Back returns to the one before.
- To-dos are listed by when they're due: past due, this week, next week, later, after the party (`todosByWhen`). Each says its date and how long before the party that is, in days up to 20 and in weeks past that (`timingLabel`, `useLead`).
- Each list, and the Summary, can show one person's things, or what nobody has (`WhoseFilter`, `shownBy`). The choice is kept while moving between parts. It lists the hosts and everyone named on the plan (`planPeople`), and shows nothing when that's one person. Something added while it's on one person is theirs.

## Games, activities and links

- An activity (`Activity`) says how it works, how long it takes, who runs it and the supplies it needs. 0 minutes runs all party. An event with a ready-made plan has ideas to pick from (`ActivitiesDialog`). Any other event offers a few common ones.
- Write a thing once and link to it. A time on the schedule names its activities, and gets their supplies and the person who runs it through them (`suppliesAt`, `runsTime`). Don't copy an activity's supplies onto the time.
- A time named after its activity is renamed with it (`withActivity`). Removing an activity takes the times that are only for it, and the supplies only it needs, unless someone has got one, has it, paid for it or asked guests for it (`goesWithActivity`). On a ready-made plan it also comes off the choices, so pens and prizes are counted again.
- Something that stays out, like a photo corner, is a time with `until`: `"end"` for when the party ends, or a time of its own. It's one row like any other, at the time it's put out, since it's about as much work for a host as any other. A green line then runs down the side for each thing that's out, and the first time at or after it's put away shows it under "Put away" (`dayRows`, `Rail`). Don't give it a taller row or a section of its own.
- An activity that runs all party gets such a time when it's put on the schedule, at the party's start (`timeForActivity`, `activityTime`). Changing its length changes its time too (`withActivity`).
- The boxes that pick supplies or activities can add one that isn't on the plan yet (`LinkPicker`).
- A link to a row on another part is a `LinkedChip`. Pass `from`, the row it's on. `go` opens the linked row, which sits in the middle of the window with a ring around it and a link back (`OpenRow`, `useOpenFromLink`). A filter that would hide the row goes back to everyone. Don't scroll to the top of the part when a link names a row.

## Icons

- Every to-do, supply, activity, time and cost has a small icon on a color, picked from its words (`planIcon` in `src/lib/plan-icons.ts`, drawn by `IconTile` in `src/components/event-planning/icons.tsx`). Hosts don't choose one and nothing is saved. The first rule that fits wins, so put a narrow one above a wide one.
- The colors mean the same in every list: food, decorations, games, the place, people, gifts and the day. A supply takes its heading's color, and an activity is always the games' color.
- An icon never stands alone. The words are beside it, or in `title` and for a screen reader where a row shows only icons (`Things`).
- Nothing without alcohol gets a wine glass. A test checks it.
- A closed row keeps to its name, its date or time, its icons and its person. A note shows only that there is one. Put anything else in the open row.
- Supplies are tiles (`SupplyTile`). An open one takes the whole width.

## Changing things on the tab

- Nothing on the tab has a Save button. A pick is kept as it's made, and words when the host leaves the field (`useDraft` in `controls.tsx`), so guests never see half a name on the sign-up sheet. Don't add a form with Save and Cancel.
- A click on a row opens it where it is (`OpenRow` in `rows.tsx`). What hosts set most, the date and the person, can be set on the closed row too. Anything else goes in the open row, as a chip that opens a small box (`ChipPopover`). Escape closes the box, then the row, and the keyboard goes back to the row. The button that closes a row says "Close". "Done" reads as finishing the to-do.
- Set only the fields that changed, on the plan `update` hands you. The plan from `usePlan()` has dates and times worked out, and saving those would fix them in place.
- The Summary is for doing things, not only for numbers. "Next up" and "Still to get" use the same rows as To-dos and Supplies.
- An add line (`QuickAdd`) keeps the cursor after Enter, and adds each line of a pasted list. It reads what's typed (`src/lib/plan-quick-add.ts`): a date and `@name` for a to-do, a count and a price for a supply, a length for an activity, a time for the schedule. It shows what it read before adding, with an X to keep the words as typed.
- A to-do that's ticked stays for a moment, then moves under Done (`useSettling`). Ticking one that covers supplies offers to mark them as got, in a toast.
- A supply nobody brings shows whoever has an open to-do for it (`suppliedBy`), and doesn't count as having no one.
- An empty list offers a few things most parties have, each added with one tap. An event with a ready-made plan offers that first.

## The map

- The Schedule has a switch between its list and a map of the place from above (`ScheduleTop` in `src/components/event-planning/schedule-top.tsx`). The map is `?part=map`: `PlanMap` in `map.tsx`, drawn by `VenueBoard` in `map-board.tsx`. What it does is in `src/lib/event-planning-map.ts`, with tests.
- A host starts from a ready-made shape (`VENUE_SHAPES`), then renames, moves and resizes its areas. Starting over from another shape asks first once an area was changed, and moves what's on the map to the area most like its old one.
- Nothing is in feet. The map's units are about a foot, but the page never says so: few hosts know the size of their yard, and a wrong number would make a check of what fits wrong too.
- A thing on the map is a supply or a spot with a name of its own. It keeps a list of stops (`MapStop`): where it is from one time on the schedule until its next stop. A stop with no time (`at: null`) is from before the first one. So something just added is out all day, and a party where nothing moves needs one map.
- Moving something while a time is picked moves it from that time on, and leaves its later stops. At the first time, it changes where it starts the day. Something just put on the map moves for the whole day until the host picks something else (`settling`).
- What differs from the time before is the list of what to move (`movesBy`). A move shorter than `NUDGE` isn't on it.
- Six chairs go on at a time, around a table that has none. A table takes the chairs around it along. Only chairs that aren't stacked count as seats.
- What a thing looks like goes by the words in its name (`lookOf`), so nothing about it is saved. A supply with a plain box waits behind "Show more" in the list.
- A supply that's removed comes off the map, and a time that's removed takes its stops with it (`tidyMap`, on every change and on reading).
- A drag is drawn from the page's own state and is one change when it's let go, so it's one save and one Undo. Undo puts back only the rows that change touched (`undoMap`), so another host's changes stay.
- A host who can't plan gets the map as a picture, and can still go through the times. So the Schedule and the map sit outside `ReadOnly` in the panel, and shut off the rest themselves.

## The day-of sheet

- One page for whoever helps on the day, who may be no host and have no account (`PlanDaySheet` in `src/components/event-planning/day-sheet.tsx`, at `?part=sheet`). It opens from the Schedule, and from "The day" on the Summary, once there's a time on the schedule.
- A host hands it out: Print, or Share on a phone, which is "Copy as text" on a computer. It has no page of its own, and the text has no link in it. Don't add a public link: guests must never see the plan.
- What's on it is worked out in `src/lib/event-planning-sheet.ts` (`daySheet`, `daySheetText`): the schedule with who runs each time, what each person brings, what they do that day, the place with its address, the notes a host picked, and a map for each time something moves, with what to move. A time names its games when its own words don't. Never add money to it: no cost, estimate, quote or who paid. Notes on a supply or a to-do stay off too, since hosts write prices there.
- It names everyone in full, the host who prints it too. Use `nameOf`, not `label`, which says "Me".
- Someone brings a supply when it's down to them, when they signed up for it, or when they have a to-do to get it, ticked or not. A to-do is on the sheet when it's open, and due that day or has no date.
- The maps start a page of their own, so the rest still fits on one. The same moves are in the text that's copied.
- Supplies still to get that nobody has aren't on it. A line above the sheet, which doesn't print, says how many.
- The place is the invitation's, since guests go there. The plan's picked place shows only while the invitation has none.
- A note is picked with a chip above the sheet and saved on the note (`onSheet`), off until a host turns it on. A host who can't plan prints the notes the others picked. The support team sees the sheet with Print and Copy shut off (`canShare`).
- Printing hides the rest of the page with a `<style>` that's there only while the sheet is open (`PRINT_ONLY_THE_SHEET`). Its sizes are in `em`, and a long sheet prints in smaller type (`isFull`). A shower with 15 times, every supply handed out and every note picked fits one page, on Letter and A4. 30 times with all of that takes two.

## Helpers

- The Summary's "Helpers" lists everyone on the plan but the viewer, with what each has to do and get, their times on the day and the notes that are for them. It's there for any plan, not only a ready-made one. The rules and their tests are in `src/lib/event-planning-helper.ts`, which the phone app shares.
- A host sends a helper their part as text (`helperText`): Send opens the phone's share sheet, and a computer copies it. It takes a host who can plan, since it saves when it was sent. The others can open a part and read it. A helper may have no account, so the text has no link and collects nothing. Don't add a public page for it: guests must never see the plan.
- Never put money in it: no cost, estimate, quote or who paid. A note a host wrote stays off too, since hosts write prices there. A supply's note goes in only while it's still the ready-made plan's own words.
- A ready-made plan says which of its notes a helper needs, such as the foods to skip, with `tell` on the note (`src/lib/ready-plan.ts`). It goes to whoever has the part `tell` names.
- `event_plans.handed_out` keeps the date a host sent each person their part and a short mark of what it said (`handOut`, `20261223064756_plan_helpers_and_weekly_email.sql`), never the text. The row then says "Sent Mar 1", or "Changed since Mar 1" when the mark differs now. Ticking something off isn't a change. Regibee knows only that a host shared or copied it, so don't write that the helper got it.
- "Plan it again" brings along who has each part, when they're on the new event too, and leaves `handed_out` behind: nobody has been sent the new plan.

## The weekly email

- On Mondays before the party, each host who can plan gets an email with everyone's open to-dos that are past due or due by Sunday, and whose each one is. A week with nothing due sends nothing. The rules and their tests are in `src/lib/plan-week.ts`, the sending is in `src/lib/plan-email-server.ts`, and the email is `planWeekHtml`. `openTodosDueBy` (`src/lib/host-todos.ts`) picks the to-dos, for this and "Needs you".
- The daily event job sends it (`/api/cron/event-reminders`). Monday goes by the event's time zone. `event_plans.todos_emailed_for` holds the Monday it was sent for, and is set before the emails go, so two runs can't both send it. A Monday the job missed can be sent with `?plans_at=<time>` on the same address, which the tests use too.
- Helpers and guests never get it. A hidden tab, a cancelled event, an event with no date and a suspended account send none. It has no costs in it.
- Each account turns it off on its Account page (`profiles.plan_emails`, `setPlanEmails`), on the website and in the app.

## The ready-made plan

- A baby shower's plan and a birthday's, an adult's or a kid's, come filled in: to-dos with dates, the day's schedule, a menu, supplies, activities, a theme and notes. While nothing is on the plan, the Summary shows it with every choice already made, so a host can use it as it is (`ReadyPlanSetup` in `src/components/event-planning/ready-plan.tsx`). Nothing is saved until they do. "Change the plan" on the Summary opens it again later. See "The setup screen".
- Each kind of event has a `ReadyPlanKind` (`src/lib/ready-plan.ts`): its choices, themes, activities and title, and what makes the plan from the host's choices. `src/lib/ready-plans.ts` lists them by the event's type. The tab, the setup screen and the Overview's card work from that, and name no kind of event. To add a kind, write its file and list it there.
- "Who's hosting" can be the person the party is for, friends or family, or both (`hostsField`). It only changes a few to-dos and words. It starts from a guess (`hostingFrom` in `src/lib/ready-plans.ts`): the person it's for is hosting when a host owns a list on the invitation, or a host's first name is in the event's title. The page gets only whether the owner or a co-host owns each list (`ownedBy`), never the owner's id. A list for a child counts as nobody's. Friends or family on their own can make it a surprise, which also changes the start of the day.
- A shower asks "How much do you want to do?" first (`effort`). "Keep it easy" orders the food, has one row to order it from (`food.trays`) and one for plates and cups (`ware.all`), and drops the to-dos a party can do without. A plan with no answer saved is a full one, so older plans don't change. Changing it also changes who makes the food and the activities, unless the host picked their own (`withEffort`). Every supply to buy must still be on a to-do, and a test checks it. Birthdays don't ask yet.
- "What has to be there?" and "What would you skip?" are a shower's own step, "Must-haves" (`wants`), which a kind without them doesn't have. Each has common answers that change the plan, such as a time for a group photo or no games, and a field for the host's own words. A typed thing that has to be there is a high-priority to-do, with a key made from its words (`wordsKey`), so taking one away leaves the others alone. Both lists are also notes. "Opening gifts in front of everyone" is the Gifts choice, not one of its own.
- A host who plans it for someone else can send them those questions as text (`questions` on the kind): the parents, or their partner when it's a surprise. It has no link and the answers aren't collected: the host types them in. Don't add a page for it without a new look at who could open it.
- A shower or an adult's birthday of "4+ hours" is as long as the invitation says, up to 12. A shower's runs like a three-hour one and ends with time to talk.
- What's in a shower's is in `src/lib/shower-plan.ts` (`showerPlan`). An adult's birthday (`birthdayPlan`) and a kid's (`kidsPlan`) are in `src/lib/birthday-plan.ts`. They're fixed words and numbers, with no AI and no outside service. Each file says where its amounts, dates and health advice come from.
- Read the pages a file names again before changing its safety advice or a dish, and move its date: the CDC's and FDA's listeria pages for a shower (`FOOD_SAFETY_CHECKED`), and the pages on choking, balloons, allergies and water for a kid's birthday (`SAFETY_CHECKED`).
- A kid's plan never has a food that chokes on it when the guests are 5 or younger, and no latex balloons when they're 8 or younger. Each activity says which ages it's for (`ages`), and a host is only offered those. The tests check the food and the balloons.
- A kid's birthday starts with the age in its title, such as "Jordan's 6th Birthday" (`ageInTitle`). Changing the age, or anything else, also changes the choices that usually go with it: how long, whether parents stay, how many adults and the activities. One the host picked stays (`withKidsUsual`).
- An adult's birthday has beer and wine on it to start with, unless the title's age is under 21. A plan with alcohol always has the note and the to-do about getting home.
- Each row it adds has a `key`, such as `food.cake`. Never change one: saved plans find their rows by it. A row that means the same in two kinds of plan has the same key. `isDoneAlready` and `TODO_TABS` go by those keys for every kind.
- `withReadyPlan` (`src/lib/ready-plan.ts`) puts it on the plan and changes it later. It makes the plan for the old choices and for the new ones, and changes only what differs. So what a host edited stays, one field at a time. What they removed stays gone. What isn't needed any more goes only if nobody has touched it. A row on the sign-up sheet is never changed, since guests see it.
- The choices are saved in `event_plans.starter` (`20261219223659_event_plan_starter.sql`), with the kind they're for. The kind's `read` reads them and fills in anything missing. When an event changes its type, such as from a birthday to a kid's birthday, the tab offers the new kind's plan, which replaces the old one by the same rules (`planFromStarter`).
- A to-do has `timing` (days before the party) and a time has `fromStart` (minutes after it starts) in place of a fixed date or time. `planOnDay` works them out when the plan is shown, so they move when the event does. A `due` or `time` saved beside them is ignored. Use the plan `usePlan()` gives for anything shown. A date or time a host sets replaces them.
- When the party is less than eight weeks off, `dueDate` squeezes the early dates into the time left, so a new plan never starts with to-dos past due.
- Some to-dos are done once the event has something, like a date or a sent invitation (`isDoneAlready`). They show ticked, with nothing to click. The one about allergies goes by the words of the RSVP's questions (`asksDiet`), since the ready-made question is saved as the same kind as a meal choice. A new shower's RSVP asks it, as a kid's birthday's does (`defaults` in `src/lib/occasions.ts`). `TODO_TABS` links a to-do to the tab where it's done.
- `estimate` on a supply is a rough guess at its cost. Always show it with "about". It counts toward `likelyTotal` until the supply has a real `cost`, and never toward what hosts owe each other.
- Linking a registry or a wishlist emails its owners. So the plan for a surprise says to put its link in the gift note instead.
- It never asks guests for anything by itself, except a potluck's dishes when a host ticks "Put the dishes on the sign-up sheet".
- When more people are coming than it was made for, or clearly fewer once everyone has answered, the Summary and Supplies offer to change the amounts (`HeadcountNotice`). A kid's birthday counts kids and adults apart (`resizeKids`).

## The setup screen

- It goes a step at a time: the basics, what has to be there (a shower only), the look, food, gifts and games, who's helping, and the day. "Use this plan" is on every step, because a host doesn't have to decide anything now. "See the whole plan" shows all of it as cards that open the same choices, and "Change the plan" starts there. The first step's welcome (`Welcome`) is short, and beside the choices on a wide window, so the first choice shows without scrolling on a laptop. Keep words few: it replaced a page with about 800 of them.
- What a host has picked so far is a `SetupDraft`, kept by the tab and not by the setup, so opening To-dos and coming back loses nothing. It isn't saved. "Use this plan", "Update the plan" and Cancel clear it, and so does another host saving the plan first.
- A kind's `fields` say which step each choice is on (`step`) and how it looks (`look`), so the screen names no kind of event. The steps are in `ready-steps.tsx`, the day in `ready-day.tsx` and the shared pieces in `ready-parts.tsx`.
- "How long" shows the times each length makes, from the event's start. When the plan's length isn't the invitation's, it says what the invitation says. It never changes the invitation.
- The look can be any invitation picture, one set of colors, or the host's own name and colors (`src/lib/plan-looks.ts`). A kind's own themes have words written for it, and the other pictures get `SCENE_LOOKS`. A new scene needs a line there, and a test fails without one. Kids' parties can pick any of them, so no flames or small things in those words.
- "Use it on the invitation too" is off until a host turns it on, since guests see it. It's done when they use the plan.
- Every activity has a picture, a sentence (`about`) and three steps (`how`). The pictures are in `public/planning`, drawn by `scripts/plan-pictures/draw.mjs`. Show nothing on one that the plan itself rules out, such as popcorn at a small kid's party.
- "Who's helping?" gives a whole part of the plan to one person: food, decorations and plates, games, or setting up (`HELPER_PARTS` in `src/lib/ready-plan.ts`). It lists only the parts this plan has (`helperParts`). The choice is saved as `helpers` in the plan's choices, and `withHelpers` puts the person on that part's to-dos, supplies, activities and times. A to-do or a supply finds its part by its key or heading (`partOfTodo`, `partOfSupply`, `partOfTime`), so give a new row one of those, or it stays with the hosts. Nobody hears about it until a host sends them their part.
- On the day's timeline a longer part is taller, but not to scale: its height goes by the square root of its minutes (`partHeight`). Four hours is under three times as tall as 30 minutes.
- What a host changes there is saved with the choices: the rows they untick (`off`), how long a part takes (`lengths`) and the order (`order`). `tuned` (`src/lib/ready-plan.ts`) works on the finished plan, so no kind has to know about them. Time left over always goes to talking, before the goodbyes.

## How a plan is saved

- A plan is one row in `event_plans` and one row per thing in `event_plan_rows` (`20261218230543_event_plans.sql`, and `20261220053125_event_plan_activities.sql` for activities, which also gave plans saved before it their activities): a to-do, a supply, a time, an activity, a place, a rental company, a cost, a note, a picture, an area of the map or a thing on it. `kind` says which, and `data` holds it as JSON. Each thing is its own row so two hosts changing different things at once don't undo each other.
- A new kind goes in the `kind` check on the table. A migration that changes that check has to keep every kind that's there, including one from a branch that isn't merged yet, or running it second takes that kind away. All the limits together stay under 1,000 rows, the most the API returns at once (`PLAN_ROW_LIMITS`).
- The page makes each new row's id, so a new to-do can name a new supply in one save. It keeps the whole plan in memory, shows a change at once, and about a second later sends only the rows and fields that differ from what the server has (`planChanges`, `saveEventPlan`). After a save the page's fresh plan replaces the one on screen, unless a newer change is waiting.
- The server cleans every row on the way in and on the way out (`cleanPlanRow`, `cleanPlanFields`, `planFromSaved`), as it does for RSVP questions. A new field goes in the type and in the cleaner, or it's dropped. An id from another event's plan is refused (`applyPlanChanges`).
- Rows link by id inside `data`: a to-do names the supplies it covers, a place the supplies it comes with, a time the activities and supplies it uses and the area it happens in, an activity the supplies it needs, and a thing on the map its supply and the times it moves at. A link to a row that's gone is dropped when the plan is read, so removing a supply needs no other row changed.
- A person on a row is a key: `host:<account id>`, `guest:<guest id>`, or a name someone typed. The page gets a name for each key (`EventPlanPage.people`). A save may only name the event's hosts and guests, or someone the plan names already. A guest taken off the event comes off the plan. Someone who stopped hosting keeps their name on what they paid for.
- Costs are only added up and split evenly (`costLines`, `splitCosts`). Regibee doesn't handle the money, and the Costs part says so.

## What a plan changes elsewhere

- A supply or a to-do can ask guests ("Ask guests to bring it", "Ask guests to help"). The server then gives it a row on the event's sign-up sheet, starting the sheet when there is none, and keeps the row's name and count in step (`signupAsk`). Two canopies ask for two guests. One for each person, or more than ten of something, asks for one guest, with the number in the row's name. The plan's row keeps the sign-up row's id as `signupItemId`, which only the server sets. A row whose sign-up row was removed on the Sign-ups tab reads as not asking.
- When a row stops asking, or is removed, its sign-up row goes too, and guests who had signed up get the same email as a removal on the Sign-ups tab (`tellSignupsRemoved` in `src/lib/signup-removals-server.ts`). So the tab asks first and says who gets an email (`signupGoes`).
- Picking a place only changes the plan: its supplies count as covered. It goes on the invitation when a host clicks "Put it on the invitation", which saves through the page's settings (`EventSettingsProvider`), so the page then asks whether to tell guests. Don't change the event's place from the plan any other way.
- The theme offers an invitation scene whose name shares a word with the theme's (`sceneForTheme` in `src/lib/event-plan-scene.ts`). "Use on the invitation" changes only the scene (`putSceneOnInvitation`, `withScene`), and guests see it at once.
- Board pictures upload like an invitation's picture, to the event's own folder in the `event-images` bucket (`uploadEventImage`), so only a host who can plan can add one (`can_manage_event`). The board shows no picture from anywhere else, and removing one deletes its file.
- "Plan it again" copies the plan when the host ticks "Planning tab" (`copyPlan` in `src/lib/event-planning-copy.ts`, with tests, and `copyEventPlan` in `src/lib/event-planning-server.ts`). Every row gets a new id, and the links between rows are kept. A new link from one row to another has to be added to `copyPlan`, or the copy points at the old event's row.
  - What happened last time stays behind: to-dos are "Not started", supplies aren't got, and no cost, payer or "other cost" comes along. A place's price and a rental company's do, since that's what they charge.
  - A to-do's own date moves as far as the event does. One with `timing` counts from the new date, with `since` set to today, so none starts past due.
  - Only people on the new event stay on a row. A guest's key becomes their new one. A row asks guests only when the sign-up sheet came along, and then names its new sign-up row (`copySignupSheet` returns them). So the plan is copied after the guests, the hosts and the sheet.
  - Uploaded board pictures stay behind, since the board shows only files from the event's own folder. A link stays, without its picture.
  - A hidden tab isn't offered, and stays hidden on the copy.
- The Overview's "Needs you" has one line for the viewer's own open to-dos that are past due or due within three days (`hostPlanning`, `planTodosDue` in `src/lib/host-todos.ts`). It opens To-dos. Every role can have one, since every host sees the plan. On an event with one host, a to-do with nobody on it is theirs. Once the party is over, only to-dos for after it count. There's no line while the tab is hidden or the event is cancelled.

## The phone app

- The app's Planning tab is `PlanningPanel` (`mobile/src/components/event/planning/planning-panel.tsx`), with a file per part beside it. It has every part the website has: the Summary, the places and the theme, to-dos, supplies with rental quotes, activities, the schedule with its map and the day-of sheet, costs and the ready-made plan's setup. It follows the same rules: it shares `src/lib/event-planning.ts`, `event-planning-map.ts`, `event-planning-sheet.ts`, `event-plan-scene.ts`, `event-planning-helper.ts`, `ready-plan.ts`, `ready-plans.ts`, `plan-looks.ts`, `plan-quick-add.ts` and `plan-icons.ts`, and saves through the same actions (`eventPlanning.saveEventPlan`, `showPlanningTab`, `putSceneOnInvitation`). `PlanProvider` (`plan-context.tsx`) saves the way the website's panel does: only what changed, a moment later. When the app does something the website does, use the shared function, not a copy.
- The open part isn't kept when the event's screen closes, unlike the website's `?part=`. The place, the theme, the map and the sheet go back to the part they open from with a link at the top (`OPENS_FROM`).
- A row opens where it is, and a choice opens the app's sheet. A link to a row on another part (`LinkChip`, with `from`) opens it in the middle of the screen with a ring and a link back (`OpenRow` with `id`, through `reveal`).
- "Put it on the invitation" saves the place through `events.updateEventSettings`, then asks whether to tell guests (`ChangeNoticeDialog`), as the event form does. It and "Use on the invitation" change the event, so a host who can only plan doesn't get them (`putPlaceOnInvitation` and `applyScene` are null, as on the website). Board pictures upload to the event's folder like an invitation's picture (`uploadEventImage` in `mobile/src/lib/photos.ts`). The app has no color picker: a theme's color comes from `THEME_COLOR_PRESETS` or is typed as a hex code.
- Rental quotes are a card per company under Supplies, since a phone has no room for the website's table.
- The map (`map.tsx`, drawn by `map-board.tsx`) is plain views, with no SVG, so it ships in an over-the-air update. A tap picks a thing or an area, and what to do with it is under the map. A thing or an area's name is dragged with `react-native-gesture-handler`, and the drag is one change when it's let go. An area's size changes from its corner once it's picked. Screen readers get "Move left" and the like in place of the arrow keys. The day-of sheet draws the same board.
- The Summary has the same Helpers, and Send opens the share sheet. On an iPhone, closing the sheet without sharing doesn't count as sent. Android doesn't tell the app, so there it does.
- The day-of sheet (`day-sheet.tsx`) shows the page with the chips that pick its notes, and goes out through the phone's share sheet as text (`daySheetText`). It can't be printed from the app.
- The ready-made plan's setup goes a step at a time with pictures, as on the website (`ready-setup.tsx`, `ready-steps.tsx`, `ready-day.tsx`, `ready-parts.tsx`). A card on "See the whole plan" opens its step. A part of the day moves with Earlier and Later, not by dragging. The party clock on "How long" is left out, since it needs SVG.
- The ready-made plan's card is on the app's Overview (`plan-starter.tsx`), and the "Planning tab" switch on its Settings. As on the website, a host who can plan changes the plan and opens the card (`canPlan` in `PlanProvider` and on the event screen), and the switch takes a host who can edit. Both show only when the server sends `plan`, so an older server and the app's demo have neither. App builds from before every event had the tab show it too, since they show it whenever the server sends `plan`.
- A change to a part on the website needs a look at the same part in the app.

## The demo

- The demo page has no Planning tab, and no switch for it on Settings. Its story "Ready Made Plan" shows the tab with nothing on it yet. The setup screen's other steps are in "Components/Event Ready-Made Plans". The birthdays' are in `src/components/event-planning-panel.stories.tsx`. "Planning" and the ones named after a part show the panel with a sample plan (`src/lib/demo-planning.ts`) and no saving. The map's stories use the same plan with a place drawn (`demoPlanWithMap`). There, people are plain names, and a row that asks guests gets a sign-up row in the page (`demoPlanSignup`).
