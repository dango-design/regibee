import type { Meta, StoryObj } from "@storybook/react";
import { leadsTo } from "@/stories/flows/flow-edges";
import { eventEmailColors } from "@/lib/event-email-colors";
import { NO_SEND_WORDS, defaultSendContent } from "@/lib/event-sends";
import { EmailPreview } from "./email-preview";
import {
  itemReservedBuyerHtml,
  itemReservationReminderBuyerHtml,
  itemReservationEndedBuyerHtml,
  itemReservationCancelledBuyerHtml,
  itemGivenBuyerHtml,
  itemCoveredBuyerHtml,
  cashFundContributionBuyerHtml,
  itemGivenOwnerHtml,
  itemCoveredOwnerHtml,
  cashFundContributionOwnerHtml,
  newSuggestionOwnerHtml,
  addressRequestOwnerHtml,
  reportReceivedHtml,
  addressSentGuestHtml,
  giftThanksHtml,
  commentRepliesHtml,
  giftsRevealedOwnerHtml,
  giftsShownHostHtml,
  completionDiscountOwnerHtml,
  managerInviteHtml,
  followRequestHtml,
  followInviteHtml,
  birthdayReminderHtml,
  birthdayReminderSubject,
  eventInvitationHtml,
  rsvpGuestConfirmationHtml,
  rsvpHostNotificationHtml,
  guestMessageHtml,
  eventChangedHtml,
  dayBeforeReminderHtml,
  eventCancelledHtml,
  signupRemovedHtml,
  waitlistAdmittedHtml,
  joinRequestHostHtml,
  emailChangeHostHtml,
  joinRequestApprovedHtml,
  joinRequestDeclinedHtml,
  giftRemovedBuyerHtml,
  welcomeHtml,
  followApprovedHtml,
  giftDigestHtml,
  thanksReminderHtml,
} from "@/lib/email-templates";
import { AUTH_EMAILS, AUTH_NOTIFICATIONS } from "@/lib/auth-email-templates";
import { SAMPLE_DESIGN_CARD_URL, sampleSendSetup } from "@/lib/event-sample-data";
import { coHostInviteHtml, exchangeAssignmentHtml, listMadeHtml, listRequestHtml, planWeekHtml, registryLinkedHtml } from "@/lib/event-email-templates";
import { planWeekSubject, type PlanWeek } from "@/lib/plan-week";

const meta: Meta<typeof EmailPreview> = {
  title: "Email Templates",
  component: EmailPreview,
  parameters: { layout: "centered" },
  args: {
    from: "Regibee <notifications@regibee.com>",
    to: "glinda@example.com",
  },
};
export default meta;
type Story = StoryObj<typeof EmailPreview>;

// One story per template. Add a second story for a template only when an
// option changes its layout, not just its wording.

const sampleAddress = "123 Main St\nApt 4B\nSan Francisco, CA 94102";

// ── Buyer Confirmations ──────────────────────────────────────

const sampleGiftLink = "https://regibee.com/r/remi-and-max/gift/6f1c2a4e-8b3d-4c5e-9f70-1a2b3c4d5e6f";

// The offer of an account at the end of a guest's confirmation, for one who has none.
const sampleGiftOffer = {
  after: "to keep track of this gift and start your own wishlist.",
  signupUrl: "https://regibee.com/signup?redirect=%2Fdashboard%2Fnew&email=glinda%40example.com&name=Glinda",
};
const sampleRsvpOffer = {
  before: "Planning something too?",
  after: "to make your own invitation.",
  signupUrl: "https://regibee.com/signup?redirect=%2Fdashboard%2Fnew%3Ffirst%3Devents&email=glinda%40example.com&name=Glinda",
};

// Sent when a guest reserves an item, which holds it for them for as long as the list chose.
export const BuyerItemReserved: Story = {
  parameters: { chromatic: { disableSnapshot: false }, ...leadsTo(
    { to: "components-reserveitemdialog--confirm", via: "I bought it", kind: "email" },
    { to: "components-reserveitemdialog--release", via: "Cancel reservation", kind: "email" },
    { to: "email-templates--buyer-item-reservation-reminder", via: "The hold is two thirds over", kind: "later" },
  ) },
  args: {
    subject: 'You reserved "Glass Baby Bottles, 4 Pack". It\'s held for 24 hours',
    html: itemReservedBuyerHtml({
      buyerName: "Glinda",
      itemTitle: "Glass Baby Bottles, 4 Pack",
      itemImageUrl: "/hero/bottle.svg",
      itemPrice: 34.99,
      quantity: 1,
      parentName: "Remi & Max",
      registryTitle: "Remi & Max's Baby Registry",
      holdHours: 24,
      shippingAddress: sampleAddress,
      shopUrl: "https://amazon.com/dp/B07WFXGNGB",
      storeName: "Amazon",
      confirmUrl: `${sampleGiftLink}?step=confirm`,
      releaseUrl: `${sampleGiftLink}?step=release`,
    }),
  },
};

// For an item on the owners' own store registry: no address, because the
// store has it.
export const BuyerItemReservedOnStoreRegistry: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: 'You reserved "Solly Baby Wrap". It\'s held for 24 hours',
    html: itemReservedBuyerHtml({
      buyerName: "Glinda",
      itemTitle: "Solly Baby Wrap",
      quantity: 1,
      parentName: "Remi & Max",
      registryTitle: "Remi & Max's Baby Registry",
      holdHours: 24,
      registryStoreName: "Amazon",
      shopUrl: "https://www.amazon.com/dp/B0EXAMPLE?colid=EXAMPLE&coliid=EXAMPLE&psc=1",
      storeName: "Amazon",
      confirmUrl: `${sampleGiftLink}?step=confirm`,
      releaseUrl: `${sampleGiftLink}?step=release`,
    }),
  },
};

// Sent once, about a day before a reservation the guest hasn't confirmed ends.
export const BuyerItemReservationReminder: Story = {
  parameters: leadsTo(
    { to: "components-reserveitemdialog--confirm", via: "I bought it", kind: "email" },
    { to: "components-reserveitemdialog--release", via: "Cancel reservation", kind: "email" },
    { to: "email-templates--buyer-item-reservation-ended", via: "The hold runs out", kind: "later" },
  ),
  args: {
    subject: 'Your reservation of "Glass Baby Bottles, 4 Pack" ends soon',
    html: itemReservationReminderBuyerHtml({
      buyerName: "Glinda",
      itemTitle: "Glass Baby Bottles, 4 Pack",
      itemImageUrl: "/hero/bottle.svg",
      itemPrice: 34.99,
      parentName: "Remi & Max",
      registryTitle: "Remi & Max's Baby Registry",
      hoursLeft: 30,
      shippingAddress: sampleAddress,
      shopUrl: "https://amazon.com/dp/B07WFXGNGB",
      storeName: "Amazon",
      confirmUrl: `${sampleGiftLink}?step=confirm`,
      releaseUrl: `${sampleGiftLink}?step=release`,
    }),
  },
};

// Sent when a reservation runs out and the item goes back on the list.
export const BuyerItemReservationEnded: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo({ to: "pages-public-registry-gift-giver-view--default", via: "See the list", kind: "email" }),
  },
  args: {
    subject: 'Your reservation of "Glass Baby Bottles, 4 Pack" ended',
    html: itemReservationEndedBuyerHtml({
      buyerName: "Glinda",
      itemTitle: "Glass Baby Bottles, 4 Pack",
      registryTitle: "Remi & Max's Baby Registry",
      registryUrl: "https://regibee.com/r/remi-and-max",
    }),
  },
};

