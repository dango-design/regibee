// The updates the What's new box shows to signed-in accounts
// (src/components/whats-new-popup.tsx). Newest first.
//
// The box opens once, the next time someone opens a signed-in page after a new
// update is added here. It shows the newest "big" updates, with a sentence
// each, and a few "small" ones as single lines. Add a line here when a change
// is one people would want to hear about, in the same pull request.
//
// Only write about what people can use today. A change that waits on a new
// extension version or app build says so until it's out.
//
// This file has no imports, so the phone app shares it (mobile/src/lib/whats-new.ts).
// The app shows the same lines, except where `app` says otherwise.

export type UpdateIcon =
  | "extension"
  | "event"
  | "phone"
  | "exchange"
  | "palette"
  | "moon"
  | "price"
  | "checklist"
  | "idea"
  | "friends"
  | "eye";

export type Update = {
  /** The day it was added to the box, as YYYY-MM-DD. The box shows lines newer than an account. */
  date: string;
  title: string;
  /** A sentence or two under a big update's title. Small updates are one line. */
  body?: string;
  size: "big" | "small";
  /** The picture on a big update's card. */
  icon?: UpdateIcon;
  /** A link under a big update's sentence, such as an email to ask to join a test. */
  link?: { label: string; href: string };
  /**
   * How the phone app shows it, when that differs. `false` leaves it out of
   * the app, for something the app can't do. Otherwise `title` and `body`
   * replace the website's words, where the app does it another way.
   */
  app?: false | { title?: string; body?: string };
};

/** The email that asks to join the Android app's test on Google Play. */
export const ANDROID_BETA_EMAIL =
  "mailto:support@regibee.com?subject=" + encodeURIComponent("Request to join Regibee Android beta");

