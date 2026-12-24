---
paths:
  - "src/app/*/dashboard/events/**"
  - "src/app/host-invite/**"
  - "src/app/demo/_components/demo-event-*"
  - "src/lib/actions/events.ts"
  - "src/lib/actions/event-comments.ts"
  - "src/lib/actions/event-messages.ts"
  - "src/lib/actions/event-sends.ts"
  - "src/lib/actions/guest-tags.ts"
  - "src/lib/actions/signups.ts"
  - "src/lib/actions/places.ts"
  - "src/lib/event-host-roles*"
  - "src/lib/shown-hosts*"
  - "src/lib/event-steps*"
  - "src/lib/edit-event-sections*"
  - "src/lib/event-tabs*"
  - "src/lib/event-gifts*"
  - "src/lib/host-todos*"
  - "src/lib/plan-again*"
  - "src/lib/events*.ts"
  - "src/lib/event-links*"
  - "src/lib/link-names*"
  - "src/lib/occasions*"
  - "src/lib/place*"
  - "src/lib/exchange-addresses*"
  - "src/lib/gift-exchange*"
  - "src/lib/invitation-page*"
  - "src/components/event-manage-view*"
  - "src/components/event-tabs*"
  - "src/components/event-co-hosts*"
  - "src/components/event-settings-panel*"
  - "src/components/event-setting-editors*"
  - "src/components/event-details-card*"
  - "src/components/event-gift-settings*"
  - "src/components/setting-rows*"
  - "src/components/gift-note-field*"
  - "src/lib/event-setting-fields*"
  - "src/lib/event-form-data*"
  - "src/components/event-overview*"
  - "src/components/event-invitation-thumb*"
  - "src/components/detail-row*"
  - "src/components/plan-again-dialog*"
  - "src/components/events-overview*"
  - "src/components/event-form*"
  - "src/components/event-actions-menu*"
  - "src/components/event-host-band*"
  - "src/components/event-card*"
  - "src/components/event-gifts-panel*"
  - "src/components/event-cancelled-banner*"
  - "src/components/event-detail-actions*"
  - "src/components/event-group-gifts*"
  - "src/components/hosted-by-field*"
  - "src/components/hosted-by-group*"
  - "src/components/signup-sheet*"
  - "src/components/place-*"
  - "src/components/address-fields*"
  - "src/lib/address-parts*"
  - "src/components/plan-picker*"
  - "src/components/exchange-manager*"
  - "src/components/guest-wish-lists*"
  - "mobile/src/app/event-form*"
  - "mobile/src/app/events/**"
  - "mobile/src/app/*/events/**"
  - "mobile/src/components/event/host*"
  - "mobile/src/components/invitation/hosted-by-group*"
  - "mobile/src/components/event/overview-panel*"
  - "mobile/src/app/event-plan-again*"
  - "mobile/src/components/event/settings-panel*"
  - "mobile/src/components/event/setting-rows*"
  - "mobile/src/lib/event-form-parts*"
  - "mobile/src/components/event/place-fields*"
  - "mobile/src/components/place-suggestions*"
  - "mobile/src/components/address-fields*"
  - "mobile/src/components/event/occasion-picker*"
  - "mobile/src/components/event/exchange-panel*"
  - "mobile/src/components/event/gifts-panel*"
  - "mobile/src/components/event/signup-panel*"
  - "e2e/co-host-*"
  - "e2e/hosted-by*"
  - "e2e/new-event*"
  - "e2e/event-host-page*"
  - "e2e/event-settings*"
  - "e2e/everyone-gives*"
---

# Hosting an event

## Events without gifts

- Many events have no gifts: a potluck, a game night, a retirement lunch. Each occasion in `src/lib/occasions.ts` says whether guests usually bring them (`gifts`). Read it with `usuallyHasGifts`.
- For an occasion without gifts, the New picker skips "How do gifts work?", the event form puts its Gifts step last, after the RSVPs (`newEventSteps` in `src/lib/event-steps.ts`), and the host's event page has no Gifts tab until the host adds something: its Overview shows one "Add a gift list or note" link instead. The phone app shows the link in place of its Gifts card.
- The guest page (`src/components/event-invitation.tsx`) shows gift sections only when the event has gifts. Its top is about the event: the name, a countdown, a button to the RSVP form and the details.

