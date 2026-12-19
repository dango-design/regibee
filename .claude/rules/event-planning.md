---
paths:
  - "src/lib/event-planning*"
  - "src/lib/event-plan-scene*"
  - "src/lib/demo-planning*"
  - "src/lib/actions/event-planning.ts"
  - "src/lib/signup-removals-server.ts"
  - "src/components/event-planning*"
  - "src/components/event-planning/**"
  - "supabase/migrations/*event_plan*"
  - "e2e/event-planning*"
---

# Planning an event

## The Planning tab

- Hosts plan the party on the event's Planning tab: a summary, the theme with a board of pictures and links, the places they're considering, to-dos, supplies with rental quotes, the day's schedule and costs. The rules and their tests are in `src/lib/event-planning.ts`, which has no imports. The tab is `EventPlanningPanel` (`src/components/event-planning-panel.tsx`), with a file per part in `src/components/event-planning`. `EventPlanning` (`src/components/event-planning.tsx`) puts it on the real page.
- Only hosts ever see a plan, and guests see none of it: not the theme, the schedule or the costs. Only the host's page loader reads it (`buildEventPage`, through `getSavedPlan` and `loadEventPlan` in `src/lib/event-planning-server.ts`). A loader for guests must never read `event_plans` or `event_plan_rows`. Showing the theme or the schedule on the invitation would be a new choice for hosts, off until they turn it on.
- Every host sees the tab. Changing the plan takes a host who can edit the event, like the sign-up sheet, which a plan can add rows to (`requireHost` in `src/lib/actions/event-planning.ts`, checked by `src/lib/event-host-roles.test.ts`). Anyone else, and the support team, gets the parts with nothing to click (`ReadOnly`). The Summary and the row of parts stay live, since they only open things.
- The tab shows once a host starts a plan, with "Start planning" on the Overview (`PlanStarter`) or the "Planning tab" switch on Settings (`PlanningRow` in `src/components/event-settings-panel.tsx`). Both call `showPlanningTab`. The phone app has no Planning tab yet, so its Settings has no switch.
- Turning the switch off hides the tab from every host and keeps the whole plan (`event_plans.hidden`, `20261219222544_event_plan_hidden.sql`). Rows it put on the sign-up sheet stay there, and guests can still sign up. While it's hidden, the page gets no plan (`planHidden` in its place), and the Overview doesn't offer "Start planning". Turning it on brings the same plan back.
- The tab doesn't say that only hosts see it. Guests see none of the event's host page, so a line on one tab makes the others sound public.

## How a plan is saved

- A plan is one row in `event_plans` and one row per thing in `event_plan_rows` (`20261218230543_event_plans.sql`): a to-do, a supply, a time, a place, a rental company, a cost, a note or a picture. `kind` says which, and `data` holds it as JSON. Each thing is its own row so two hosts changing different things at once don't undo each other.
- The page makes each new row's id, so a new to-do can name a new supply in one save. It keeps the whole plan in memory, shows a change at once, and about a second later sends only the rows and fields that differ from what the server has (`planChanges`, `saveEventPlan`). After a save the page's fresh plan replaces the one on screen, unless a newer change is waiting.
- The server cleans every row on the way in and on the way out (`cleanPlanRow`, `cleanPlanFields`, `planFromSaved`), as it does for RSVP questions. A new field goes in the type and in the cleaner, or it's dropped. An id from another event's plan is refused (`applyPlanChanges`).
- Rows link by id inside `data`: a to-do names the supplies it covers, a place the supplies it comes with, a time the supplies it uses. A link to a row that's gone is dropped when the plan is read, so removing a supply needs no other row changed.
- A person on a row is a key: `host:<account id>`, `guest:<guest id>`, or a name someone typed. The page gets a name for each key (`EventPlanPage.people`). A save may only name the event's hosts and guests, or someone the plan names already. A guest taken off the event comes off the plan. Someone who stopped hosting keeps their name on what they paid for.
- Costs are only added up and split evenly (`costLines`, `splitCosts`). Regibee never handles the money, and the Costs part says so.

## What a plan changes elsewhere

- A supply or a to-do can ask guests ("Ask guests to bring it", "Ask guests to help"). The server then gives it a row on the event's sign-up sheet, starting the sheet when there is none, and keeps the row's name and count in step (`signupAsk`). The plan's row keeps the sign-up row's id as `signupItemId`, which only the server sets. A row whose sign-up row was removed on the Sign-ups tab reads as not asking.
- When a row stops asking, or is removed, its sign-up row goes too, and guests who had signed up get the same email as a removal on the Sign-ups tab (`tellSignupsRemoved` in `src/lib/signup-removals-server.ts`). So the tab asks first and says who gets an email (`signupGoes`).
- Picking a place only changes the plan: its supplies count as covered. It goes on the invitation when a host clicks "Put it on the invitation", which saves through the page's settings (`EventSettingsProvider`), so the page then asks whether to tell guests. Don't change the event's place from the plan any other way.
- The theme offers an invitation scene whose name shares a word with the theme's (`sceneForTheme` in `src/lib/event-plan-scene.ts`). "Use on the invitation" changes only the scene (`putSceneOnInvitation`, `withScene`), and guests see it at once.
- Board pictures upload like an invitation's picture, to the event's own folder in the `event-images` bucket (`uploadEventImage`), so only a host who can edit can add one. The board shows no picture from anywhere else, and removing one deletes its file.
- "Plan it again" doesn't copy the plan yet.

## The demo

- The demo page has no Planning tab, and no switch for it on Settings. Its story, "Planning", shows the panel with a sample plan (`src/lib/demo-planning.ts`) and no saving. There, people are plain names, and a row that asks guests gets a sign-up row in the page (`demoPlanSignup`).
