---
paths:
  - "src/lib/households*"
  - "src/lib/household-split*"
  - "src/lib/family-rsvp*"
  - "src/lib/groups*"
  - "src/lib/guest-order*"
  - "src/lib/guest-table*"
  - "src/lib/rsvp-party*"
  - "src/lib/event-updates*"
  - "src/lib/event-sends*"
  - "src/lib/events-page*"
  - "src/lib/events-server.ts"
  - "src/lib/invitation-page*"
  - "src/lib/exchange-*"
  - "src/lib/gift-exchange*"
  - "src/lib/actions/events.ts"
  - "src/lib/actions/groups.ts"
  - "src/lib/actions/event-sends.ts"
  - "src/lib/actions/event-messages.ts"
  - "src/app/*/dashboard/groups/**"
  - "src/components/event-guest-manager*"
  - "src/components/guest-family-card*"
  - "src/components/guest-rows-form*"
  - "src/components/guest-table*"
  - "src/components/household-*"
  - "src/components/group-manager*"
  - "src/components/groups-section*"
  - "src/components/rsvp-form*"
  - "src/components/exchange-manager*"
  - "mobile/src/app/event-guest*"
  - "mobile/src/app/events/group/**"
  - "mobile/src/components/event/guests-panel*"
  - "mobile/src/components/event/guest-row*"
  - "mobile/src/components/event/family-*"
  - "mobile/src/components/event/combine-sheet*"
  - "mobile/src/components/invitation/rsvp-form*"
  - "e2e/*famil*"
  - "e2e/groups*"
  - "e2e/add-guests*"
---

# Families and groups on a guest list

## Families and groups