// The first batch is for people who have hardly used Regibee yet. It's kept
// short on purpose: more of the big changes from before the box existed are
// saved in issue #430, to add a few days later with a newer date, so the box
// opens once more. Its lines are dated 2026-12-01, not the 2026-11-30 the box
// first shipped with: the first version had ten lines, and the new date shows
// this shorter one to everyone who had already closed that.
export const UPDATES: Update[] = [
  {
    date: "2027-01-02",
    size: "big",
    title: "Photo albums for events",
    body: "From the day of your event, guests can add their photos to the invitation. Guests and hosts see them, and you can remove any. New events have an album. Turn it on for an older one on its Settings tab.",
    icon: "event",
    // The app doesn't show the album yet. Guests can use their phone's browser.
    app: false,
  },
  {
    date: "2026-12-30",
    size: "small",
    title: "The links work when you open an email you sent guests",
    app: false,
  },
  {
    date: "2026-12-30",
    size: "small",
    title: "Pick how many days before your event its reminder goes, on the Messages tab",
  },
  {
    date: "2026-12-30",
    size: "small",
    title: "Invitations and RSVP reminders have a button to add the event to a calendar",
  },
  {
    date: "2026-12-30",
    size: "small",
    title: "The day-before reminder shows your invitation's picture, and reaches guests who said maybe or haven't replied",
  },
  {
    date: "2026-12-30",
    size: "small",
    title: "An event's Messages tab starts with the newest, and a button turns the order around",
  },
  {
    date: "2026-12-27",
    size: "big",
    title: "Gifts bought on Amazon show as taken",
    body: "When someone buys straight from your Amazon baby registry, Regibee's guests will see it's taken. It needs the next version of the Regibee extension for Chrome, which updates by itself in the coming days.",
    icon: "extension",
  },
  {
    date: "2026-12-25",
    size: "big",
    title: "Save reels and TikToks for later",
    body: "Inspiration, on the Saved tab, keeps links and notes to come back to, even when it's a look and not a product. Found the lamp? Add it to a wishlist from there. Only you see what you save.",
    icon: "idea",
    app: {
      body: "Share a video to Regibee and it's saved to Inspiration, on the Saved tab, with a note if you like. Found the lamp? Add it to a wishlist from there. Only you see what you save.",
    },
  },
  {
    date: "2026-12-23",
    size: "big",
    title: "Remember who gave what",
    body: "Gifts, under Friends, has a page for each person or couple, with what they gave you and what you gave them. Gifts from Regibee lists are there already. Write down the rest in one line, or fill in all of Christmas at once. Only you see it.",
    icon: "exchange",
  },
  {
    date: "2026-12-23",
    size: "big",
    title: "Share out the party planning",
    body: "Give the food, the games or the setting up to someone, then send them what to do and get as a text. On Mondays before the party, hosts get an email with what's due that week.",
    icon: "event",
  },
  {
    date: "2026-12-22",
    size: "small",
    title: '"Plan it again" can bring the Planning tab along, with its to-dos moved to the new date',
  },
  {
    date: "2026-12-22",
    size: "small",
    title: '"Needs you" on an event\'s Overview lists your planning to-dos when they\'re due',
  },
  {
    date: "2026-12-22",
    size: "big",
    title: "A baby shower plan that asks less of you",
    body: "Pick \"Keep it easy\" for about half the to-dos, with food to order instead of make. Say what has to be there and what to skip, and the plan follows. Planning it for someone else? Send them the questions.",
    icon: "event",
  },
  {
    date: "2026-12-22",
    size: "big",
    title: "Be reminded of your gift ideas",
    body: 'Say who "Mom" is among the people you follow, and we\'ll remind you of her gift ideas on her birthday, profile and invitations. Only you see it.',
    icon: "idea",
  },
  {
    date: "2026-12-22",
    size: "small",
    title: "Adding something that's already on your list now says so, even when it's from another store",
  },
  {
    date: "2026-12-21",
    size: "small",
    title: "Every event now has a Planning tab. Don't need it? Turn it off in Settings",
  },
  {
    date: "2026-12-21",
    size: "small",
    title: "The phone app's Planning tab now has the rest: places, the theme's board, rental quotes, the map and the step-by-step plan",
    app: { title: "Plan the rest of your event here too: places, the theme's board, rental quotes, the map and the step-by-step plan" },
  },
  {
    date: "2026-12-20",
    size: "big",
    title: "Say who's hosting your way",
    body: 'One name on "Hosted by", like "the soon-to-be grandparents", can link to several people, and guests can follow them from the invitation. You can also pick the name your emails come from.',
    icon: "event",
  },
  {
    date: "2026-12-20",
    size: "small",
    title: '"Can plan" lets a co-host change the Planning tab without touching the guests or the event',
  },
  {
    date: "2026-12-20",
    size: "small",
    title: 'Only the people on "Hosted by" show as hosts in an invitation\'s comments',
  },
  {
    date: "2026-12-20",
    size: "small",
    title: "The phone app says when a new version is ready, with a Restart button",
  },
  {
    date: "2026-12-20",
    size: "small",
    title: "A new wishlist starts with your first name as who it's for, so guests see your name instead of \"the list's owner\"",
  },
  {
    date: "2026-12-20",
    size: "small",
    title: "Your event's Planning tab is in the phone app too: to-dos, supplies, activities, the schedule and costs",
    app: { title: "Plan your event here too: to-dos, supplies, activities, the schedule and costs, on its Planning tab" },
  },
  {
    date: "2026-12-20",
    size: "small",
    title: "When an event hides gifts, a shared wishlist's co-managers don't see them or hear about them either, until the day after",
  },
  {
    date: "2026-12-20",
    size: "small",
    title: "Signed in, an event's shared link opens your own invitation and RSVP",
  },
  {
    date: "2026-12-20",
    size: "small",
    title: "Comments and reactions from someone you blocked no longer show on invitations",
  },
  {
    date: "2026-12-20",
    size: "small",
    title: "Say thanks for a gift you marked as gifted, when you added the giver's email",
  },
  {
    date: "2026-12-20",
    size: "small",
    title: "Report a profile, a comment, an invitation or a list to our team, and block someone from their profile",
  },
  {
    date: "2026-12-20",
    size: "small",
    title: "Your event's Planning tab has a new look, a list of games and activities, and a schedule that shows what stays out all party",
    // About the website's tab, from before the app had one.
    app: false,
  },
  {
    date: "2026-12-20",
    size: "big",
    icon: "event",
    title: "Map where everything goes",
    body: "Your event's schedule now has a map. Start from a shape like a house and yard, place tables, chairs and food, then pick a time and move them. It lists what to move, and when.",
    app: { body: "Your event's schedule now has a map. Start from a shape like a house and yard, place tables, chairs and food, then pick a time and drag them. It lists what to move, and when." },
  },
  {
    date: "2026-12-20",
    size: "big",
    icon: "checklist",
    title: "Make the ready-made plan yours",
    body: "The plan for a baby shower or a birthday now goes a step at a time, with pictures. Pick any invitation design as the look, see how each game goes, and move things around on the day's timeline.",
  },
  {
    date: "2026-12-20",
    size: "big",
    icon: "checklist",
    title: "Birthdays come planned too",
    body: "A birthday's Overview now has a full plan ready, for an adult or a kid: to-dos with dates, a schedule, food, games and supplies. A kid's plan goes by their age.",
  },
  {
    date: "2026-12-20",
    size: "small",
    title: "Click something on a list to see its details and its store, even after it's been bought",
    app: { title: "Tap something on a list to see its details and its store, even after it's been bought" },
  },
  {
    date: "2026-12-19",
    size: "small",
    title: "Print or share a one-page sheet for whoever helps on the day, from your event's Planning tab",
    app: { title: "Share a sheet for whoever helps on the day, from your event's Planning tab" },
  },
  {
    date: "2026-12-19",
    size: "big",
    icon: "checklist",
    title: "Your baby shower, already planned",
    body: "A baby shower's Overview now has a full plan ready: to-dos with dates, a schedule, a menu, activities and supplies. Use it as it is or change what you like.",
  },
  {
    date: "2026-12-19",
    size: "big",
    icon: "checklist",
    title: "Plan your event with your co-hosts",
    body: "An event's Planning tab, which only hosts see, holds a theme, the places you're considering, to-dos, supplies, a schedule and costs. You can hide the tab from Settings.",
    // The app has no theme or places yet. The newer line about the app says what it has.
    app: false,
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "The phone app now notifies you when Secret Santa names are drawn, without showing whose name you drew",
    app: { title: "Get a notification when Secret Santa names are drawn. It never shows whose name you drew" },
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "Change your password on your Account page",
    app: { title: "Change your password from your Account screen" },
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "The phone app can filter someone's list by store or price, and sort it",
    app: { title: "Filter someone's list by store or price, and sort it" },
  },
  {
    date: "2026-12-18",
    size: "big",
    icon: "friends",
    title: "Choose what each co-host can do",
    body: "A co-host can now add guests and manage only the ones they added, or manage the whole guest list without changing the event. The owner picks in the event's Settings.",
  },
  {
    date: "2026-12-18",
    size: "big",
    icon: "event",
    title: "All your event's messages in one place",
    body: "The Messages tab shows what went out, what's scheduled and what to send next, from the invitation to the day before. You can schedule messages too, and change the reminders Regibee sends.",
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "A guest's details say when a host changed their RSVP, and open each email they got",
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "Show your event's full address only after guests RSVP. Until then they see the city and state",
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "Any name on an event's Hosted by line can link to the profile of a co-host or someone you follow",
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "Open a reminder Regibee will send for your event to see the email and who gets it, change it, or leave guests out",
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "Share your profile from the Friends tab, so people can ask to follow you",
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "An event with a registry now has a Registry tab. Start a gift exchange from the event's Settings",
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "Start typing a shipping address and pick yours from the suggestions",
  },
  {
    date: "2026-12-18",
    size: "small",
    title: "Before an email goes to your guests, you see who gets it, and you have 15 seconds to undo it",
  },
  {
    date: "2026-12-17",
    size: "small",
    title: "Change an event's date, place, message or settings right on its page, one at a time",
    app: { title: "Change an event's date, place, message or settings one at a time, without the long form" },
  },
  {
    date: "2026-12-17",
    size: "big",
    icon: "friends",
    title: "Say thanks for a gift",
    body: "Open Gift Activity on your list and send a ❤️, with a note if you like. Your friend gets it by email and sees it beside their gift under Saved → Given.",
    app: {
      body: "Open a gift on your list and send a ❤️, with a note if you like. Your friend gets it by email and sees it beside their gift in Saved, under Given.",
    },
  },
  {
    date: "2026-12-17",
    size: "small",
    title: "Reply to a comment on an invitation, and hear when someone replies to yours",
  },
  {
    date: "2026-12-17",
    size: "small",
    title: "New wedding and housewarming lists show you what's been reserved. To be surprised, hide it in the list's Settings",
  },
  {
    date: "2026-12-16",
    size: "small",
    title: "The phone app now notifies you about invitations, reminders and messages from an event's hosts",
    app: { title: "Get notifications for invitations, reminders and messages from an event's hosts" },
  },
  {
    date: "2026-12-15",
    size: "small",
    title: "Home shows invitations you haven't answered first, and your events with their pictures",
  },
  {
    date: "2026-12-15",
    size: "small",
    title: "Turn on Compact on an event's guest list to see one short line per guest",
  },
  {
    date: "2026-12-15",
    size: "small",
    title: "Mention your registry in an invitation email without linking straight to it",
  },
  {
    date: "2026-12-15",
    size: "small",
    title: "The Friends tab shows the next event you're going to with each friend",
  },
  {
    date: "2026-12-15",
    size: "small",
    title: "See the friends you share on a friend's profile. You can turn this off in your profile settings",
  },
  {
    date: "2026-12-14",
    size: "big",
    icon: "event",
    title: "Emailing guests is easier",
    body: "See what each guest has been sent as you pick who gets an email, starting with those who haven't had it. The email opens just as you left it, and the \"Hosted by\" line and the last line can change or go.",
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "Send a test of an invitation to anyone, and pick which hosts get guests' replies",
  },
  {
    date: "2026-12-14",
    size: "big",
    icon: "event",
    title: "A closer look at each guest",
    body: "Click a guest to see their whole family's answers, what they gave, when they replied and their link to copy. Changing anything, their RSVP included, waits behind Edit.",
    app: {
      body: "Tap a guest to see their whole family's answers, what they gave, when they replied and their link to copy. Changing anything, their RSVP included, waits behind Edit.",
    },
  },
  {
    date: "2026-12-14",
    size: "big",
    icon: "palette",
    title: "Twelve designs for get-togethers",
    body: "Pick a design made for a cookout, game night, the big game, pizza, brunch, cocktails, karaoke, a movie, book club, a campfire, a pool party or a day on the court. They work on your lists too.",
  },
  {
    date: "2026-12-14",
    size: "big",
    icon: "palette",
    title: "Ten new scenes",
    body: "Put your invitation, registry or wishlist under the northern lights, under the sea or among the planets. There's also a birthday table, floating lanterns, lavender fields, a city at dusk, a desert sunset, dinosaurs and a haunted hill.",
    app: {
      body: "Put your invitation under the northern lights, under the sea or among the planets. There's also a birthday table, floating lanterns, lavender fields, a city at dusk, a desert sunset, dinosaurs and a haunted hill.",
    },
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "Your invitation's scene now shows on your list's page and on co-host invites",
    app: { title: "Your invitation's scene now shows at the top of your event's page and on your list" },
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "The phone app notifies you when a guest comments on your event, suggests an item or asks for your address",
    app: { title: "Get a notification when a guest comments on your event, suggests an item or asks for your address" },
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "See your list's design on its card, and in the preview when you send its link",
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "The phone app opens invite links itself, like one to co-host an event or help manage a list",
    app: { title: "Invite links open right here, like one to co-host an event or help manage a list" },
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "The phone app opens group gifts itself, to chip in, see who's in and tick off who paid",
    app: { title: "Group gifts open right here: chip in, see who's in and tick off who paid" },
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "The phone app opens people's profiles itself, in dark mode too, and can change your own profile's header",
    app: { title: "People's profiles open right here, in dark mode too. The paintbrush on your own changes its header" },
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "See which links the browser extension changed to registry links, and switch any of them back",
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "Plan an event again on any date, and pick what comes along from last time",
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "See who got each email on an event's Messages tab, and everything guests did on its Guests tab",
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "Find every invitation design in one place, with an RSVP button that matches the one you pick",
  },
  {
    date: "2026-12-14",
    size: "small",
    title: "Preview your invitation as a guest who's going, and keep its scene still if you'd like",
  },
  {
    date: "2026-12-13",
    size: "big",
    icon: "palette",
    title: "Design your registry or wishlist",
    body: "Put your list on an illustrated scene, a card or your own photo, with fonts and colors to match. Open Design, the palette at the top of your list.",
    app: {
      body: "Put your list on an illustrated scene, a card or your own photo, with fonts and colors to match. Open Design in the “…” menu at the top of your list.",
    },
  },
  {
    date: "2026-12-13",
    size: "big",
    icon: "event",
    title: "Invitation emails that match your invitation",
    body: "The whole email now takes your design's colors. Change any of its words, leave out lines you don't want, choose the name it comes from, and send yourself a test before it goes to guests.",
  },
  {
    date: "2026-12-13",
    size: "big",
    icon: "friends",
    title: "See what's new with friends",
    body: "The Friends tab now shows what people you follow added, the lists they started and birthdays coming up. A ring on someone's photo means something new.",
  },
  {
    date: "2026-12-13",
    size: "small",
    title: "Open a guest's profile from an event's guest list, when they're on Regibee",
  },
  {
    date: "2026-12-13",
    size: "small",
    title: "See which of your friends are going on an event's invitation, when the host shows the guest list",
  },
  {
    date: "2026-12-13",
    size: "small",
    title: "See an email before you send it, like a message to guests or a co-host invite",
  },
  {
    date: "2026-12-13",
    size: "small",
    title: "Open a guest's details to see how they answered your other events",
  },
  {
    date: "2026-12-13",
    size: "small",
    title: "Open a friend's profile to see the events you've been to together, and the ones coming up",
  },
  {
    date: "2026-12-13",
    size: "small",
    title: "Add a profile photo from the menu at the top right",
    app: { title: "Tap your picture on the Account screen to add or change your photo" },
  },
  {
    date: "2026-12-12",
    size: "big",
    icon: "event",
    title: "Illustrated scenes for invitations",
    body: "Put your event's name on a painted, cut paper or storybook scene, with six made for baby showers. Snow falls, balloons float, and a burst of petals or confetti plays when a guest says they're coming.",
  },
  {
    date: "2026-12-12",
    size: "big",
    icon: "palette",
    title: "Profiles and lists get your look",
    body: "Pick a color and pattern for your profile with the paintbrush on it. Lists have bolder colors, title fonts and your photo as the cover.",
    app: {
      title: "Lists get your look",
      body: "In a list's … menu, Header now has bolder colors, title fonts and your photo as the cover.",
    },
  },
  {
    date: "2026-12-12",
    size: "small",
    title: "Type or paste phone numbers as you add guests, then text them their invitations",
  },
  {
    date: "2026-12-12",
    size: "small",
    title: "Rename a list or event and its link changes to match. Links you already sent still work",
  },
  {
    date: "2026-12-12",
    size: "small",
    title: "Get an email when someone you asked to make a list for your event has made it",
  },
  {
    date: "2026-12-12",
    size: "small",
    title: "A new list for Christmas, a birthday or another occasion starts with a header to match",
  },
  {
    date: "2026-12-12",
    size: "small",
    title: "Pick one list on Saved to see only what's on it",
  },
  {
    date: "2026-12-12",
    size: "small",
    title: "Guests get an email when you take them off a sign-up sheet",
  },
  {
    date: "2026-12-12",
    size: "small",
    title: "Profile photos show next to names in search, on Friends and in your followers",
  },
  {
    date: "2026-12-12",
    size: "small",
    title: "Links you send show your invitation, list or profile in the preview",
  },
  {
    date: "2026-12-12",
    size: "small",
    title: "Guests can ask for your address when a list has none, and you choose whether to send it",
  },
  {
    date: "2026-12-12",
    size: "small",
    title: "A list kept in sync with Elfster shows when it last synced, and you can stop it there",
  },
  {
    date: "2026-12-11",
    size: "big",
    icon: "eye",
    title: "Gifts stay a surprise",
    body: "New wishlists hide what's been reserved from you, and events hide gifts from the people they're for until the day after. You can also see what's been gifted without who gave it.",
  },
  {
    date: "2026-12-11",
    size: "small",
    title: "Open a gifted item to see who gave it and when, and fix or remove the gift if someone made a mistake",
  },
  {
    date: "2026-12-11",
    size: "small",
    title: "Items without a photo show a picture that fits them, and you can pick another",
  },
  {
    date: "2026-12-11",
    size: "small",
    title: "Drag guests and families into your own order on the guest list",
    app: { title: "Put guests and families in your own order with Reorder guests, in the guest list's … menu" },
  },
  {
    date: "2026-12-10",
    size: "small",
    title: "Giving a gift while signed in starts with your name and email filled in",
    // The phone app already did this.
    app: false,
  },
  {
    date: "2026-12-09",
    size: "small",
    title: "Your guest list shows the message each guest left with their RSVP, or their latest comment",
  },
  {
    date: "2026-12-09",
    size: "small",
    title: "Give a family its own name and put its people in order, from any guest's details",
  },
  {
    date: "2026-12-08",
    size: "big",
    icon: "event",
    title: "Everyone in a family is their own guest",
    body: "Each person has their own row, email, RSVP and answers, and anyone in the family can still RSVP for everyone. People a guest brings join their family, so you can fill in their details later.",
    // The phone app shows each person, but its family editor comes with its next update.
    app: false,
  },
  {
    date: "2026-12-08",
    size: "small",
    title: "Secret Santa can let people in the same family draw each other, or not",
  },
  {
    date: "2026-12-08",
    size: "big",
    icon: "event",
    title: "A guest list you can scan",
    body: "The Guests tab is now a table you can sort and search, with families grouped together. It opens on what needs you, and the Emails view shows which email each guest got and whether it arrived.",
    // The app's guest list is a list, not a table.
    app: {
      body: "The guest list now sorts and searches, with families grouped together. It opens on what needs you, and the Emails view shows which email each guest got and whether it arrived.",
    },
  },
  {
    date: "2026-12-08",
    size: "small",
    title: "See the gifts you've given under Saved → Given",
  },
  {
    date: "2026-12-07",
    size: "small",
    title: "Invitations to co-host an event show on Home, under Needs you",
  },
  {
    date: "2026-12-07",
    size: "small",
    title: "Change your account's email address on your Account page",
  },
  {
    date: "2026-12-07",
    size: "big",
    icon: "event",
    title: "See your guests' answers at a glance",
    body: "The Guests tab has a Responses section: how many gave each answer, and who. Switch to By guest to see each guest's answers side by side.",
  },
  {
    date: "2026-12-07",
    size: "small",
    title: "Guests and hosts can react to each other's comments on an invitation with an emoji",
  },
  {
    date: "2026-12-07",
    size: "small",
    title: "Click anywhere on an item on someone's list to gift it",
    app: { title: "Tap anywhere on an item on someone's list to gift it" },
  },
  {
    date: "2026-12-07",
    size: "small",
    title: "An Elfster wishlist kept in sync now adds its new wishes to your list",
    // The sync runs in the Chrome extension, not on a phone.
    app: false,
  },
  {
    date: "2026-12-07",
    size: "small",
    title: "Pick any mix of Going, Maybe, Can't go and Invited for your event's guest list",
  },
  {
    date: "2026-12-07",
    size: "small",
    title: "Invitations show each linked gift list in its own header colors",
  },
  {
    date: "2026-12-07",
    size: "big",
    icon: "event",
    title: "Choose who \"Hosted by\" names",
    body: "Pick your co-hosts, yourself and anyone helping in person, in any order. Guests can tap a host's name to see their profile, unless you turn that off.",
  },
  {
    date: "2026-12-07",
    size: "big",
    icon: "event",
    title: "The people guests bring can get updates too",
    body: "When a guest adds someone to their RSVP, they can give that person's email. That person gets the same emails the guest does: the confirmation, reminders and your messages.",
  },
  {
    date: "2026-12-06",
    size: "small",
    title: "Guests can ask you to fix their email. You approve it on the guest list.",
  },
  {
    date: "2026-12-06",
    size: "big",
    icon: "event",
    title: "Guests list everyone they're bringing",
    body: "The RSVP form has a card for each person coming, with their name and their own answers. You see who's coming by name.",
  },
  {
    date: "2026-12-06",
    size: "big",
    icon: "event",
    title: "More kinds of RSVP questions",
    body: "Ask guests for a short answer, one choice or any of several, once per RSVP or for each person coming. Choices can include an \"Other\" they fill in.",
  },
  {
    date: "2026-12-05",
    size: "big",
    icon: "event",
    title: "Keep families together in your groups",
    body: "Select guests on any guest list and choose Save to a group, so the same people are quick to invite next time. A group's page can add a family or change one, with each person's own email.",
  },
  {
    date: "2026-12-05",
    size: "small",
    title: "Add a family on Add guests: one invitation and one RSVP for everyone in it",
  },
  {
    date: "2026-12-05",
    size: "small",
    title: "A list that's on an event shows the event at the top, in its invitation's colors",
  },
  {
    date: "2026-12-05",
    size: "small",
    title: "When you pick one of your lists, each one shows its header's color and pattern",
  },
  {
    date: "2026-12-05",
    size: "small",
    title: "Give your invitation's RSVP buttons an accent color, under Background and colors",
  },
  {
    date: "2026-12-05",
    size: "small",
    title: "Leaving a new event or gift list after you've started typing asks first, so nothing gets lost",
    app: false,
  },
  {
    date: "2026-12-05",
    size: "small",
    title: "Leaving a list's settings, your account or a group with changes you haven't saved asks first, even with the Back button",
    app: false,
  },
  {
    date: "2026-12-05",
    size: "small",
    title: "Put your invitation's photo on top, behind the whole invitation, or in a circle on its cover",
  },
  {
    date: "2026-12-05",
    size: "big",
    icon: "palette",
    title: "An easier invitation designer",
    body: "Add a photo and pick a design, and you're done. To change more, \"Change anything\" lists each part of the invitation from top to bottom, and the preview outlines the part you're changing.",
  },
  {
    date: "2026-12-05",
    size: "big",
    icon: "event",
    title: "Choose who gets your invitation, and when",
    body: "Pick guests on the guest list and email them an invitation, a save the date or a reminder, now or at a time you set. Change the subject and the message, choose which lines show, and lead with your invitation's design. Messages lists every email, drafts included.",
  },
  {
    date: "2026-12-05",
    size: "small",
    title: "Mark a guest as invited in person or by mail, and Regibee won't email them the invitation",
  },
  {
    date: "2026-12-05",
    size: "big",
    icon: "event",
    title: "Comments that feel like a conversation",
    body: "Guests can share a message with their RSVP, and it shows in the comments. You choose who the guest list shows, whether guests see it before they reply, and whether comments show when they were posted.",
  },
  {
    date: "2026-12-05",
    size: "small",
    title: "Updates from the host take less room, and a new time or place shows only to guests who already replied",
  },
  {
    date: "2026-12-04",
    size: "small",
    title: "In a family invitation, give anyone their own email, and they get a copy of every email to the family",
  },
  {
    date: "2026-12-04",
    size: "big",
    icon: "event",
    title: "A new page for your events",
    body: "Your event opens in its invitation's colors, with tabs for guests, messages, gifts and settings. Overview shows what needs you and who's replied.",
  },
  {
    date: "2026-12-04",
    size: "big",
    icon: "event",
    title: "Invite a family as one",
    body: "Type \"Maria & Luis Garcia\" or add each person, children included. The family gets one link and picks who's coming. To join guests you already added, select them and combine them.",
    app: {
      title: "Invite a family as one",
      body: "Type \"Maria & Luis Garcia\" or add each person on the guest's screen, children included. The family gets one link and picks who's coming. To join guests you already added, select them and combine them.",
    },
  },
  {
    date: "2026-12-04",
    size: "small",
    title: "Regibee stops emailing a guest's address after it bounces twice. To keep trying, change it in your event's RSVP settings",
  },
  {
    date: "2026-12-04",
    size: "big",
    icon: "palette",
    title: "Design your invitation with a live preview",
    body: "Design invitation opens the whole screen: pick a style, colors, words and sections, and see the invitation change beside them, as guests will see it on a phone or a computer.",
    // The app previews only a phone, and has Edit and Preview instead of side by side.
    app: {
      body: "Design invitation opens the whole screen: pick a style, colors, words and sections, then tap Preview to see the invitation as guests will.",
    },
  },
  {
    date: "2026-12-04",
    size: "big",
    icon: "eye",
    title: "See who opened your invitation",
    body: "Under No reply on your guest list, see who opened the email and who viewed the invitation. Each guest's details list every step with its date.",
  },
  {
    date: "2026-12-04",
    size: "small",
    title: "Editing an event shows a Save button on the left as soon as you change something",
    app: false,
  },
  {
    date: "2026-12-03",
    size: "small",
    title: "An item that's partly given now says who gave it, right on your list",
  },
  {
    date: "2026-12-03",
    size: "small",
    title: "Pick your invitation's icon, or none, and on a background show its sections as cards or one sheet",
  },
  {
    date: "2026-12-03",
    size: "small",
    title: "More invitation styles, patterns and fonts, like Picnic, Game night and Cap and gown",
  },
  {
    date: "2026-12-03",
    size: "big",
    icon: "palette",
    title: "More ways to design an invitation",
    body: "Give it a background, an arched or framed card and a font for its words. Arrange sections puts the RSVP, your message and the rest in the order you like.",
  },
  {
    date: "2026-12-02",
    size: "big",
    icon: "palette",
    title: "Calmer settings",
    body: "Things you rarely change, like your birthday or a list's date, now show as plain rows. Tap one to change it. Who sees each part of your gift profile is the icon at the top of that part.",
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "Your list's page now shows your note, sizes and likes, as guests see them",
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "Reserved gifts are held for 24 hours, or choose 12 hours to a week in a list's settings",
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "After you change an event's date, time or place, choose whether to email guests, and which ones",
  },
  {
    date: "2026-12-01",
    size: "big",
    icon: "event",
    title: "See who still needs a nudge",
    body: "Your guest list shows who has opened their invitation and who hasn't. Remind everyone who hasn't replied with a note of your own, or message one guest, or guests by their answer.",
  },
  {
    date: "2026-12-01",
    size: "big",
    icon: "event",
    title: "Approve who joins your event",
    body: "Set an event to Ask to join, and people with the link ask before they're in. You can also show the address and video link only to guests. The phone app gets it with its next update.",
    app: {
      body: "Set an event to Ask to join, and people with the link ask before they're in. You can also show the address and video link only to guests.",
    },
  },
  {
    date: "2026-12-01",
    size: "big",
    icon: "event",
    title: "Tag your guests",
    body: "Put tags like Family or Kids table on an event's guests, then filter the guest list or message just one tag. Only hosts see tags.",
  },
  {
    date: "2026-12-01",
    size: "big",
    icon: "eye",
    title: "Co-hosts who can only view, and handing off an event",
    body: "Invite a co-host who sees the guest list and RSVPs but can't change anything, like a parent or the venue. You can also make a co-host the event's owner.",
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "Share one item from a list: its link opens the list with that item first",
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "Limit each RSVP to 1 to 9 people, or set no limit, for the whole event or for one guest from their row on your guest list",
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "Pick how many with − and + buttons, or type the number",
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "List and event cards show your header's color and pattern when there's no photo",
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "Drag your gift profile's likes and things to skip into order, or from one to the other",
    app: { title: "Put your gift profile's likes and things to skip in order: tap one to move it earlier, later or to the other list" },
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "An event's place suggests addresses as you type, and its map link opens the right spot",
  },
  {
    date: "2026-12-01",
    size: "big",
    icon: "extension",
    title: "Bring your lists over from Elfster, Babylist and Target",
    body: "The Regibee extension for Chrome brings over your Elfster wishlist, Babylist registry or Target registry in a few clicks. An Elfster wishlist can stay in sync, so gifts bought there show as taken here. It also keeps your prices current.",
    // The extension runs in Chrome on a computer, not on a phone.
    app: false,
  },
  {
    date: "2026-12-01",
    size: "big",
    icon: "event",
    title: "More control for event hosts",
    body: "Text invitations from your phone, set a guest limit with a waitlist, show who's coming, and let guests comment. Design the invitation, skip gifts for a potluck, and cancel without deleting.",
  },
  {
    date: "2026-12-01",
    size: "big",
    icon: "phone",
    title: "Regibee for Android",
    body: "Share a product from the Amazon, Target or Walmart app, or from your browser, straight to your list. Regibee links open in the app. The iPhone app is coming soon.",
    link: { label: "Join the Android beta", href: ANDROID_BETA_EMAIL },
    // Someone reading this in the app already has it.
    app: false,
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "Pick light or dark mode under Appearance in the account menu.",
    // The app follows the phone's own setting and has no Appearance choice.
    app: false,
  },
  {
    date: "2026-12-01",
    size: "small",
    title: "Choose how you hear about gifts: an email for each one, once a day, or off.",
  },
];