// Sent when a list's manager cancels a guest's reservation.
export const BuyerReservationCancelled: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: 'Your reservation of "Hatch Rest+ Sound Machine" was cancelled',
    html: itemReservationCancelledBuyerHtml({
      buyerName: "Glinda",
      itemTitle: "Hatch Rest+ Sound Machine",
      parentName: "Remi & Max",
      registryTitle: "Remi & Max's Baby Registry",
      registryUrl: "https://regibee.com/r/remi-and-max",
    }),
  },
};

// Sent when the guest says they bought it.
export const BuyerItemGiven: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo({ to: "components-reserveitemdialog--release", via: "Undo this gift", kind: "email" }),
  },
  args: {
    subject: 'Your gift is confirmed — "Glass Baby Bottles, 4 Pack"',
    html: itemGivenBuyerHtml({
      buyerName: "Glinda",
      itemTitle: "Glass Baby Bottles, 4 Pack",
      itemImageUrl: "/hero/bottle.svg",
      quantity: 1,
      parentName: "Remi & Max",
      sight: { visibility: "full", eventTitle: null, secret: false },
      registryTitle: "Remi & Max's Baby Registry",
      registryUrl: "https://regibee.com/r/remi-and-max?email=glinda%40example.com&sig=a1b2c3d4e5f6a7b8",
      undoUrl: `${sampleGiftLink}?step=release`,
      accountOffer: sampleGiftOffer,
    }),
  },
};

// The list is on an event that hides gifts, and the guest came from its invitation.
export const BuyerItemGivenHidden: Story = {
  args: {
    subject: 'Your gift is confirmed — "Wool Scarf"',
    html: itemGivenBuyerHtml({
      buyerName: "Glinda",
      itemTitle: "Wool Scarf",
      quantity: 1,
      parentName: "Maya",
      sight: { visibility: "hidden", eventTitle: "Maya's 30th Birthday", secret: false },
      registryTitle: "Maya's Wishlist",
      registryUrl: "https://regibee.com/r/maya?email=glinda%40example.com&sig=a1b2c3d4e5f6a7b8",
      undoUrl: `${sampleGiftLink}?step=release`,
      accountOffer: sampleGiftOffer,
    }),
  },
};

// Sent when a guest says they sent the money for an item the owners bought.
// The gift counts at once, so the email has a way to undo it.
export const BuyerItemCovered: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: 'Your gift is confirmed — "UPPAbaby Vista V2 Stroller"',
    html: itemCoveredBuyerHtml({
      buyerName: "Glinda",
      itemTitle: "UPPAbaby Vista V2 Stroller",
      quantity: 1,
      amount: 979.99,
      parentName: "Remi & Max",
      sight: { visibility: "full", eventTitle: null, secret: false },
      registryTitle: "Remi & Max's Baby Registry",
      registryUrl: "https://regibee.com/r/remi-and-max?email=glinda%40example.com&sig=a1b2c3d4e5f6a7b8",
      undoUrl: `${sampleGiftLink}?step=release`,
    }),
  },
};

export const BuyerCashFundContribution: Story = {
  args: {
    subject: 'Your contribution is confirmed — "Nursery Furniture Fund"',
    html: cashFundContributionBuyerHtml({
      buyerName: "Glinda",
      fundTitle: "Nursery Furniture Fund",
      amount: 50,
      parentName: "Remi & Max",
      sight: { visibility: "full", eventTitle: null, secret: false },
      registryTitle: "Remi & Max's Baby Registry",
      paymentMethods: { venmo: "@remi-and-max", zelle: "max@example.com" },
      registryUrl: "https://regibee.com/r/remi-and-max?email=glinda%40example.com&sig=a1b2c3d4e5f6a7b8",
      accountOffer: sampleGiftOffer,
    }),
  },
};

// ── Owner Notifications ──────────────────────────────────────

// Sent when a guest says they bought an item, not when they reserve it.
export const OwnerItemGiven: Story = {
  parameters: leadsTo(
    { to: "pages-registry-management--default", via: "See your gifts", kind: "email" },
    { to: "email-templates--owner-thanks-reminder", via: "Three days after the list's date", kind: "later" },
  ),
  args: {
    subject: '🎁 Auntie Glinda bought "Glass Baby Bottles, 4 Pack"',
    to: "max@example.com",
    html: itemGivenOwnerHtml({
      ownerName: "Max",
      registryTitle: "Remi & Max's Baby Registry",
      buyerName: "Auntie Glinda",
      itemTitle: "Glass Baby Bottles, 4 Pack",
      itemImageUrl: "/hero/bottle.svg",
      itemPrice: 34.99,
      quantity: 2,
      message: "Can't wait to meet the little one!",
      dashboardLink: "https://regibee.com/dashboard/registry/abc?highlight=123",
    }),
  },
};

// The first gift from a store registry adds a note about its welcome box.
export const OwnerItemGivenWelcomeBox: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: '🎁 Auntie Glinda bought "Solly Baby Wrap"',
    to: "max@example.com",
    html: itemGivenOwnerHtml({
      ownerName: "Max",
      registryTitle: "Remi & Max's Baby Registry",
      buyerName: "Auntie Glinda",
      itemTitle: "Solly Baby Wrap",
      quantity: 1,
      dashboardLink: "https://regibee.com/dashboard/registry/abc?highlight=123",
      welcomeBox: {
        storeName: "Amazon",
        boxName: "welcome box",
        perksLink: "https://regibee.com/dashboard/registry/abc?tab=perks",
      },
    }),
  },
};

export const OwnerItemCovered: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: '🎉 Auntie Glinda sent you $25.98 for "Organic Cotton Bibs"',
    to: "max@example.com",
    html: itemCoveredOwnerHtml({
      ownerName: "Max",
      registryTitle: "Remi & Max's Baby Registry",
      buyerName: "Auntie Glinda",
      itemTitle: "Organic Cotton Bibs",
      itemImageUrl: "/hero/bib.svg",
      quantity: 2,
      amount: 25.98,
      message: "Happy to help with the big stuff!",
      dashboardLink: "https://regibee.com/dashboard/registry/abc?highlight=456",
    }),
  },
};

export const OwnerCashFundContribution: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: 'Auntie Glinda contributed $50.00 to "Nursery Furniture Fund"',
    to: "max@example.com",
    html: cashFundContributionOwnerHtml({
      ownerName: "Max",
      registryTitle: "Remi & Max's Baby Registry",
      buyerName: "Auntie Glinda",
      fundTitle: "Nursery Furniture Fund",
      amount: 50,
      message: "For a cozy nursery!",
      dashboardLink: "https://regibee.com/dashboard/registry/abc?highlight=789",
    }),
  },
};

export const OwnerNewSuggestion: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: 'Uncle Oz suggested "Baby Monitor Pro"',
    to: "max@example.com",
    html: newSuggestionOwnerHtml({
      ownerName: "Max",
      registryTitle: "Remi & Max's Baby Registry",
      suggestedByName: "Uncle Oz",
      title: "Baby Monitor Pro",
      price: 129.99,
      notes: "This is the one we used and it's amazing!",
    }),
  },
};

/** A guest asked where to send a gift. */
export const OwnerAddressRequest: Story = {
  args: {
    subject: "Alex Kim asked for your address",
    to: "max@example.com",
    html: addressRequestOwnerHtml({
      name: "Alex Kim",
      email: "alex@example.com",
      registryTitle: "Remi & Max's Baby Registry",
      answerUrl: "https://regibee.com/address-request/abc",
    }),
  },
};