- Every person is their own guest: their own row in `event_guests`, with their own link, email address, RSVP (going, maybe, can't go or the waitlist), answers, tags and email tracking. Guests who share an `event_guests.household_id` are a family, and any of them can answer for all of them from their own link (`20261208204126_household_guests.sql`). The code calls a family a household (`src/lib/households.ts`, which the phone app shares). A guest on their own has none. `is_kid` marks a child, and `kids_count` follows it. Screens say "child" and "children", never "kid".
- The host makes a family by typing "Maria & Luis Garcia" in Add guests or a pasted list (`parseHouseholdName`), with "Add a family" under Add guests, with "Add person" on the family card in a guest's dialog (`addToFamily`), or with Select → "Make a family" (`combineGuests`, `planCombine`), which only gives the guests one household id: each keeps their own link and answer. "Take out of family" (`leaveFamily`) gives one back their own: in the guest dialog it's in each person's "…" menu on the family card, and in Select it's in the selection bar's "…" menu, and both ask first. A family typed as one entry gets a guest for each of its people, and the entry's email goes to its first grown-up without one of their own. The phone app makes a family the same way from Select (`CombineSheet`).
- A family has a name and an order (`20261209064220_family_name_and_order.sql`). `event_guests.household_name` is the name the host gave it, the same on everyone in it; null uses a name made from its people: "Maria & Luis" for two, "Maria Garcia & family" for more (`householdName`, `defaultHouseholdName`). A name typed in Add guests that doesn't just list the people, like "The Garcias", becomes it. `event_guests.household_position` is each person's place in the family. `familyOf`, `byHousehold` and `familiesTogether` put a family's people in that order (`inFamilyOrder`), so the guest list, the RSVP form (`familyOnForm` orders by it too) and greetings follow it. `updateFamily` (`src/lib/actions/events.ts`) saves both. Adding people puts them last, with the family's name; combining keeps the kept family's name and order; leaving clears both. Groups have neither yet.
- Clicking anyone in a family opens the whole family's details (`GuestDetailsDialog`, `src/components/guest-details-dialog.tsx`; see "The guest list" in [event-guest-list.md](event-guest-list.md)). Its "Edit family" opens the family's form: one card (`GuestFamilyCard`, `src/components/guest-family-card.tsx`) with the family's name, every person in order (dragged by their handle, or moved with the keyboard), each person's "…" with "Take out of family", "Add person", and how many more the family can add, then the family's RSVP. The RSVP stays as it is until the host chooses "Change all", which gives everyone the answer picked, in place of their own; only people whose answer changes are saved, so the others keep the day they replied. Everything saves with Save, except taking someone out, which saves at once after its confirm. A guest on their own gets the same card, with just them, in their own Edit form, so "Add person" makes a family there.
- Someone a guest adds on the RSVP form is a guest in their family (`added_by_guest`). Without a name, they're "Maria's guest" (`unnamedGuestName`, `unnamed`) until the guest or the host gives one. The family can rename them, change their email or take them off; the host's people stay as the host has them. A family can grow to its own limit (`familyLimit`): its people, or the host's limit for it, saved as `max_party_size` on everyone in it. A guest on their own can bring up to the event's limit.
- The RSVP form (`RsvpForm`, `src/components/rsvp-form.tsx`) greets a family by first name, with the guest's own answer at the top and a card for each person under "Your party": their own Going, Maybe or Can't go, which follows the guest's until someone picks another, and their own answers to the questions asked for each person. `submitRsvp` takes them as `family`, and `planFamilyRsvp` (`src/lib/family-rsvp.ts`, which the phone app shares) checks it and works out what to save for each person. A family's "yes" answers fit under the event's limit together or wait together (`admitFamily`), and a waiting family gets in together (`waitlistToAdmit`). Sign-ups and the private note are the guest's who answered. The phone app's RSVP form (`mobile/src/components/invitation/rsvp-form.tsx`) sends `family` the same way, with the same cards.
- Older phone app builds send a family's RSVP the old way: one answer, the ids of the people going (`going`), the people brought (`people`) or a count (`partySize`). `legacyEntries` turns that into an answer for each person, and the invitation's loader still sends `members`, `partySize` and `kidsCount` for them. Builds from before 2026-12-09 read those; newer ones read `family`.
- Families saved before 2026-12-08 were one row: the family's people in `members`, the people a guest brought in `party`, and each person's own address in `event_guest_emails`. The server splits such a row into a guest per person the first time it reads the event's guests (`splitEventFamilies` in `src/lib/household-split-server.ts`, called from `getEventGuests` and the invitation's loader; the rules and their tests are in `src/lib/household-split.ts`). The row becomes the family's first person, a person with their own address takes that address's row id so old tracking still finds them, and an RSVP's per-person answers go to each person. Groups split the same way (`splitGroupFamilies`, from `getGroupMembers`). Nothing writes `members`, `party`, `event_guest_emails` or `group_member_emails` any more; a later migration drops them.
- Families stay together when guests are copied, an event is planned again, or the list is saved as a group: each family gets a new household id (`newHouseholdIds` in `src/lib/groups.ts`). Nobody's answer goes with them, and nor does anyone added without a name.
- In a gift exchange, each person in a family takes part on their own, from their own card on the RSVP form. In a name draw, people in one family don't draw each other unless the host ticks "People in the same family can draw each other" (`gift_exchanges.family_can_draw`, off by default). A kid with no address gets their name at their family's addresses, with their own link.
- A group is a saved list of people to invite together, like "Extended family" (`src/lib/groups.ts`). Its people need no account and nobody follows anyone; an account only matters for lists shared with the group. Hosts fill groups three ways: "Save as a group" for a whole guest list, Select → "…" → "Save to a group" for some guests, into a group they have or a new one (`addGuestsToGroup`, which doesn't make the event the group's event), and the group's own page. The group's page uses the guest list's add form (`GuestRowsForm` with `noun="person"`; the app's is `GuestRowsFields`, `mobile/src/components/event/guest-rows.tsx`, which its guest list uses too), so it adds families the same way. Each person is their own entry, with `group_members.household_id` and `is_kid` like a guest's, and their Edit changes them and their family (`updateGroupMember`, `addToGroupFamily`, `leaveGroupFamily`, `combineGroupMembers`). All of them add through `addPeopleToGroup` (`src/lib/groups-server.ts`), which skips anyone already in the group and keeps families together.
- Each person in a family with an address gets their own emails, with their own link. A person with none, like a kid, is reached through every person in their family Regibee still emails: that email's greeting names them both ("Maria & Sofia"), and its link answers for them too (`reachFamilies` in `src/lib/households.ts`, `familyEmails` in `src/lib/event-updates.ts`). `messageRecipients`, `changeRecipients` and `cancellationRecipients` hand back those emails, each with `greeting` and the people it `covers`, and the sends do the same (`sendAudience` takes every guest, so a kid isn't skipped for having no address). Marking someone sent, reminded or invited goes by `covers`. Every email counts once against `reserveEmails` and the visitor allowance.
- In the phone app, a guest's screen (`mobile/src/app/event-guest.tsx`) has the same family card as the website's family form (`FamilyCard`, `mobile/src/components/event/family-card.tsx`): the family's name, its whole family in order with this guest marked, each other person opening their own screen, "Add person" (`addToFamily`), and how many more the family can add. Holding a person drags them to a new place, as in a list's Reorder mode; screen readers get Move up and Move down. The name, the order and new people save with Save (`updateFamily`). Each person's "…" menu has "Take out of family" (`leaveFamily`) and the family's "…" menu sets everyone's RSVP; both ask first and save at once. Its Child switch saves with `updateEventGuest`. The guest list's Select has "Save to a group" and "Take out of family" in the selection card's "…" menu; "Take out of family" asks first and names everyone it changes. A group's screen (`mobile/src/app/events/group/[groupId].tsx`) does the same with `addToGroupFamily`, `leaveGroupFamily` and `updateGroupMember`.
