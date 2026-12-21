// A small icon and a color for each thing on an event's plan, picked from
// the words a host typed. "Order the cake" gets a cake, in the color of food.
// Nobody chooses them and nothing is saved, so they follow a new name at once.
//
// The first rule that fits wins, so a narrow one goes above a wide one:
// "Cake knife" is a cake, not a knife. When nothing fits, each kind of thing
// has a plain icon of its own. src/components/event-planning/icons.tsx
// draws them.
//
// Only shared files here.

import { activitiesAt, type Activity, type EventPlan, type PlanRowKind, type ScheduleRow, type Supply, type Todo } from "./event-planning.ts";

/** What a thing is about. Each has a color, the same in every list. */
export type PlanTone = "food" | "decor" | "game" | "place" | "people" | "gift" | "day";

export type PlanIconName =
  | "apple" | "armchair" | "baby" | "balloon" | "blocks" | "book" | "cake" | "calendar" | "camera" | "candy" | "car" | "checklist" | "clock" | "coffee" | "cookie"
  | "cups" | "dice" | "door" | "droplets" | "egg" | "fire" | "flower" | "gift" | "guests" | "hand" | "heart" | "ice" | "ice-cream" | "invitation" | "leaf" | "light" | "message"
  | "music" | "no-talking" | "notebook" | "package" | "paint" | "party" | "pen" | "phone" | "pin" | "pizza" | "popcorn" | "pot" | "puzzle" | "salad" | "sandwich" | "scissors"
  | "shield" | "shirt" | "shopping" | "sparkles" | "speaker" | "sun" | "tag" | "take-back" | "tent" | "trash" | "trophy" | "umbrella" | "utensils" | "wallet" | "wine";

export interface PlanIcon {
  name: PlanIconName;
  tone: PlanTone;
}

const rule = (pattern: RegExp, name: PlanIconName, tone: PlanTone) => ({ pattern, name, tone });