/** The owner sent their address to the guest who asked. */
export const GuestAddressSent: Story = {
  args: {
    subject: "Remi & Max sent you their address",
    to: "alex@example.com",
    html: addressSentGuestHtml({
      ownerName: "Remi & Max",
      registryTitle: "Remi & Max's Baby Registry",
      address: "Remi & Max Porter\n123 Oak Street, Apt 4B\nSan Francisco, CA 94102",
      listUrl: "https://regibee.com/r/remi-and-max",
    }),
  },
};

/** A list's manager thanks a guest for a gift, with what the guest wrote under it. */
export const GuestGiftThanks: Story = {
  args: {
    subject: "Remi says thank you for “Glass Baby Bottles, 4 Pack”",
    from: '"Remi via Regibee" <regibee@invites.regibee.com>',
    to: "alex@example.com",
    html: giftThanksHtml({
      senderName: "Remi",
      body: "Thank you so much! We already use them every night.\n\nCome meet the baby soon.",
      giftTitle: "Glass Baby Bottles, 4 Pack",
      imageUrl: "/hero/bottle.svg",
      quantity: 2,
      giftMessage: "Congratulations! Can't wait to meet them.",
      list: { title: "Remi & Max's Baby Registry", url: "https://regibee.com/r/remi-and-max" },
    }),
  },
};

/** The day after a family Christmas, to the owner of a list that hid what was reserved. */
export const OwnerGiftsRevealed: Story = {
  args: {
    subject: "🎁 Your gifts from Christmas at Aunt Linda's are revealed",
    to: "elphaba@example.com",
    html: giftsRevealedOwnerHtml({
      ownerName: "Elphaba",
      registryTitle: "Elphaba's Christmas List",
      eventTitle: "Christmas at Aunt Linda's",
      giftCount: 5,
      listUrl: "https://regibee.com/dashboard/registry/abc?tab=purchases",
    }),
  },
};

/** The same, for an owner who saw everything before the event hid it. */
export const OwnerGiftsRevealedShowsEverything: Story = {
  args: {
    subject: "🎁 Your gifts from Christmas at Aunt Linda's are revealed",
    to: "elphaba@example.com",
    html: giftsRevealedOwnerHtml({
      ownerName: "Elphaba",
      registryTitle: "Elphaba's Christmas List",
      eventTitle: "Christmas at Aunt Linda's",
      giftCount: 5,
      listUrl: "https://regibee.com/dashboard/registry/abc?tab=purchases",
      showsEverything: true,
    }),
  },
};

/** To a host, when a guest chooses to see their gifts while the event hides them. */
export const HostGiftsShown: Story = {
  args: {
    subject: "Nessa chose to see their gifts on Nessa's Christmas List",
    to: "glinda@example.com",
    html: giftsShownHostHtml({
      hostName: "Glinda",
      ownerName: "Nessa",
      registryTitle: "Nessa's Christmas List",
      eventTitle: "Christmas at Aunt Linda's",
      level: "gifted",
    }),
  },
};

// ── Store perks ──────────────────────────────────────────────

export const OwnerCompletionDiscount: Story = {
  args: {
    subject: "Your store completion discounts may be open",
    to: "max@example.com",
    html: completionDiscountOwnerHtml({
      ownerName: "Max",
      registryTitle: "Remi & Max's Baby Registry",
      stores: [
        { name: "Amazon", amount: "10% off, or 15% with Prime" },
        { name: "Babylist", amount: "15% off Babylist Shop items" },
      ],
      perksLink: "https://regibee.com/dashboard/registry/abc?tab=perks",
    }),
  },
};

// ── Invitations ──────────────────────────────────────────────

export const ManagerInvite: Story = {
  args: {
    subject: `Remi & Max invited you to manage "Remi & Max's Baby Registry"`,
    to: "dorothy@example.com",
    html: managerInviteHtml({
      inviterName: "Remi & Max",
      registryTitle: "Remi & Max's Baby Registry",
      inviteUrl: "https://regibee.com/invite/abc123token",
    }),
  },
};

// ── Events ───────────────────────────────────────────────────

const sampleEventEmail = {
  title: "Remi's Baby Shower",
  hostedBy: "Aunt Linda & Grandma Jo",
  date: "Saturday, March 14, 2026",
  time: "2 – 5 PM PDT",
  locationName: "Grandma Jo's garden",
  locationAddress: "1450 Sunnyside Ave\nBerkeley, CA 94703",
  mapUrl: "https://www.google.com/maps/search/?api=1&query=1450%20Sunnyside%20Ave",
  // Storybook serves public/, so the sample picture loads in the preview.
  imageUrl: "/samples/invitation.svg",
  rsvpBy: "Saturday, March 7, 2026",
};

// The same shower with a gift exchange. The invitation and the guest's
// confirmation use it, so they show the one gift line an email has. The
// emails leave out the gift note and the linked lists: those are on the
// invitation.
const sampleEventEmailWithGifts = {
  ...sampleEventEmail,
  exchange: { kind: "draw" as const },
};

// The calendar buttons of an email to a guest (calendarLinks in src/lib/email.ts).
const sampleCalendar = {
  calendarUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE",
  icsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa/calendar?g=Qm9vayBmb3IgYSBiYWJ5",
};

export const EventInvitation: Story = {
  parameters: { chromatic: { disableSnapshot: false }, ...leadsTo({ to: "pages-event-invitation-guest-view--choosing-going", via: "RSVP", kind: "email" }) },
  args: {
    subject: "You're invited: Remi's Baby Shower",
    from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
    html: eventInvitationHtml({
      guestName: "Glinda",
      hostName: "Aunt Linda & Grandma Jo",
      event: sampleEventEmailWithGifts,
      message:
        "Join us for tea, cake and games as we celebrate Remi and the baby on the way! Bring a favorite children's book instead of a card.",
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      giftsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5#gifts",
      ...sampleCalendar,
    }),
  },
};

// An invitation from the composer (src/lib/event-sends.ts): the invitation's
// design on top, a greeting, the host's words for this send and the gift line.
export const EventInvitationFromComposer: Story = {
  parameters: leadsTo(
    { to: "pages-event-invitation-guest-view--choosing-going", via: "RSVP", kind: "email" },
  ),
  args: {
    subject: "You're invited: Remi's Baby Shower",
    from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
    html: eventInvitationHtml({
      guestName: "Glinda Upland",
      hostName: "Aunt Linda & Grandma Jo",
      event: sampleEventEmail,
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      giftsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa/gifts?g=Qm9vayBmb3IgYSBiYWJ5&to=remi-and-max",
      ...sampleCalendar,
      send: {
        kind: "invitation",
        content: {
          subject: "",
          message: "Join us for tea, cake and games as we celebrate Remi and the baby on the way!",
          hero: "design",
          greeting: true,
          details: true,
          replyBy: true,
          gifts: true,
          giftsVia: "link",
          extras: false,
          button: "",
          from: "",
          replyTo: null,
          words: NO_SEND_WORDS,
          leftOut: [],
          offered: null,
        },
        greeting: "Glinda",
        designUrl: SAMPLE_DESIGN_CARD_URL,
        gifts: { titles: ["Remi & Max's Baby Registry"], note: null, kinds: ["Baby registry"] },
        colors: eventEmailColors({ event_type: "baby_shower" }),
      },
    }),
  },
};

