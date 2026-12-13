// The public pages about each kind of thing Regibee makes: /baby-registry,
// /wishlist, /invitations and /gift-exchange. They're for people who don't know
// Regibee yet, often arriving from a search, so the home page, the footer and
// the sitemap all link them.
//
// Each feature here must be something Regibee does today. Check the code before
// adding one. The Chrome extension and the phone app aren't listed while their
// store listings are private to testers.
//
// This file has no imports, so the sitemap, the footer and the stories can all
// read it. The page markup is OccasionLanding (src/components/occasion-landing.tsx).

export type OccasionPageIcon =
  | "baby"
  | "cake"
  | "calendar"
  | "checklist"
  | "eye-off"
  | "gift"
  | "heart"
  | "link"
  | "mail"
  | "message"
  | "palette"
  | "piggy-bank"
  | "shuffle"
  | "users";

/** Where each page lives. The pictures for each are in src/components/occasion-landing.tsx. */
export type OccasionPath = "/baby-registry" | "/wishlist" | "/invitations" | "/gift-exchange";

export interface OccasionPage {
  path: OccasionPath;
  /** The short name in links: the footer and the other pages' "More" links. */
  label: string;
  tint: "blush" | "sunshine" | "mint" | "teal";
  /** The browser tab and search result title, before " | Regibee". */
  title: string;
  /** The search result description. About 150 characters. */
  description: string;
  /** The page's h1. Its second part goes on a line of its own, with a marker stroke under it. */
  headline: [string, string];
  intro: string;
  /** The main button's words. It opens sign-up. */
  cta: string;
  /** A demo page that shows this kind of thing, as a guest sees it. */
  demo: { href: string; label: string };
  /** The heading over the features: what the person does, then what Regibee does. */
  promise: [string, string];
  features: { icon: OccasionPageIcon; title: string; text: string }[];
  steps: [string, string, string];
  /** The other half of the celebration: the event for a list, the gifts for an event. */
  together: { title: string; text: string; link: { href: OccasionPath; label: string } };
  /** The heading over the last button. */
  closing: string;
}