const RULES = [
  // At a shower the guest of honor isn't drinking, so never a wine glass for these.
  rule(/\b(no|without|non-?) ?alcohol|\bnon-?alcoholic\b|\bmocktails?\b/, "cups", "food"),

  // What someone does, said at the start.
  rule(/^(take|bring|give) back\b|^return\b/, "take-back", "place"),
  rule(/^(clean|tidy)\b|\btrash\b|\brecycl/, "trash", "day"),
  rule(/^pack up\b|^pay, and pack\b/, "trash", "day"),
  rule(/^pack\b/, "package", "day"),
  rule(/^set up\b|^put out the (cake and )?decor/, "party", "decor"),
  rule(/^(guests?|kids|everyone|family)\b.*\barrives?\b/, "guests", "people"),
  rule(/\btheme\b/, "paint", "decor"),
  rule(/\btape\b.*\bscissors\b|\bscissors\b.*\btape\b/, "scissors", "day"),
  rule(/^plates\b/, "utensils", "food"),
  rule(/\bno gifts\b/, "gift", "gift"),
  rule(/\bbooks?\b.* instead|\balphabet book|\bchildren's books?\b/, "book", "game"),
  rule(/^(book|choose|decide|confirm|reserve)\b.*\b(hall|room|venue|spot|home|place|booking|bookings|table)\b|\bpick a (place|venue)\b|\bpermit\b/, "pin", "place"),

  // Guests and messages.
  rule(/\b(guest|invite) list\b/, "checklist", "people"),
  rule(/\bregistry\b|\bwish ?list\b|\bgift (note|bag|table)\b/, "gift", "gift"),
  rule(/\binvit|\bsave the date/, "invitation", "people"),
  rule(/\ballerg|\bmedicine\b|\bfirst aid\b|\bsafe\b/, "shield", "food"),
  rule(/\bremind\b|\brepl(y|ies|ied)\b|\brsvps?\b/, "message", "people"),
  rule(/\bfinal count\b|\bheadcount\b/, "guests", "people"),
  rule(/\bbudget\b|\bwho pays\b|\bdeposit\b|\btip\b/, "wallet", "day"),
  rule(/\bthank/, "heart", "gift"),
  rule(/\bgift (list|log)\b|\bwho gave what\b/, "notebook", "gift"),
  rule(/\bprizes?\b|\bwinners?\b|\braffle\b|\btrophy\b|\bmedals?\b/, "trophy", "gift"),
  rule(/\bfavors?\b|\bgoody bags?\b|\bgoodie bags?\b/, "shopping", "gift"),

  // Games whose names say something else.
  rule(/\bdon.?t say\b|\bclothes ?pins?\b/, "no-talking", "game"),
  rule(/\bguess the price\b/, "tag", "game"),
  rule(/\bin the jar\b|\bpiñata|\bpinata/, "candy", "game"),
  rule(/\bname that tune\b|\bmusical\b|\bfreeze dance\b|\bkaraoke\b/, "music", "game"),

  rule(/\b(board|card|lawn|yard|party|minute) games?\b/, "dice", "game"),
  rule(/^decorate\b(?!.*cake)/, "paint", "game"),

  // Food and drinks.
  rule(/\bcup ?cakes?\b|\bcakes?\b|\bcandles?\b/, "cake", "food"),
  rule(/\bpizzas?\b/, "pizza", "food"),
  rule(/\bice cream\b|\bpopsicles?\b/, "ice-cream", "food"),
  rule(/\bpopcorn\b/, "popcorn", "food"),
  rule(/\bcookies?\b|\bbrownies?\b|\bpastr|\bmuffins?\b|\bdonuts?\b|\bdoughnuts?\b/, "cookie", "food"),
  rule(/\bcandy\b|\bcandies\b|\bsweets\b|\blollipops?\b/, "candy", "food"),
  rule(/\bsandwich|\bburgers?\b|\bsliders?\b|\bbagels?\b|\bbuns?\b|\bhot dogs?\b|\btacos?\b|\bwraps?\b/, "sandwich", "food"),
  rule(/\bquiches?\b|\beggs?\b/, "egg", "food"),
  rule(/\bsalads?\b|\bveg(gie|etable|gies)/, "salad", "food"),
  rule(/\bfruits?\b|\bberr(y|ies)\b|\bapples?\b/, "apple", "food"),
  rule(/\bcoffee\b|\btea\b|\bcocoa\b/, "coffee", "food"),
  rule(/\bwine\b|\bbeer\b|\bcocktails?\b|\bchampagne\b|\bbubbly\b|\balcohol\b|^toasts$|\b(a|give a|first) toast\b|\bcorkscrew\b|\bbottle opener\b/, "wine", "food"),
  rule(/\bcoolers?\b|\bice\b/, "ice", "food"),
  rule(/\bgrill|\bheaters?\b|\bbbq\b|\bbarbecue\b|\bcharcoal\b|\bcampfire\b|\bcookout\b/, "fire", "food"),
  rule(/\bgrocer|\bbuy the (food|drinks)/, "shopping", "food"),
  rule(/\bheat\b|\bcook\b|\bbake\b|\bmake what you can\b/, "pot", "food"),
  rule(/\bcups?\b|\bdrinks?\b|\bjuice|\blemonade\b|\bsoda\b|\bpunch\b|\bbottled water\b|\bsparkling\b/, "cups", "food"),
  rule(/\b(food|menu|meals?|dish(es)?|snacks?|bites?|lunch|dinner|brunch|breakfast|desserts?|cater|catering|cheese|crackers|chips|dips?|hummus|pasta|chicken|meatballs?|skewers?|toasts|plates?|forks?|spoons?|napkins?|platters?|utensils|eats?|appetizers?|potluck)\b/, "utensils", "food"),

  // Decorations.
  rule(/\bballoons?\b/, "balloon", "decor"),
  rule(/\bphotos?\b|\bphoto(booth| corner)|\bcamera\b|\bpictures?\b|\bbackdrop\b|\bvideo\b/, "camera", "decor"),
  rule(/\bflowers?\b|\bbouquets?\b|\bcenterpieces?\b|\bvases?\b/, "flower", "decor"),
  rule(/\bgreenery\b|\bleaf\b|\bleaves\b|\bplants?\b|\beucalyptus\b|\bseed/, "leaf", "decor"),
  rule(/\blights?\b|\blanterns?\b|\bfairy lights\b/, "light", "decor"),
  rule(/\bdecor|\bbanners?\b|\bgarlands?\b|\bstreamers?\b|\btable ?(covers?|cloths?|runners?)\b|\bconfetti\b|\bsigns?\b/, "party", "decor"),

  // The place.
  rule(/\bcanop(y|ies)\b|\btents?\b/, "tent", "place"),
  rule(/\brains?\b|\bweather\b|\bumbrellas?\b/, "umbrella", "place"),
  rule(/\bchairs?\b|\btables\b|\btables? and chairs?\b|\bfolding table|\bsofas?\b|\bbench(es)?\b|\bcushions?\b|\bblankets?\b|\bsit down\b|\brentals?\b|\bwhat you rented\b/, "armchair", "place"),
  rule(/\bparking\b|\bget (them )?(there|home)\b|\bcars?\b|\bdrive\b|\brides?\b|\bpick ?up\b/, "car", "place"),
  rule(/\bvenue\b|\bhall\b|\brestaurant\b|\baddress\b|\bmap\b/, "pin", "place"),

  // Games and things to do.
  rule(/\bmusic\b|\bplaylist\b|\bsongs?\b|\btunes?\b|\bdanc/, "music", "game"),
  rule(/\bspeakers?\b/, "speaker", "day"),
  rule(/\bpuzzles?\b|\bscavenger\b|\btreasure\b|\bhunt\b|\bescape\b/, "puzzle", "game"),
  rule(/\bpaints?\b|\bpainting\b|\bcrafts?\b|\bcolou?ring\b|\bdraw|\bcrayons?\b|\bmarkers?\b(?!.*scissors)|\bstickers?\b|\bdecorate\b|\bchalk\b|\bglue\b|\bplay ?dough\b|\bslime\b/, "paint", "game"),
  rule(/\bbubbles?\b|\bwater (play|games?|balloons?|table)\b|\bsprinkler\b|\bsplash\b/, "droplets", "game"),
  rule(/\bblocks?\b|\btoys?\b|\bfree play\b|^play\b|\bsand\b/, "blocks", "game"),
  rule(/\bwish(es)?\b|\bmemor(y|ies)\b|\banswer (cards|sheets)\b|\bnotes?\b|\bcards?\b|\badvice\b|\bpens?\b|\bpencils?\b|\bwrite\b|\bletters?\b|\bsign-in\b/, "pen", "game"),
  rule(/\bgames?\b|\btrivia\b|\bbingo\b|\brac(e|es|ing)\b|\brelay\b|\bcharades\b|\bguess|\bquiz\b|\bdice\b|\bsimon says\b|\bhow well\b|\btwo truths\b/, "dice", "game"),
  rule(/\bbab(y|ies)\b|\bdiapers?\b|\bonesies?\b|\bbodysuits?\b|\bbottles?\b/, "baby", "game"),
  rule(/\bactivit/, "dice", "game"),

  // People and gifts.
  rule(/\bgifts?\b|\bpresents?\b|\bunwrap/, "gift", "gift"),
  rule(/\bgoodbye\b|\bguests leave\b/, "door", "people"),
  rule(/\bhelp(ers?)?\b|\bvolunteers?\b/, "hand", "people"),
  rule(/\barrives?\b|\bwelcome\b|\bguests?\b|\bkids\b|\bparents?\b|\bfamily\b|\bmingle\b|\btalk\b|\bpartner\b|\bneighbors?\b/, "guests", "people"),
  rule(/\bsurprise\b/, "sparkles", "people"),

  // The rest.
  rule(/\btape\b|\bscissors\b|\bstring\b/, "scissors", "day"),
  rule(/\blabels?\b|\bname tags?\b|\bprices?\b/, "tag", "day"),
  rule(/\bsunscreen\b|\bbug spray\b|\bshade\b/, "sun", "day"),
  rule(/\bshirts?\b|\boutfits?\b|\bdress\b|\bwear\b|\bcostumes?\b/, "shirt", "day"),
  rule(/\bcall\b|\bphone\b|\bcharger\b|\bconfirm\b/, "phone", "day"),
  rule(/\bdate\b|\bcalendar\b/, "calendar", "day"),
  rule(/\bbags?\b|\bbuy\b|\border\b|\bshop/, "shopping", "day"),
  rule(/\bbox(es)?\b/, "package", "day"),
];

/** The headings a ready-made plan sorts supplies under, and the ones hosts usually type. */
const GROUP_TONES: [RegExp, PlanIcon][] = [
  [/food|drink|menu|plates|cups|tableware|kitchen/i, { name: "utensils", tone: "food" }],
  [/decor|flowers/i, { name: "party", tone: "decor" }],
  [/activit|games?/i, { name: "package", tone: "game" }],
  [/tables|chairs|furniture|seating|rental/i, { name: "armchair", tone: "place" }],
  [/gift|favor|prize/i, { name: "gift", tone: "gift" }],
  [/for the day/i, { name: "package", tone: "day" }],
];

const PLAIN: Partial<Record<PlanRowKind, PlanIcon>> = {
  activity: { name: "dice", tone: "game" },
  time: { name: "clock", tone: "day" },
  supply: { name: "package", tone: "day" },
};

/** Which icon a thing's own words get, or null when none fits. */
export function iconFor(label: string): PlanIcon | null {
  // Names from a phone have curly quotes.
  const words = label.toLowerCase().replace(/[‘’]/g, "'");
  const found = RULES.find(({ pattern }) => pattern.test(words));
  return found ? { name: found.name, tone: found.tone } : null;
}

/**
 * The icon and color for a row. A supply takes the color of its heading and
 * an activity is always the games' color, so a list reads as one thing.
 */
export function planIcon(kind: PlanRowKind, label: string, group = ""): PlanIcon {
  const own = iconFor(label);
  if (kind === "activity") return { ...(own ?? PLAIN.activity!), tone: "game" };
  if (kind === "supply") {
    const heading = GROUP_TONES.find(([pattern]) => pattern.test(group))?.[1];
    return own ? { ...own, tone: heading?.tone ?? own.tone } : (heading ?? PLAIN.supply!);
  }
  return own ?? PLAIN[kind] ?? { name: "checklist", tone: "day" };
}

// ── Which icon each kind of row gets ──────────────────────
// The website (src/components/event-planning/icons.tsx) and the phone app draw these.

export const todoIcon = (todo: Pick<Todo, "label">) => planIcon("todo", todo.label);
export const supplyIcon = (supply: Pick<Supply, "label" | "group">) => planIcon("supply", supply.label, supply.group);
export const activityIcon = (activity: Pick<Activity, "label">) => planIcon("activity", activity.label);

/** A time named after its one activity looks like that activity. One with games in it and no icon of its own gets dice. */
export function timeIcon(row: Pick<ScheduleRow, "label" | "activityIds">, plan: Pick<EventPlan, "activities">): PlanIcon {
  const activities = activitiesAt(row, plan);
  if (activities.length === 1 && activities[0].label === row.label) return activityIcon(activities[0]);
  return iconFor(row.label) ?? (activities.length > 0 ? { name: "dice", tone: "game" } : planIcon("time", row.label));
}