// The host mentions the registry instead of linking straight to it. The line
// opens the gifts on the guest's invitation.
export const EventInvitationMentionsRegistry: Story = {
  parameters: leadsTo(
    { to: "pages-event-invitation-guest-view--with-registries-and-gift-note", via: "The registry is on the invitation", kind: "email" },
  ),
  args: {
    subject: "You're invited: Remi's Baby Shower",
    from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
    html: eventInvitationHtml({
      guestName: "Glinda Upland",
      hostName: "Aunt Linda & Grandma Jo",
      event: sampleEventEmail,
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      giftsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5#gifts",
      ...sampleCalendar,
      send: {
        kind: "invitation",
        content: {
          subject: "",
          message: "Join us for tea, cake and games as we celebrate Remi and the baby on the way!",
          hero: "none",
          greeting: true,
          details: true,
          replyBy: true,
          gifts: true,
          giftsVia: "mention",
          extras: false,
          button: "",
          from: "",
          replyTo: null,
          words: NO_SEND_WORDS,
          leftOut: [],
          offered: null,
        },
        greeting: "Glinda",
        gifts: { titles: ["Remi & Max's Baby Registry"], note: null, kinds: ["Baby registry"] },
        colors: eventEmailColors({ event_type: "baby_shower" }),
      },
    }),
  },
};

// The host's own words for every line, their own From name, two lists with a
// gift note, and a dark color with no picture.
export const EventInvitationInTheirWords: Story = {
  args: {
    subject: "Tea, cake & tiny socks",
    from: '"Remi&Max 🍼 via Regibee" <regibee@invites.regibee.com>',
    html: eventInvitationHtml({
      guestName: "Glinda Upland",
      hostName: "Aunt Linda & Grandma Jo",
      event: { ...sampleEventEmail, signup: { title: "Food", mealTrain: false } },
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      giftsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5#gifts",
      ...sampleCalendar,
      send: {
        kind: "invitation",
        content: {
          subject: "Tea, cake & tiny socks",
          message: "Join us for tea, cake and games as we celebrate the baby on the way!",
          hero: "none",
          greeting: true,
          details: true,
          replyBy: true,
          gifts: true,
          giftsVia: "link",
          extras: true,
          button: "Count me in",
          from: "Remi&Max 🍼",
          replyTo: null,
          words: {
            eyebrow: "A little party for a little person",
            heading: "Come meet the bump",
            greeting: "Dearest [name]!",
            hosted: "With love from your hosts, Linda & Jo",
            replyBy: "Let us know by [date], so there's enough cake.",
            gifts: "Our lists, if you'd like ideas",
            giftsMention: "",
            signup: "Bringing something? Pick it when you reply.",
            exchange: "",
            closing: "Can't wait to see you,\nRemi & Max",
            footer: "",
          },
          leftOut: [],
          offered: null,
        },
        greeting: "Glinda",
        gifts: {
          titles: ["Remi & Max's Baby Registry", "Books for the baby"],
          note: "Please bring a book instead of a card.",
          kinds: ["Baby registry", "Wishlist"],
        },
        colors: eventEmailColors({ event_type: "baby_shower", theme_color: "#1b2a4a" }),
      },
    }),
  },
};

// A save the date: the date, no RSVP, no reply-by or gift lines.
export const EventSaveTheDate: Story = {
  args: {
    subject: "Save the date: Remi's Baby Shower",
    from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
    html: eventInvitationHtml({
      guestName: "Glinda Upland",
      hostName: "Aunt Linda & Grandma Jo",
      event: sampleEventEmail,
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      giftsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5#gifts",
      ...sampleCalendar,
      send: {
        kind: "save_the_date",
        content: {
          subject: "",
          message: "Save the date! The invitation with all the details will follow.",
          hero: "design",
          greeting: true,
          details: true,
          replyBy: false,
          gifts: false,
          giftsVia: "link",
          extras: false,
          button: "",
          from: "",
          replyTo: null,
          words: NO_SEND_WORDS,
          leftOut: [],
          offered: null,
        },
        greeting: "Glinda",
        designUrl: SAMPLE_DESIGN_CARD_URL,
        colors: eventEmailColors({ event_type: "baby_shower" }),
      },
    }),
  },
};

// The reminder to guests who haven't replied.
export const EventInvitationReminder: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "Reminder: will you be at Remi's Baby Shower?",
    from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
    html: eventInvitationHtml({
      guestName: "Glinda",
      hostName: "Aunt Linda & Grandma Jo",
      event: sampleEventEmailWithGifts,
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      giftsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5#gifts",
      ...sampleCalendar,
      reminder: true,
    }),
  },
};

// The usual reminder: it says what it's for after "Hi Glinda,", with no title over it.
export const EventInvitationReminderWithNote: Story = {
  args: {
    subject: "Reminder: will you be at Remi's Baby Shower?",
    from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
    html: eventInvitationHtml({
      guestName: "Glinda",
      hostName: "Aunt Linda & Grandma Jo",
      event: sampleEventEmailWithGifts,
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      giftsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5#gifts",
      ...sampleCalendar,
      send: {
        kind: "reminder",
        content: defaultSendContent("reminder", sampleSendSetup.context),
        greeting: "Glinda",
        designUrl: SAMPLE_DESIGN_CARD_URL,
        colors: eventEmailColors({ event_type: "baby_shower" }),
      },
    }),
  },
};

export const RsvpGuestConfirmation: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo({ to: "pages-event-invitation-guest-view--with-registries-and-gift-note", via: "See the invitation or change your RSVP", kind: "email" }),
  },
  args: {
    subject: "You're going to Remi's Baby Shower",
    html: rsvpGuestConfirmationHtml({
      guestName: "Glinda",
      status: "yes",
      partySize: 2,
      event: sampleEventEmailWithGifts,
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      calendarUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE",
      inExchange: true,
      accountOffer: sampleRsvpOffer,
    }),
  },
};

// A family Christmas where everyone gives everyone. Everyone's lists are on
// the invitation, so the email only asks guests to add theirs.
const sampleChristmasEmail = {
  title: "Christmas at Aunt Linda's",
  hostedBy: "Aunt Linda",
  date: "Friday, December 25, 2026",
  time: "2 – 8 PM PST",
  locationName: "Aunt Linda's",
  locationAddress: "88 Evergreen Ln\nPortland, OR 97201",
  exchange: { kind: "everyone" as const },
};

export const ChristmasInvitation: Story = {
  args: {
    subject: "You're invited: Christmas at Aunt Linda's",
    from: '"Aunt Linda via Regibee" <regibee@invites.regibee.com>',
    html: eventInvitationHtml({
      guestName: "Glinda",
      hostName: "Aunt Linda",
      event: sampleChristmasEmail,
      rsvpUrl: "https://regibee.com/e/christmas-at-aunt-lindas-k3m9q2xa?g=Q2hyaXN0bWFzIGxpbms",
      giftsUrl: "https://regibee.com/e/christmas-at-aunt-lindas-k3m9q2xa?g=Q2hyaXN0bWFzIGxpbms#gifts",
      ...sampleCalendar,
    }),
  },
};

// A guest who said yes without a wishlist yet is asked to add one.
export const ChristmasRsvpWithoutWishlist: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "You're going to Christmas at Aunt Linda's",
    html: rsvpGuestConfirmationHtml({
      guestName: "Glinda",
      status: "yes",
      partySize: 2,
      event: sampleChristmasEmail,
      rsvpUrl: "https://regibee.com/e/christmas-at-aunt-lindas-k3m9q2xa?g=Q2hyaXN0bWFzIGxpbms",
      calendarUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE",
      inExchange: true,
      hasWishlist: false,
    }),
  },
};