export const OCCASION_PAGES: OccasionPage[] = [
  {
    path: "/baby-registry",
    label: "Baby registry",
    tint: "blush",
    title: "Baby registry from any store",
    description:
      "Make a free baby registry with items from any store, a checklist of what new parents need, gift funds and group gifts. Share one link.",
    headline: ["A baby registry with gifts", "from any store"],
    intro: "Add anything from any shop to one list. Guests see what's left and reserve it, so nothing comes twice.",
    cta: "Start your baby registry",
    demo: { href: "/demo", label: "See an example registry" },
    promise: ["You get the nursery ready.", "Regibee keeps the list."],
    features: [
      { icon: "link", title: "Any store", text: "Paste a link from any shop, and Regibee fills in the details." },
      { icon: "checklist", title: "Baby checklist", text: "A checklist of what most new parents need, with picks for car seats and strollers." },
      { icon: "gift", title: "No duplicates", text: "Guests reserve a gift before they buy it. No account needed." },
      { icon: "piggy-bank", title: "Gift funds", text: "Ask for help with diapers, childcare or college. Guests pay you directly." },
      { icon: "users", title: "Group gifts", text: "Friends can chip in together on a big item, like a stroller." },
      { icon: "baby", title: "Bought it early?", text: "Mark what you already ordered. Guests can cover its cost instead." },
    ],
    steps: [
      "Make your registry and add what you need.",
      "Share one link with friends and family.",
      "See who gave what, with a reminder to send thank-you notes.",
    ],
    together: {
      title: "The shower, too",
      text: "Send the invitation, see who's coming, and put your registry right on it.",
      link: { href: "/invitations", label: "See invitations" },
    },
    closing: "Ready for baby?",
  },
  {
    path: "/wishlist",
    label: "Wishlists",
    tint: "sunshine",
    title: "Birthday and Christmas wishlists",
    description:
      "Make a free wishlist for birthdays, Christmas or any day, with gifts from any store. Share it with a link, and keep what's been bought a surprise.",
    headline: ["Wishlists for birthdays, Christmas", "and every day"],
    intro: "Keep one list for each occasion, or one for your kids. Family and friends see what you'd like and what's already taken.",
    cta: "Make your wishlist",
    demo: { href: "/demo/r/max-turns-30", label: "See an example wishlist" },
    promise: ["You make the wish.", "Regibee keeps the secret."],
    features: [
      { icon: "link", title: "Any store", text: "Add gifts from any shop, or write in something with no link." },
      { icon: "eye-off", title: "Keep it a surprise", text: "Hide what's been bought from yourself. Guests still see it." },
      { icon: "heart", title: "Gift profile", text: "Share your sizes, colors and likes, and choose who sees each." },
      { icon: "cake", title: "Birthday reminders", text: "People who follow you can get an email before your birthday." },
      { icon: "baby", title: "Lists for your kids", text: "Make a list for each child, with their own sizes and likes." },
      { icon: "users", title: "Group gifts", text: "Friends can chip in together on something bigger." },
    ],
    steps: [
      "Make a list and add what you'd like.",
      "Share the link, or show it on your profile.",
      "Guests reserve gifts, so nobody buys the same one.",
    ],
    together: {
      title: "Having a party?",
      text: "Make the invitation here, too. Your wishlist goes right on it, and you see who's coming.",
      link: { href: "/invitations", label: "See invitations" },
    },
    closing: "What would you love?",
  },
  {
    path: "/invitations",
    label: "Invitations",
    tint: "mint",
    title: "Online invitations with RSVPs",
    description:
      "Send free online invitations for parties, showers and get-togethers. Collect RSVPs, keep a guest list, post updates and link a gift list.",
    headline: ["Online invitations", "with RSVPs"],
    intro: "Make an invitation for a party, a shower or a potluck. Guests answer from their own link, and you see who's coming.",
    cta: "Make an invitation",
    demo: { href: "/demo/e/max-turns-30-dinner", label: "See an example invitation" },
    promise: ["You pick the day.", "Regibee counts the yeses."],
    features: [
      { icon: "palette", title: "Your design", text: "Start from a ready-made design, then change the colors, photo and fonts." },
      { icon: "mail", title: "Invite by email or text", text: "Email guests from Regibee, or text them their link from your own phone." },
      { icon: "users", title: "Guest list", text: "Set a limit and a waitlist, ask about meals, and add co-hosts." },
      { icon: "calendar", title: "Reminders and updates", text: "Guests get a reminder before the day, and a note when the time or place changes." },
      { icon: "message", title: "Comments", text: "Guests can leave a note for everyone, if you turn comments on." },
      { icon: "heart", title: "Families", text: "One person can answer for the whole family." },
    ],
    steps: [
      "Make the invitation and add your guests.",
      "Send it by email or text.",
      "Watch the RSVPs come in, and post updates as plans change.",
    ],
    together: {
      title: "The gifts and the food, too",
      text: "Link a registry or wishlist to the invitation, and let guests sign up to bring something.",
      link: { href: "/wishlist", label: "See wishlists" },
    },
    closing: "What are you celebrating?",
  },
  {
    path: "/gift-exchange",
    label: "Gift exchange",
    tint: "teal",
    title: "Secret Santa and gift exchange",
    description:
      "Run a free Secret Santa or gift exchange online. Draw names, keep couples apart, set a budget, and let everyone share a wishlist.",
    headline: ["Secret Santa and gift exchanges,", "without the hat"],
    intro: "Invite everyone, draw names in one click, and let each person see only who they got.",
    cta: "Start a gift exchange",
    demo: { href: "/demo/e/friendsmas-secret-santa", label: "See an example exchange" },
    promise: ["You bring the gift.", "Regibee draws the names."],
    features: [
      { icon: "shuffle", title: "Draw names", text: "Everyone gets one person. Nobody draws themselves." },
      { icon: "users", title: "Keep pairs apart", text: "Stop couples drawing each other, and avoid last year's matches." },
      { icon: "piggy-bank", title: "Set a budget", text: "Everyone sees the spending limit and the date of the draw." },
      { icon: "gift", title: "Wishlists", text: "Each person links a wishlist, so their giver knows what they'd like." },
      { icon: "mail", title: "Mailed exchanges", text: "Not meeting up? Only the person who draws someone sees their address." },
      { icon: "heart", title: "Or everyone gives", text: "Skip the draw, and everyone shares a wishlist with the group." },
    ],
    steps: [
      "Make the exchange and invite everyone.",
      "Guests say they're in and link a wishlist.",
      "Draw names. Each person sees who they got.",
    ],
    together: {
      title: "The party, too",
      text: "Every exchange has its own invitation and RSVPs. Add a sign-up sheet for who's bringing what.",
      link: { href: "/invitations", label: "See invitations" },
    },
    closing: "Ready to draw names?",
  },
];

export function occasionPage(path: OccasionPath): OccasionPage {
  const page = OCCASION_PAGES.find((p) => p.path === path);
  if (!page) throw new Error(`No occasion page at ${path}`);
  return page;
}