## Event links

- An event's link is its title and a random code, `/e/<slug>`. Renaming the event changes the readable part and keeps the code (`slugForTitle` in `src/lib/event-links.ts`, saved with the title in `updateEvent`).
- The database keeps each old link in `event_old_links` (`20261212193700_links_follow_names.sql`), and it redirects for good, with the guest's `?g=` token kept: invitations and texts already sent hold it.
- Find an event from a link with `findEventBySlug`, or `getEventBySlug` in a page, never by its slug alone. A guest can have the invitation open, or an older link in the app, when the host renames it.

## Event hosts and roles

- An event has one owner (`events.owner_id`) and any number of co-hosts (`event_hosts`). Each co-host has a role in `event_hosts.role`: "Can view" (`view`), "Can plan" (`plan`), "Can add guests" (`add_guests`), "Can manage guests" (`manage_guests`) or "Can edit" (`edit`). Each can do what the one before it can, so every role from "Can plan" up changes the Planning tab. Co-hosts from before roles can edit. The rules and their tests are in `src/lib/event-host-roles.ts`, which the phone app shares.
- A co-host who can edit does everything the owner does, except cancel, un-cancel or delete the event, remove other co-hosts, change their roles or hand the event off.
- A co-host who can manage guests changes every guest, approves and declines requests to join, orders and tags the list, sends messages, and posts and deletes comments. They can't change the event, its gifts, sign-ups, gift exchange or co-hosts.
- A co-host who can plan changes anything on the Planning tab (see [event-planning.md](event-planning.md)): to-dos, supplies, activities, the schedule, costs, the map, notes and board pictures, and starts a plan. They can't put the plan's place or scene on the invitation, which changes the event (`putSceneOnInvitation` takes editing, and the panel gets no `onPutPlace` or `onUseScene`). Otherwise their page is a view-only co-host's. `20261221073219_cohost_planners_and_email_name.sql` added the role, and lets every role but view upload board pictures (`can_manage_event`).
- A co-host who can add guests adds them any way a host can, and edits, invites, reminds, tags and removes only the ones they added. `event_guests.invited_by` says who added each guest (`20261216084543_cohost_guest_levels.sql`). Every way of adding a guest must set it. People a guest brings, and people any host adds to a family, get that guest's. It's null for guests from before it existed and for anyone who RSVPed from the event's link, and only hosts who manage every guest can change those. A family is theirs only when they added everyone in it (`changeableGuestIds`). They can't set a "yes" over the guest limit, send messages (the hosts share five a day) or email a group, which holds everyone's guests: they pick their own guests by name (`mayWriteSend` in `src/lib/event-sends.ts`).
- `invited_by` is an account id, so it never leaves the server. `buildEventPage` marks each guest with `can_change` instead, and the pages read it with `canChangeGuest`. A co-host sees a guest they can't change without their RSVP link, phone number, gifts or other events (`guestForViewer` in `src/lib/events-page.ts`).
- An email from a co-host who can only add guests is saved with `event_sends.own_guests_only`. Nobody else's next email starts from it, and neither does the automatic reminder (`latestSendContent`, `sendForViewer`). They start from the invitation the hosts sent, but can't open or stop another host's draft or scheduled email.
- A co-host who can only view sees the event's page with its guest list and answers, the messages sent and the comments, and can leave. They can't change, invite, message, text or comment as a host. For anyone who can't edit, the page leaves out what only leads to changing the event (More actions, Edit design, Edit message), shows each setting's value with nothing to change (`canEdit` on `EventSettingsProvider`) and shows the rest with `ReadOnly`, like the support view. A view-only co-host's page also leaves out adding guests and sending. Their loader also leaves out co-host invitation links and the lists of groups and events to copy from.
- The host picks the role when inviting by email or making a co-host link (`event_host_invites.role`). An older app build sends none, which means "edit". Accepting an invitation never lowers someone's role: it lifts a co-host from a weaker one (`weakerRoles`) and leaves a stronger one as it is. The owner changes a role later from the co-host's "…" menu (`setCoHostRole`). Guests stay on the event when the co-host who added them leaves or gets another role. A role the code doesn't know reads as "view". An older app build treats the middle roles as view-only.
- The server checks the role, not the page. Every event action calls `requireEventManager` in `src/lib/actions/events.ts`, which takes a co-host who can edit unless the action passes `"guests"` (manages every guest), `"add"` (adds guests) or `"view"`. The planning actions check `canPlan` themselves (`requireHost` in `src/lib/actions/event-planning.ts`). Only `removeCoHost` passes `"view"`, so anyone can leave. An action that changes a guest calls `requireGuestChange` with their ids, which also checks whose they are. An action that picks guests itself filters them with `guestsHostCanChange`. The reminders Regibee sends by itself and the timeline's suggestions belong to the event, so changing them takes a host who can edit. The send, message, comment, tag and sign-up actions check the role from `getEventForManager`, or use `getEventForEditor` or `getEventForGuestManager`. A new action a co-host can call must do the same, and `src/lib/event-host-roles.test.ts` lists the ones that take less than editing. The event tables have no access rules for the API roles, so the anon key can't reach them. The one anon-key write is uploading an invitation picture, and `can_manage_event` allows only the owner and co-hosts who can edit.
- The owner can hand the event to a co-host ("Make owner", `handOffEvent`). The database function `hand_off_event` swaps them in one step, and the old owner stays on as a co-host who can edit. The page asks first and says only the owner can cancel or delete. The new owner gets an email. Everything that reads `owner_id` follows the new owner: who can cancel and delete, account deletion, the reminder emails' reply-to, the visitor email allowance and the support page. "Hosted by" is text the host typed, so it doesn't change. The event keeps its group (`group_id`), which belongs to the old owner, and "Plan it again" copies it only for that group's owner.
- RSVP emails and pushes go to every host, whatever their role (`eventHostIds`): someone who only follows along still wants to know who's coming.
- Who manages the event and who the invitation's "Hosted by" line names are separate. The line is a list in `events.hosts_shown` (`20261207035428_event_hosts_shown.sql`), in the order it reads. Each name is whatever the host types, such as "the soon-to-be grandparents", and can link to up to six profiles ("Link a profile", a list to tick): the event's hosts by account (`user_id`), or people the person editing follows, by the id in their profile's link (`profile`). The first person is in `user_id` or `profile`, where older app builds read it, and the rest in `also`; an older build that saves the line keeps only the first. Linking someone gives them no part in managing the event. A name can also link to nobody, such as someone helping host in person with no account. The rules and their tests are in `src/lib/shown-hosts.ts`, which the phone app shares. The form's field is `HostedByField` (`src/components/hosted-by-field.tsx`; the app's is `mobile/src/components/event/hosted-by-field.tsx`), with the line as guests will read it at the top, and a new event starts with its maker on it.
- On the invitation, a name for one person links to their profile. A name for several opens a list of them, each with their profile and, for a signed-in viewer, a Follow button (`HostedByGroup`, `src/components/hosted-by-group.tsx`; the app's sheet is `mobile/src/components/invitation/hosted-by-group.tsx`). `getHostedByPeople` sends `people` and each one's `follow`, and leaves out the viewer and anyone either of them blocked. The host chose to link them, so their search settings don't hide them. `href` is still the first person's, for older app builds.
- Accounts on the line, linked or not, are who guests see as hosts (`accountsOnLine`, and `hostsGuestsSee`, which takes the owner when the line names no account). A comment from one of them says "Host". A co-host who isn't on the line, such as one who only helps plan, comments under their own name with no tag (`hostTag` on the comments). An event with no list, from before it, shows every host as one. The co-hosts card marks who's on the line with "On the invitation", on the website and in the app.
- Emails to guests come from one name, before "via Regibee": `events.email_name` ("Emails come from", under "Hosted by" on the website and in the app), or, when it's empty, the line when it's 32 characters or fewer, or else its first name, with a capital first letter (`emailName`). The Overview's "Hosted by" row says "Emails come from …" when that isn't the line. The email itself still has the whole "Hosted by" line, since it differs from the From name. Each send's From field can still change it (`content.from`).
- Every save also writes the line as text into `hosted_by` (`shownHostsColumns`), so emails, the card picture, the Events tab and older app builds keep reading that. An older app build sends only `hostedBy`: the list stays while the text matches it and goes once the text changes. A null `hosts_shown` is an event from before the list.
- `hosts_shown` holds account ids, so it never goes to guests. The invitation's loader turns it into `hosted_by_people`, names with profile paths (`getHostedByPeople` in `src/lib/events-server.ts`), and only for accounts that still host the event, and profiles one of its hosts still follows with approval (`linkableProfiles`). Someone who stops co-hosting, or who removes the host as a follower, stays on the line by name, with no link. The save actions check the same (`checkedHosts`). Don't let a host link just anyone: the line says that person is hosting.

## The event's host page

- An event's host page (`/dashboard/events/<id>`, `EventManageView`) is a band in the invitation's design (`EventHostBand`), then tabs (`EventTabs`): Overview, Guests, Messages, Gifts, Comments, Planning (see [event-planning.md](event-planning.md)) and Settings. Planning goes when a host hides it on Settings. Sign-ups and Gift exchange get a tab once the host adds one, and an event without gifts has no Gifts tab until it has some. The Gifts tab is called "Registry" when every linked list is a registry (`isRegistry`: baby, wedding or a new home), and "Gifts" with a wishlist or no list (`giftsTabLabel` in `src/lib/event-gifts.ts`). Its id stays `gifts`. Which tabs show is `eventTabs` in `src/lib/event-tabs.ts`, which the phone app can share. The demo's host page (`src/app/demo/_components/demo-event-host.tsx`) uses the same parts.
- Opening a tab changes the address with no trip to the server. The next save that refreshes the page would then scroll it to the top: Next 16 does that after any server action or refresh when the address has changed since the last one. `useStayPut` in `EventTabs` puts the page back before the browser draws. Keep it until Next stops doing this.
- The band shows what fills the page behind the invitation: the scene, or a photo that's behind it all. With neither, it has the cover's color and pattern, or the background's color when the host chose no card (`eventPaint`). It's wide and short, so it shows a scene from a third of the way down: the top of many scenes is only sky. The words sit on the left on a shade of the scene's own color (`BandScene`). A new choice in the designer that changes the invitation's background or card needs a look here. Its last line says who hosts: the "Hosted by" line, or the hosts' own names when that's empty. The Overview tab shows the top of the real invitation (`EventInvitationThumb`, `src/components/event-invitation-thumb.tsx`), drawn by the designer's preview in a window of its own (`PreviewWindow`), so it needs nothing new. It leaves out the guest list and comments, which would be made-up people. A click on it opens the invitation.
- An event's card on the Events tab shows the same as the band, except that a photo on top comes first, and the event's name is on the picture (see `EventPicture` in [home-and-profiles.md](home-and-profiles.md)). `eventCardLook` (`src/lib/event-design.ts`) works out what the card needs, for the website (`src/components/event-card.tsx`) and the app (`mobile/src/app/(tabs)/events/index.tsx`). A new loader that sends an event's card uses it too. An event's picture shows the middle of a scene, behind the name. Lists' cards have no words, so they show its low part, since its top is kept empty for words. A scene whose main thing is high in the sky, like the stork, says which part a list's card shows with `card` in `src/lib/event-scenes.ts`.
- The phone app's event screen draws the same band (`EventHostBand`, `mobile/src/components/event/host-band.tsx`), from `useEventBand` (`mobile/src/components/event/event-band.tsx`). Over a scene or a photo, the app's header bar stays plain above it. An event's bar on a list's page (`EventBar` on the website and in the app) shows the same look: `eventBandLook` (`src/lib/event-design.ts`) works it out, and `listEventsForRegistry` sends it as `look`. The cover on a co-host invite and a list request (`EventCover`, `src/components/invite-card.tsx`) shows the event's photo first, then the scene.
- The open tab is in the address as `?tab=<id>`, so a link or a test can open one: `/dashboard/events/<id>?tab=guests`. Switching tabs doesn't go back to the server: the page loads every tab's data at once. A tab is drawn the first time it's opened and kept after that, hidden, so typing survives switching away. A tab that was never opened isn't on the page.
- Overview lists what needs the host ("Needs you"), the RSVP numbers and the latest replies (`hostTodosFor`, which leaves out what the viewer's role can't do, and `latestReplies` in `src/lib/host-todos.ts`). Each to-do opens the tab where the host does it. A to-do is something the host should do now: guests who haven't replied wait until a nudge is due (`guestsToNudge`, see "The guest list" in [event-guest-list.md](event-guest-list.md)). The viewer's own due to-dos from the Planning tab are one line (see "What a plan changes elsewhere" in [event-planning.md](event-planning.md)). A new kind of to-do goes there, with a test. The RSVPs card and the Latest replies card are clickable all over: the first opens the Guests tab, the second its activity list (`EventTabLink`'s `part`). On the right, the invitation comes first and the event's details under it, on the website and in the app. Each detail has an edit button and most have a copy button. They show only when the pointer or the keyboard is on that row, so the details read as plain text, and always on a touch screen (`DetailRow`, `src/components/detail-row.tsx`).
- The Settings tab holds only settings: how guests RSVP, what they see, which emails go out, the gift exchange and whether the Planning tab shows (`EventSettingsPanel`), with the hosts' card beside it. The fields for inviting a co-host stay behind a button. One row at the top, "Design", opens the invitation designer. The event's details (name and occasion, date, place, video link, "Hosted by") and the message change on the Overview (`EventDetailsCard`, `InvitationCardActions`), and the note about gifts and "Hide gifts" on the Gifts tab (`src/components/event-gift-settings.tsx`). The note always says where guests see it (`giftNoteUse` in `src/lib/event-gifts.ts`), there and on the event form. If where it shows changes, change that line too. An event with no video link has no row for one, since most never have one. The place's editor has the field until there's a link, and then the link gets its own row. Put a new one where guests or the host see its result, and on Settings only when it's a choice about how the event works.
- These all change in place, with the parts in `src/components/setting-rows.tsx`. A switch or a dropdown saves as soon as it changes. Anything typed shows as text and opens its editor where the value was (`src/components/event-setting-editors.tsx`), with its own Save. An editor with more than a field or two, like the questions, is `wide` and opens under the row. A click anywhere on a row opens it, so a typed value has no edit icon until the pointer or the keyboard is on its row (always on a touch screen). A setting whose change emails people right away, like the guest limit, needs an editor with a Save and a line that says so, not a switch. `EventSettingsProvider` wraps the page, does the saving, asks whether to tell guests about a new date, time or place, and asks before a link or the browser's Back button throws away an open editor (`AskBeforeLeaving`). Going back to another of the event's tabs doesn't ask, since the tabs keep what was typed. It doesn't use `useUnsavedChangesWarning`, whose extra history entry would mix with the tabs' own entries.
- A setting that a host could misread has a one-sentence hint under its name, saying what it does or who it affects. The hints that the event form shows too are constants in `src/lib/event-rsvp-rules.ts`, such as `GUEST_LIMIT_HINT`. Call the date `rsvp_by` the "RSVP deadline" to hosts. Guests read "Please reply by". It closes nothing by itself: "Stop taking RSVPs after the deadline" (`close_at_rsvp_by`) does. Don't call people "guests" where it's unclear whether they've RSVPed: say "invited guests", or "after they RSVP" (`addressViewerChoices` in `src/lib/event-rsvp-rules.ts`).
- Each save sends only the fields that changed to `updateEventSettings`, which writes only their columns. So two hosts changing different settings don't undo each other, unlike the edit page, which saves the whole form. The fields and columns are in `src/lib/event-setting-fields.ts`, and both saves read the form with `src/lib/event-form-data.ts`. A new setting needs a line there, a row or editor, and its field in `EventForm`.
- The design and the linked lists are too big for a row. The linked lists open the edit page with that section alone (`editSectionHref`, `?section=`), and "Edit design" opens the invitation designer alone, with no form behind it (`designerHref`, `design=1`, `designerOnly` on `EventForm`). Saving or closing either comes back to the tab the link was on (`from`, `backFromEdit`). The designer's page takes itself out of the browser's history (`close` in `useUnsavedChangesWarning`), so Back doesn't open it again. The whole edit page, with no `section`, still opens after "Plan it again" and from the support pages.
- The Gifts tab offers a gift exchange only for an occasion that suits one (`offersGiftExchange`: Christmas, a holiday party, a gift exchange), and only until a list is linked or asked for (`offersExchangeOnGiftsTab`). Any other event, except a meal train, can turn one on from Settings, where its choices are rows like the rest, before and after it's on. They save one at a time with `updateExchangeSettings` (`src/lib/exchange-settings.ts`), through `ExchangeSettingsProvider`. Turning it off deletes those settings, so it asks first, and it can't be turned off once names are drawn. "Set up" on the Gifts tab and "Change settings" on the Gift exchange tab open that part of Settings (`SETTINGS_PART` in `src/lib/event-tabs.ts`).
- The host's message is "Message on the invitation", on the website and in the app: it shows there, and the first invitation email starts with it. Don't call it "Message to guests", which sounds like the emails sent from the Messages tab.
- The phone app has the same rows in the same words, on the same tabs (`SettingsPanel`, `OverviewPanel` and `GiftsPanel` in `mobile/src/components/event`, with `setting-rows.tsx` there). Switches change in place and choices open the app's sheet. Anything typed opens the event form with only that part on it: `part` on `/event-form`, listed in `mobile/src/lib/event-form-parts.ts` with the fields each one saves through `updateEventSettings`. A part with no fields there, like the design, saves the whole form. The gift exchange is one of these in the app: one row that opens its part of the form. The design's part is the invitation designer alone, with no form (`opensDesigner`). The form always waits for data loaded since it opened. The copy saved on the phone can be days old, and saving the whole form from it would undo newer changes. Change the website's rows and the app's together.
- "Plan it again" asks for the new date and what comes along: guests, co-hosts, design, message, place, RSVP settings, the Planning tab, gifts, sign-up sheet and gift exchange, whichever the event has (`PlanAgainDialog`; the app's is `mobile/src/app/event-plan-again.tsx`). It starts a year later with everything ticked. The rules and their tests are in `src/lib/plan-again.ts`, which the app shares, and `copyEvent` in `src/lib/actions/events.ts` makes the copy. The reply-by date, the draw date, the plan's to-dos and the sign-up sheet's days move as many days as the event does. Co-hosts keep their role. An older app build sends no choices and gets a year later with everything. A new event setting must be added to `copyEvent`, or the copy loses it.

## Sign-up sheets

- When a host takes a guest off a sign-up row, removes a row, or removes the whole sheet, each guest who was signed up gets one email with what they had and their own link to pick something else. The rules and their tests are in `src/lib/signup-removals.ts`, and the sending is in `src/lib/actions/signups.ts`. The emails count against the host's daily allowance.
- Nobody is emailed about a day that has passed, or an event that's over or cancelled. A guest with no address hears through their family. The host who made the change gets no email.
- The host's dialog says first who will get an email (`removalNotice` in `src/lib/signups.ts`, which the phone app shares). If some emails don't go out, the removal still stands and the host is told.

## Asking for a list

- With "Ask them to make one", the person an event is for gets an emailed link to make their list (`startPlan`, `event_list_requests`). It's linked to the event as soon as they make it (`acceptListRequest`), and whoever asked gets an email. If that person doesn't host the event anymore, the owner gets it.
- Until then, the Gifts tab says who it's waiting for. The "…" menu there sends the same link again (`resendListRequest`, which counts against the host's daily emails) or cancels the request (`cancelListRequest`), and then its link stops working. The app's Gifts tab has the same menu.

## Event places

- The event form's Place and Address fields suggest places from Google as the host types, on the website (`PlaceFields`, `src/components/place-fields.tsx`) and in the phone app (`mobile/src/components/event/place-fields.tsx`). The rules and their tests are in `src/lib/place-search.ts`, which the app shares.
- Only the server talks to Google (`src/lib/places-server.ts`), through the server actions `suggestPlaces` and `pickPlace` (`src/lib/actions/places.ts`), which need a signed-in account. The app calls the same actions. With no `GOOGLE_PLACES_API_KEY`, they answer `off` and the fields stay plain.
- Picking a business fills in the Place, the Address and `events.location_place_id`, Google's id for the place. Picking a plain address fills in only the Address. Typing in either field by hand clears the id, and so does the server when an older app build changes the place without sending one.
- Maps links (`mapsUrl`, `appleMapsUrl`) search the address alone, since a name like "Sandra and Chris'" sends Maps looking for a business. With a place id, they add the name and open that exact place. A meal train hides the place id along with its address (`withAddressFor`).
- Google's terms ask for its attribution next to its suggestions: the lists end with "Google Maps". The privacy policy names Google Maps and what it gets: what the person types in that field and their rough location from their IP address.

## Mailing addresses

- Every field for a mailing address is `AddressFields` (`src/components/address-fields.tsx`, and `mobile/src/components/address-fields.tsx` in the app): the account's saved address, a list's, the answer to a guest who asks, and a mailed gift exchange's RSVP. Use it for any new one. Don't use a text box that needs a new line: many people don't know how to start one.
- It has a field each for the name, street, apartment, city, state and ZIP. The address is still saved as one text with line breaks. `splitAddress` and `joinAddress` (`src/lib/address-parts.ts`, with tests, shared with the app) go between the two. Splitting is a guess at what people typed before the fields existed, so it never drops a word.
- Typing the street suggests addresses from Google, through the same hook as the event form (`usePlaceSuggestions`, in `place-suggestions.tsx` on each side). Picking one fills in the street, city, state and ZIP, and leaves the name and apartment.
- A guest who RSVPs signed out gets no suggestions, since `suggestPlaces` needs an account. Their browser's or phone's autofill still fills in the fields.

## Gift exchange addresses

- Either kind of gift exchange can say "gifts are mailed" (`gift_exchanges.mailed`). Each guest taking part then gives a shipping address with their RSVP (`event_guests.shipping_address`), and the RSVP asks only "are you in?".
- In a name draw, only the person who draws a guest sees their address.
- When everyone gives everyone, the host chooses who sees each address (`gift_exchanges.address_audience`, `20261129093316_everyone_exchange_addresses.sql`): every guest taking part, or only a guest who has reserved a gift from that person's list through the invitation, or with the email they're on the guest list with (`eventGuestFromEmail`, below). The rule and its tests are in `src/lib/exchange-addresses.ts`, which the phone app shares.
- Guests of an everyone-gives-everyone event see which other guest reserved what. The card says "Gifted by" once that guest said they bought it, and "Reserved by" until then (`fellowGuestLabels` in `src/lib/gifts.ts`, which the app shares). When every one is taken, the names go in the tag, so a card never says both about one gift. A gift is matched to its guest (`purchases.event_guest_id`, `recordEventGuestOnGift`) when they came from their invitation. One given from the list's plain link is matched by the giver's email (`eventGuestFromEmail` in `src/lib/events-server.ts`), only while the list is on exactly one event that's still coming, since nothing says which event the gift is for and the match decides when the owner sees it. Anyone can type an email, so never use that match to show or fill in anything about the guest.
- `guestAddressesFor` (`src/lib/events-server.ts`) picks the addresses a viewer may see, and the invitation's loader puts only those on everyone's wishlists. Hosts see whether a guest added one (`guestForHost`), not the address. Any new place that shows a guest's address must go through `guestAddressesFor`.