export const RsvpHostNotification: Story = {
  parameters: leadsTo(
    { to: "pages-event-host-page--guests-tab", via: "See your guest list", kind: "email" },
  ),
  args: {
    subject: "Glinda Upland is going to Remi's Baby Shower",
    to: "linda@example.com",
    html: rsvpHostNotificationHtml({
      hostName: "Linda",
      guestName: "Glinda Upland",
      status: "yes",
      partySize: 2,
      note: "Wouldn't miss it! Bringing Goodnight Moon.",
      eventTitle: "Remi's Baby Shower",
      attending: 14,
      pending: 6,
      manageUrl: "https://regibee.com/dashboard/events/abc",
    }),
  },
};

// A guest who can't come leaves out the event's details.
export const RsvpGuestDeclined: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "You can't make it to Remi's Baby Shower",
    html: rsvpGuestConfirmationHtml({
      guestName: "Glinda",
      status: "no",
      partySize: 1,
      event: sampleEventEmailWithGifts,
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
    }),
  },
};

// A guest who wasn't on the list added themselves from the event link.
export const RsvpHostNotificationNewGuest: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "Boq might come to Remi's Baby Shower",
    to: "linda@example.com",
    html: rsvpHostNotificationHtml({
      hostName: "Linda",
      guestName: "Boq",
      status: "maybe",
      partySize: 1,
      eventTitle: "Remi's Baby Shower",
      attending: 14,
      pending: 6,
      manageUrl: "https://regibee.com/dashboard/events/abc",
      newGuest: true,
    }),
  },
};

// Sent to a registry's owners when someone who doesn't manage it links it to
// their event.
// ── Sign-up sheets and RSVP questions ────────────────────────

const samplePotluckEmail = {
  title: "Friendsgiving Potluck",
  hostedBy: "Glinda & Elphaba",
  date: "Saturday, November 21, 2026",
  time: "4 – 9 PM PST",
  locationName: "The Emerald Apartment",
  locationAddress: "12 Yellow Brick Rd, Apt 3\nSan Francisco, CA 94110",
  mapUrl: "https://www.google.com/maps/search/?api=1&query=12%20Yellow%20Brick%20Rd",
  signup: { title: "Bring a dish", mealTrain: false },
};

// A potluck: what the guest signed up to bring, and their answers to the host's questions.
export const RsvpGuestConfirmationWithSignups: Story = {
  args: {
    subject: "You're going to Friendsgiving Potluck",
    html: rsvpGuestConfirmationHtml({
      guestName: "Fiyero",
      status: "yes",
      partySize: 2,
      event: samplePotluckEmail,
      rsvpUrl: "https://regibee.com/e/friendsgiving-potluck-r7t2m9wq?g=Rml5ZXJvcyBsaW5r",
      calendarUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE",
      signups: ["Side (Mac and cheese)", "Drinks (Sparkling cider)"],
      answers: [{ label: "Allergies or dietary needs", value: "Galinda is vegetarian" }],
    }),
  },
};

// A meal train's invitation leaves the address out: guests get it once they sign up.
export const MealTrainInvitation: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "You're invited: Meals for Remi & Max",
    from: '"Aunt Linda via Regibee" <regibee@invites.regibee.com>',
    html: eventInvitationHtml({
      guestName: "Glinda",
      hostName: "Aunt Linda",
      event: { title: "Meals for Remi & Max", hostedBy: "Aunt Linda", signup: { title: "Meals", mealTrain: true } },
      message: "Remi and Max are home with the baby! Drop off between 5 and 6. They're vegetarian.",
      rsvpUrl: "https://regibee.com/e/meals-for-remi-and-max-c5h8k2pz?g=R2xpbmRhcyBsaW5r",
      giftsUrl: "https://regibee.com/e/meals-for-remi-and-max-c5h8k2pz?g=R2xpbmRhcyBsaW5r#gifts",
      ...sampleCalendar,
    }),
  },
};

// "Message everyone going", written by the host.
export const GuestMessage: Story = {
  args: {
    subject: "About Remi's Baby Shower",
    from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
    html: guestMessageHtml({
      guestName: "Glinda",
      hostName: "Aunt Linda & Grandma Jo",
      eventTitle: "Remi's Baby Shower",
      body: "Parking on Sunnyside fills up fast. There's more on Ward St, a block over.\n\nSee you Saturday!",
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
    }),
  },
};

// Two people replied to a guest's comments since the last of these emails.
export const GuestCommentReplies: Story = {
  args: {
    subject: "Aunt Linda and Nessa replied to your comments on Remi's Baby Shower",
    html: commentRepliesHtml({
      eventTitle: "Remi's Baby Shower",
      replies: [
        { name: "Aunt Linda", body: "Just yourself! We have plenty of food.", comment: "Can I bring anything?" },
        { name: "Nessa", body: "I have room for two.", comment: "Anyone want to carpool from downtown?" },
      ],
      commentsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5#comments",
    }),
  },
};

// Sent when the host changes the date, time or place.
export const EventChanged: Story = {
  args: {
    subject: "New time and place: Remi's Baby Shower",
    from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
    html: eventChangedHtml({
      guestName: "Glinda",
      hostName: "Aunt Linda & Grandma Jo",
      event: { ...sampleEventEmail, time: "3 – 6 PM PDT", locationName: "Linda's house", locationAddress: "88 Hillcrest Rd\nOakland, CA 94618" },
      changes: [
        { label: "Time", before: "2 – 5 PM PDT", after: "3 – 6 PM PDT" },
        { label: "Place", before: "Grandma Jo's garden, 1450 Sunnyside Ave, Berkeley, CA 94703", after: "Linda's house, 88 Hillcrest Rd\nOakland, CA 94618" },
      ],
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      calendarUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE",
    }),
  },
};

const dayBeforeEmail = {
  subject: "Reminder: Remi's Baby Shower is tomorrow",
  from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
};
const sampleDayBefore = {
  subject: dayBeforeEmail.subject,
  hostName: "Aunt Linda & Grandma Jo",
  event: sampleSendSetup.details,
  colors: sampleSendSetup.colors,
  rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
  calendarUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE",
  icsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa/calendar?g=Qm9vayBmb3IgYSBiYWJ5",
};

// The day before, to a guest who's going, with what they signed up to bring and the host's note.
export const DayBeforeReminder: Story = {
  args: {
    ...dayBeforeEmail,
    html: dayBeforeReminderHtml({
      ...sampleDayBefore,
      reply: { status: "yes", people: 2 },
      signups: ["Side (Mac and cheese)"],
      note: "Park on Rose Street.",
    }),
  },
};

// The same, to a guest who said maybe. This event has no uploaded picture, so its design leads.
export const DayBeforeReminderMaybe: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    ...dayBeforeEmail,
    html: dayBeforeReminderHtml({
      ...sampleDayBefore,
      event: { ...sampleSendSetup.details, imageUrl: null },
      designUrl: SAMPLE_DESIGN_CARD_URL,
      reply: { status: "maybe", people: 1 },
    }),
  },
};

// The same, to a guest who hasn't replied, while RSVPs are open.
export const DayBeforeReminderNoReply: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: { ...dayBeforeEmail, html: dayBeforeReminderHtml({ ...sampleDayBefore, reply: { status: "pending", people: 1 } }) },
};