/** How many of each kind the box shows at most. */
export const POPUP_LIMITS = { big: 6, small: 4 };

/**
 * The updates someone hasn't seen yet: newer than the last one they closed the
 * box on (`seen`, a date), and newer than their account (`joinedAt`, an ISO
 * time), since everything before they joined isn't news to them.
 */
export function unseenUpdates(updates: Update[], seen: string | null, joinedAt: string | null): Update[] {
  const joinedDay = joinedAt ? joinedAt.slice(0, 10) : "";
  return updates.filter((u) => (!seen || u.date > seen) && u.date > joinedDay);
}

/** What the box shows: the newest few of each kind. */
export function popupUpdates(unseen: Update[]): { big: Update[]; small: Update[] } {
  return {
    big: unseen.filter((u) => u.size === "big").slice(0, POPUP_LIMITS.big),
    small: unseen.filter((u) => u.size === "small").slice(0, POPUP_LIMITS.small),
  };
}

/** The date to remember once the box is closed: the newest update's. */
export function newestUpdateDate(updates: Update[]): string | null {
  return updates.reduce<string | null>((newest, u) => (!newest || u.date > newest ? u.date : newest), null);
}

/** The updates as the phone app shows them: without the ones it can't do, and in its own words. */
export function appUpdates(updates: Update[]): Update[] {
  return updates.flatMap((u) => {
    if (u.app === false) return [];
    const { app, ...rest } = u;
    return [{ ...rest, title: app?.title ?? u.title, body: app?.body ?? u.body }];
  });
}
