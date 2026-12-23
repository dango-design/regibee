import type { GiftHistory, HistoryGift, HistoryPerson } from "@/lib/gift-history";

// A made-up gift history for the stories: a couple, parents, and friends with
// and without profiles.

export const SAMPLE_TODAY = "2026-12-27";

function person(key: string, name: string, extra: Partial<HistoryPerson> = {}): HistoryPerson {
  return {
    key,
    id: `00000000-0000-4000-8000-00000000000${key}`,
    name,
    household: null,
    position: null,
    publicId: null,
    path: null,
    photoUrl: null,
    alsoNames: [],
    isPartner: false,
    ...extra,
  };
}

const profile = (publicId: string) => ({ publicId, path: `/u/${publicId}` });

let minute = 0;
function gift(id: string, way: "in" | "out", title: string, people: string[], extra: Partial<HistoryGift> = {}): HistoryGift {
  minute += 1;
  return {
    id,
    source: "noted",
    way,
    title,
    note: null,
    occasion: "Christmas",
    year: 2026,
    month: null,
    people,
    ours: "both",
    imageUrl: null,
    giftArt: null,
    list: null,
    eventId: null,
    thanked: false,
    thank: null,
    createdAt: `2026-12-26T10:${String(59 - minute).padStart(2, "0")}:00Z`,
    ...extra,
  };
}

export const SAMPLE_HISTORY: GiftHistory = {
  people: [
    person("1", "Max Rivera", { isPartner: true, ...profile("max") }),
    person("2", "Glinda Upland", { household: "gf", position: 0, ...profile("glinda") }),
    person("3", "Fiyero Tigelaar", { household: "gf", position: 1, ...profile("fiyero") }),
    person("4", "Mom", { household: "md", position: 0, ...profile("linda") }),
    person("5", "Dad", { household: "md", position: 1 }),
    person("6", "Oz Diggs", profile("oz")),
    person("7", "Aunt Rose"),
  ],
  gifts: [
    gift("g1", "in", "Dutch oven", ["2", "3"], { note: "The green one" }),
    gift("g2", "in", "Wool blanket", ["4", "5"], {
      source: "regibee",
      list: { title: "Remi & Max's Christmas wishlist", href: "/r/remi-and-max", isRegistry: false },
      thank: { registryId: "r1", giverName: "Mom", message: "Stay warm this winter!" },
    }),
    gift("g3", "out", "Coffee set", ["2", "3"]),
    gift("g4", "in", "Beeswax candles", ["7"]),
    gift("g5", "out", "Slippers", ["4", "5"], { thanked: false }),
    gift("g6", "in", "Baby carrier", ["2", "3", "6"], { occasion: "Baby shower", month: 11, thanked: true }),
    gift("g7", "out", "Cast iron skillet", ["6"], { occasion: "Birthday", month: 1, ours: "me" }),
    gift("g8", "in", "Board game", ["2", "3"], { year: 2025, thanked: true }),
    gift("g9", "out", "Hand cream set", ["2", "3"], { year: 2025 }),
    gift("g10", "in", "Puzzle", ["6"], { year: 2025, thanked: true }),
    gift("g11", "in", "Wool socks", ["7"], { year: 2025, thanked: true }),
    gift("g12", "in", "Slippers", ["4", "5"], { year: 2025, thanked: true }),
  ],
  followed: [
    { publicId: "fiyero", name: "Fiyero Tigelaar", path: "/u/fiyero", photoUrl: null },
    { publicId: "glinda", name: "Glinda Upland", path: "/u/glinda", photoUrl: null },
    { publicId: "linda", name: "Linda Chen", path: "/u/linda", photoUrl: null },
    { publicId: "max", name: "Max Rivera", path: "/u/max", photoUrl: null },
    { publicId: "oz", name: "Oz Diggs", path: "/u/oz", photoUrl: null },
    { publicId: "sam", name: "Sam Lee", path: "/u/sam", photoUrl: null },
  ],
};

export const EMPTY_HISTORY: GiftHistory = { people: [], gifts: [], followed: SAMPLE_HISTORY.followed };

const ok = async () => ({ success: true as const });
const okEntry = async () => ({ success: true as const, id: `s${++minute}`, entryKey: "gf" });

/** Server actions can't run in Storybook. These answer without saving. */
export const SAMPLE_ACTIONS = {
  save: okEntry,
  remove: ok,
  setPartner: ok,
  savePeople: okEntry,
  merge: okEntry,
  removePeople: ok,
  nothing: ok,
  finish: ok,
  thanked: ok,
};