export const RegistryLinked: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "Linda Upland linked your registry to Remi's Baby Shower",
    to: "max@example.com",
    html: registryLinkedHtml({
      ownerName: "Max",
      linkedByName: "Linda Upland",
      registryTitle: "Baby Remi's Bookshelf",
      eventTitle: "Remi's Baby Shower",
      eventDate: "Saturday, March 14, 2026",
      eventUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa",
      registryDashboardUrl: "https://regibee.com/dashboard/registry/abc",
    }),
  },
};

export const CoHostInvite: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "Linda Upland asked you to co-host Remi's Baby Shower",
    to: "jo@example.com",
    html: coHostInviteHtml({
      inviterName: "Linda Upland",
      eventTitle: "Remi's Baby Shower",
      inviteUrl: "https://regibee.com/host-invite/abc123token",
    }),
  },
};

// Sent to the person a shower is for when the host chose "Ask them to make
// one" in the "What are you planning?" picker.
export const ListRequest: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "Linda Upland asked you to make a baby registry for Remi's Baby Shower",
    from: '"Linda Upland via Regibee" <regibee@invites.regibee.com>',
    to: "remi@example.com",
    html: listRequestHtml({
      honoreeName: "Remi",
      hostName: "Linda Upland",
      eventTitle: "Remi's Baby Shower",
      eventDate: "Saturday, December 5, 2026",
      listNoun: "baby registry",
      requestUrl: "https://regibee.com/list-request/abc123token",
    }),
  },
};

// Sent to the host once that person makes their list.
export const ListMade: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "Remi made their baby registry for Remi's Baby Shower",
    to: "linda@example.com",
    html: listMadeHtml({
      honoreeName: "Remi",
      listNoun: "baby registry",
      eventTitle: "Remi's Baby Shower",
      eventUrl: "https://regibee.com/dashboard/events/abc?tab=gifts",
    }),
  },
};

// Sent to each person in a gift exchange when the host draws names. This one
// has a Regibee wishlist and gift ideas. A mailed exchange adds the address.
export const ExchangeAssignment: Story = {
  parameters: leadsTo(
    { to: "components-secretsantacard--regibee-wishlist-and-ideas", via: "See your Secret Santa page", kind: "email" },
  ),
  args: {
    subject: "Your Secret Santa name for Holiday Gift Swap",
    from: '"Aunt Linda via Regibee" <regibee@invites.regibee.com>',
    to: "boq@example.com",
    html: exchangeAssignmentHtml({
      giverName: "Boq",
      gifteeName: "Elphaba",
      eventTitle: "Holiday Gift Swap",
      hostName: "Aunt Linda",
      budget: "$25",
      eventDate: "Saturday, December 19, 2026",
      mailed: false,
      wishlist: { url: "https://regibee.com/r/elphabas-wishlist-3k9d", title: "Elphaba's Wishlist" },
      giftIdeas: "Books about animals, green tea, a sturdy umbrella",
      pageUrl: "https://regibee.com/e/holiday-gift-swap-p4w8n2rt?g=token-g5",
    }),
  },
};

// Names drawn a second time: this replaces the first email.
export const ExchangeAssignmentRedraw: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "New Secret Santa name for Holiday Gift Swap",
    from: '"Aunt Linda via Regibee" <regibee@invites.regibee.com>',
    to: "boq@example.com",
    html: exchangeAssignmentHtml({
      giverName: "Boq",
      gifteeName: "Nessa",
      eventTitle: "Holiday Gift Swap",
      hostName: "Aunt Linda",
      budget: "$25",
      eventDate: "Saturday, December 19, 2026",
      mailed: true,
      shippingAddress: "12 Munchkin Lane\nEmerald City, OZ 10001",
      pageUrl: "https://regibee.com/e/holiday-gift-swap-p4w8n2rt?g=token-g5",
      redraw: true,
    }),
  },
};

// ── Account emails ───────────────────────────────────────────

// Supabase sends these itself, from the files `npm run auth-emails` writes.
// The link is a sample of the one Supabase puts in.
const sampleAuthLink =
  "https://example.supabase.co/auth/v1/verify?token=pkce_0a1b2c3d4e5f&type=signup&redirect_to=https://regibee.com/auth/callback";

export const AuthConfirmSignup: Story = {
  parameters: leadsTo(
    { to: "components-dashboardhome--no-lists-yet", via: "Confirm email address", kind: "email" },
    { to: "email-templates--welcome", via: "After confirming", kind: "email" },
  ),
  args: {
    subject: AUTH_EMAILS.confirmation.subject,
    to: "max@example.com",
    html: AUTH_EMAILS.confirmation.html(sampleAuthLink),
  },
};

export const AuthResetPassword: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: AUTH_EMAILS.recovery.subject,
    to: "max@example.com",
    html: AUTH_EMAILS.recovery.html(sampleAuthLink.replace("type=signup", "type=recovery")),
  },
};

// ── Follows ──────────────────────────────────────────────────

export const FollowRequest: Story = {
  parameters: leadsTo(
    { to: "components-followlists--with-everything", via: "Review request", kind: "email" },
  ),
  args: {
    subject: "Grandma Dorothy wants to follow you on Regibee",
    to: "max@example.com",
    html: followRequestHtml({
      followerName: "Grandma Dorothy",
      profileUrl: "https://regibee.com/u/grandma-dorothy-r4d8w2nb6h",
      reviewUrl: "https://regibee.com/dashboard/account#follow-requests",
      settingsUrl: "https://regibee.com/dashboard/account#profile",
    }),
  },
};

export const FollowInvite: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "Grandma Dorothy wants to follow you on Regibee",
    html: followInviteHtml({
      inviterName: "Grandma Dorothy",
      inviterEmail: "dorothy@example.com",
      inviteUrl: "https://regibee.com/follow-invite/abc123",
    }),
  },
};

// ── Birthdays ────────────────────────────────────────────────

const sampleBirthdays = [
  {
    name: "Glinda Upland",
    date: "2026-03-03",
    linkUrl: "https://regibee.com/r/glindas-wishlist-7k2m",
    linkTo: "list" as const,
  },
  {
    name: "Toto",
    date: "2026-03-03",
    parentName: "Dorothy Gale",
    linkUrl: "https://regibee.com/r/totos-wishlist-4n8p",
    linkTo: "list" as const,
  },
];

// Ten days before a followed person's birthday.
export const BirthdayReminder: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "pages-public-registry-gift-giver-view--birthday-wishlist", via: "See Glinda Upland's wishlist", kind: "email" },
    ),
  },
  args: {
    subject: birthdayReminderSubject(sampleBirthdays.slice(0, 1), 10),
    to: "max@example.com",
    html: birthdayReminderHtml({
      toName: "Max",
      days: 10,
      birthdays: sampleBirthdays.slice(0, 1),
      ideasUrl: "https://regibee.com/dashboard/saved/ideas",
      settingsUrl: "https://regibee.com/dashboard/account#birthday-emails",
    }),
  },
};

// The reader linked "Mom" in their gift ideas to the person whose birthday it is.
export const BirthdayReminderWithIdeas: Story = {
  args: {
    subject: birthdayReminderSubject(sampleBirthdays.slice(0, 1), 10),
    to: "max@example.com",
    html: birthdayReminderHtml({
      toName: "Max",
      days: 10,
      birthdays: [{ ...sampleBirthdays[0], savedIdeas: { name: "Mom", count: 2 } }],
      ideasUrl: "https://regibee.com/dashboard/saved/ideas",
      settingsUrl: "https://regibee.com/dashboard/account#birthday-emails",
    }),
  },
};

// Two birthdays on the same day go in one email, as a list.
export const BirthdayReminderSeveral: Story = {
  args: {
    subject: birthdayReminderSubject(sampleBirthdays, 10),
    to: "max@example.com",
    html: birthdayReminderHtml({
      toName: "Max",
      days: 10,
      birthdays: sampleBirthdays,
      ideasUrl: "https://regibee.com/dashboard/saved/ideas",
      settingsUrl: "https://regibee.com/dashboard/account#birthday-emails",
    }),
  },
};

// ── Added after the email audit ──────────────────────────────

// To invited guests who haven't said no, when the host deletes the event.
export const EventCancelled: Story = {
  args: {
    subject: "Cancelled: Remi's Baby Shower",
    from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
    html: eventCancelledHtml({
      guestName: "Glinda",
      hostName: "Aunt Linda & Grandma Jo",
      eventTitle: "Remi's Baby Shower",
      date: "Saturday, March 14, 2026",
    }),
  },
};

// To guests when the host cancels the event but keeps its page up, with a note.
export const EventCancelledWithNote: Story = {
  args: {
    subject: "Cancelled: Remi's Baby Shower",
    from: '"Aunt Linda & Grandma Jo via Regibee" <regibee@invites.regibee.com>',
    html: eventCancelledHtml({
      guestName: "Glinda",
      hostName: "Aunt Linda & Grandma Jo",
      eventTitle: "Remi's Baby Shower",
      date: "Saturday, March 14, 2026",
      note: "So sorry, the baby came early! We'll celebrate with a sip and see once everyone's settled.",
      invitationUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
    }),
  },
};

// To a guest the host took off a sign-up row, or whose row the host removed.
export const SignupRemoved: Story = {
  args: {
    subject: "Change to your sign-up: Friendsgiving",
    from: '"Aunt Linda via Regibee" <regibee@invites.regibee.com>',
    html: signupRemovedHtml({
      hostName: "Aunt Linda",
      eventTitle: "Friendsgiving",
      claims: ["Side (Mac and cheese)"],
      sheetGone: false,
      rsvpUrl: "https://regibee.com/e/friendsgiving-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
    }),
  },
};

// To everyone who signed up, when the host removes the whole sheet.
export const SignupSheetRemoved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "Change to your sign-up: Meals for Remi & Max",
    from: '"Aunt Linda via Regibee" <regibee@invites.regibee.com>',
    html: signupRemovedHtml({
      hostName: "Aunt Linda",
      eventTitle: "Meals for Remi & Max",
      claims: ["Mon, Mar 2: Dinner (Veggie lasagna)", "Wed, Mar 4: Dinner"],
      sheetGone: true,
      rsvpUrl: "https://regibee.com/e/meals-for-remi-and-max-c5h8k2pz?g=Qm9vayBmb3IgYSBiYWJ5",
    }),
  },
};

// A guest said yes after the event filled up, so they're on the waitlist.
export const RsvpGuestWaitlisted: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "You're on the waitlist for Remi's Baby Shower",
    html: rsvpGuestConfirmationHtml({
      guestName: "Glinda",
      status: "waitlist",
      partySize: 2,
      event: sampleEventEmailWithGifts,
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
    }),
  },
};

// A spot opened up, so a waitlisted guest is going now.
export const WaitlistAdmitted: Story = {
  args: {
    subject: "You're in: Remi's Baby Shower",
    html: waitlistAdmittedHtml({
      guestName: "Glinda",
      partySize: 2,
      event: { ...sampleEventEmailWithGifts, videoUrl: "https://zoom.us/j/123456789" },
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      calendarUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE",
      icsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa/calendar",
    }),
  },
};

// On an event set to "Ask to join": tells each host someone asked.
export const JoinRequestHost: Story = {
  args: {
    subject: "Madame Morrible asked to join Remi's Baby Shower",
    to: "linda@example.com",
    html: joinRequestHostHtml({
      hostName: "Linda",
      guestName: "Madame Morrible",
      answer: "yes",
      partySize: 2,
      note: "Nessa's friend from Shiz. We'd love to come!",
      eventTitle: "Remi's Baby Shower",
      waiting: 3,
      manageUrl: "https://regibee.com/dashboard/events/abc",
    }),
  },
};

// A guest on their own link asked for a new email, and the host approves it.
export const EmailChangeHost: Story = {
  args: {
    subject: "Elphaba asked to change their email",
    to: "linda@example.com",
    html: emailChangeHostHtml({
      hostName: "Linda",
      guestName: "Elphaba",
      oldEmail: "elphaba@shiz.edu",
      newEmail: "elphaba.thropp@example.com",
      eventTitle: "Remi's Baby Shower",
      manageUrl: "https://regibee.com/dashboard/events/abc?tab=guests",
    }),
  },
};

// A host approved a request to join, so the person gets their own link.
export const JoinRequestApproved: Story = {
  args: {
    subject: "You're in: Remi's Baby Shower",
    html: joinRequestApprovedHtml({
      guestName: "Madame Morrible",
      status: "yes",
      partySize: 2,
      event: sampleEventEmailWithGifts,
      rsvpUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa?g=Qm9vayBmb3IgYSBiYWJ5",
      calendarUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE",
      icsUrl: "https://regibee.com/e/remis-baby-shower-k3m9q2xa/calendar?g=Qm9vayBmb3IgYSBiYWJ5",
    }),
  },
};

// A host declined a request to join. It says nothing about the event's details.
export const JoinRequestDeclined: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "Your request to join Remi's Baby Shower",
    html: joinRequestDeclinedHtml({ guestName: "Madame Morrible", eventTitle: "Remi's Baby Shower" }),
  },
};

// To a guest who said they bought an item the owners then deleted.
export const BuyerGiftRemoved: Story = {
  args: {
    subject: '"Glass Baby Bottles, 4 Pack" was taken off Remi & Max\'s Baby Registry',
    html: giftRemovedBuyerHtml({
      buyerName: "Glinda",
      itemTitle: "Glass Baby Bottles, 4 Pack",
      parentName: "Remi & Max",
      registryTitle: "Remi & Max's Baby Registry",
      bought: true,
      listUrl: "https://regibee.com/r/remi-and-max-baby",
    }),
  },
};

// The same, for a guest who had only reserved it.
export const BuyerReservationRemoved: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: '"Glass Baby Bottles, 4 Pack" was taken off Remi & Max\'s Baby Registry',
    html: giftRemovedBuyerHtml({
      buyerName: "Glinda",
      itemTitle: "Glass Baby Bottles, 4 Pack",
      parentName: "Remi & Max",
      registryTitle: "Remi & Max's Baby Registry",
      bought: false,
      listUrl: "https://regibee.com/r/remi-and-max-baby",
    }),
  },
};

// Once, right after a new account confirms its address.
export const Welcome: Story = {
  args: {
    subject: "Welcome to Regibee",
    html: welcomeHtml({
      name: "Glinda",
      newListUrl: "https://regibee.com/dashboard/new",
      eventsUrl: "https://regibee.com/dashboard/events",
    }),
  },
};

// To the person who asked to follow, once it's approved.
export const FollowApproved: Story = {
  parameters: {
    storyScreenshot: { skip: true },
    ...leadsTo(
      { to: "pages-profile--followed", via: "See Glinda Upland's profile", kind: "email" },
    ),
  },
  args: {
    subject: "Glinda Upland approved your follow request",
    to: "dorothy@example.com",
    html: followApprovedHtml({ followeeName: "Glinda Upland", profileUrl: "https://regibee.com/u/glinda" }),
  },
};

const digestGifts = [
  {
    shownName: "Auntie Glinda",
    title: "Glass Baby Bottles, 4 Pack",
    kind: "given" as const,
    quantity: 2,
    amount: null,
    message: "Can't wait to meet the little one!",
    imageUrl: "/hero/bottle.svg",
  },
  {
    shownName: "Uncle Oz",
    title: "Organic Cotton Bibs",
    kind: "given" as const,
    quantity: 1,
    amount: null,
    message: null,
    imageUrl: "/hero/bib.svg",
  },
  {
    shownName: "Secret Santa",
    title: "Nursery Furniture Fund",
    kind: "fund" as const,
    quantity: 1,
    amount: 50,
    message: null,
    imageUrl: null,
  },
];

// Once a day, to a manager who chose one summary instead of an email per gift.
export const OwnerGiftDigest: Story = {
  args: {
    subject: "3 new gifts on Remi & Max's Baby Registry",
    html: giftDigestHtml({
      lists: [
        {
          title: "Remi & Max's Baby Registry",
          url: "https://regibee.com/dashboard/registry/abc?tab=purchases",
          gifts: digestGifts,
        },
      ],
      settingsUrl: "https://regibee.com/dashboard/account#gift-emails",
    }),
  },
};

// A few days after a list's date: who gave what, to thank them.
export const OwnerThanksReminder: Story = {
  args: {
    subject: "Say thanks for your gifts from Remi & Max's Baby Registry",
    html: thanksReminderHtml({
      registryTitle: "Remi & Max's Baby Registry",
      gifts: digestGifts,
      listUrl: "https://regibee.com/dashboard/registry/abc?tab=purchases",
      settingsUrl: "https://regibee.com/dashboard/account#gift-emails",
    }),
  },
};

const planWeek: PlanWeek = {
  count: 5,
  daysToGo: 26,
  more: 0,
  groups: [
    {
      who: "You",
      todos: [
        { id: "a", label: "Pick a theme and colors", when: "Past due, Feb 25", late: true },
        { id: "b", label: "Order the cake", when: "Thursday", late: false },
      ],
    },
    { who: "Maria", todos: [{ id: "c", label: "Buy decorations, plates and cups", when: "Friday", late: false }] },
    { who: "Nobody yet", todos: [{ id: "d", label: "Ask who has folding chairs and a table to borrow", when: "Saturday", late: false }] },
    { who: "Nobody has signed up yet", todos: [{ id: "e", label: "Bring a cooler of ice", when: "Sunday", late: false }] },
  ],
};

// On a Monday before the party, to each host who can change the plan.
export const HostsPlanWeek: Story = {
  args: {
    subject: planWeekSubject("Sam's Baby Shower", planWeek),
    html: planWeekHtml({
      eventTitle: "Sam's Baby Shower",
      week: planWeek,
      todosUrl: "https://regibee.com/dashboard/events/abc?tab=planning&part=todos",
      settingsUrl: "https://regibee.com/dashboard/account#plan-emails",
    }),
  },
};

// The only host, with one thing due. Everything is theirs, so there are no names.
export const HostsPlanWeekAlone: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: planWeekSubject("Jordan's 6th Birthday", { count: 1 }),
    html: planWeekHtml({
      eventTitle: "Jordan's 6th Birthday",
      week: { count: 1, daysToGo: 5, more: 0, groups: [{ who: null, todos: [{ id: "a", label: "Pick up the balloons", when: "Friday", late: false }] }] },
      todosUrl: "https://regibee.com/dashboard/events/abc?tab=planning&part=todos",
      settingsUrl: "https://regibee.com/dashboard/account#plan-emails",
    }),
  },
};

// A Secret Santa's reminder before the event, with their person's wishlist.
export const ExchangeReminder: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: "Reminder: your Secret Santa gift for Holiday Gift Swap",
    from: '"Aunt Linda via Regibee" <regibee@invites.regibee.com>',
    to: "boq@example.com",
    html: exchangeAssignmentHtml({
      giverName: "Boq",
      gifteeName: "Elphaba",
      eventTitle: "Holiday Gift Swap",
      hostName: "Aunt Linda",
      budget: "$25",
      eventDate: "Saturday, December 19, 2026",
      mailed: false,
      wishlist: { url: "https://regibee.com/r/elphabas-wishlist-3k9d", title: "Elphaba's Wishlist" },
      pageUrl: "https://regibee.com/e/holiday-gift-swap-p4w8n2rt?g=token-g5",
      reason: "reminder",
      daysLeft: 3,
    }),
  },
};

// A Secret Santa's person added their first wishlist after the draw.
export const ExchangeWishlistAdded: Story = {
  args: {
    subject: "Elphaba added a wishlist for Holiday Gift Swap",
    from: '"Aunt Linda via Regibee" <regibee@invites.regibee.com>',
    to: "boq@example.com",
    html: exchangeAssignmentHtml({
      giverName: "Boq",
      gifteeName: "Elphaba",
      eventTitle: "Holiday Gift Swap",
      hostName: "Aunt Linda",
      budget: "$25",
      eventDate: "Saturday, December 19, 2026",
      mailed: false,
      wishlist: { url: "https://regibee.com/r/elphabas-wishlist-3k9d", title: "Elphaba's Wishlist" },
      pageUrl: "https://regibee.com/e/holiday-gift-swap-p4w8n2rt?g=token-g5",
      reason: "wishlist",
    }),
  },
};

// Supabase sends this to the new address when someone changes their account's email.
export const AuthChangeEmail: Story = {
  args: {
    subject: AUTH_EMAILS.email_change.subject,
    to: "max.new@example.com",
    html: AUTH_EMAILS.email_change.html(sampleAuthLink.replace("type=signup", "type=email_change"), {
      from: "max@example.com",
      to: "max.new@example.com",
    }),
  },
};

// And this to the old address once the new one is confirmed.
export const AuthEmailChanged: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  args: {
    subject: AUTH_NOTIFICATIONS.email_changed.subject,
    to: "max@example.com",
    html: AUTH_NOTIFICATIONS.email_changed.html({ from: "max@example.com", to: "max.new@example.com" }),
  },
};

// Supabase sends this after a password changes.
export const AuthPasswordChanged: Story = {
  parameters: { storyScreenshot: { skip: true } },
  args: {
    subject: AUTH_NOTIFICATIONS.password_changed.subject,
    html: AUTH_NOTIFICATIONS.password_changed.html(),
  },
};

// ── Reports ──────────────────────────────────────────────────

/** Someone reported a comment. It goes to the support team, with the reporter as reply-to when signed in. */
export const SupportReportReceived: Story = {
  args: {
    subject: "New report: a comment, harassment or hate",
    to: "contact@regibee.com",
    html: reportReceivedHtml({
      what: "a comment",
      reason: "Harassment or hate",
      note: "This keeps happening.",
      facts: [
        { label: "Comment", value: "A comment someone shouldn't have posted." },
        { label: "Written by", value: "Theo Marsh" },
        { label: "On", value: "Backyard movie night" },
      ],
      reportsUrl: "https://regibee.com/support/reports",
      canReply: true,
    }),
  },
};
