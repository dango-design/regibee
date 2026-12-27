// Inspiration: things someone wants to come back to, saved where only they can
// see them. Often a reel or a TikTok, and often a look rather than a product.
// A save isn't on any list. When its owner finds a product they want, they add
// that to a wishlist by itself, and the video and the note stay here. See
// .claude/rules/inspiration.md.
//
// Nothing here opens a saved link or reads the page behind it. Instagram
// doesn't let apps read its posts, so a card shows the site's name and what
// the person wrote.
//
// This file has no imports, so the website, the phone app and the unit tests
// (inspiration.test.ts) can all use it.

export const INSPIRATION_TITLE_MAX = 300;
export const INSPIRATION_NOTE_MAX = 1000;
const URL_MAX = 2048;

export const INSPIRATION_INTRO = "Things you like and want to come back to. Only you can see these.";

export interface Inspiration {
  id: string;
  url: string | null;
  title: string | null;
  note: string | null;
  createdAt: string;
}

export interface InspirationRow {
  id: string;
  url: string | null;
  title: string | null;
  note: string | null;
  created_at: string;
}

export const INSPIRATION_COLUMNS = "id, url, title, note, created_at";

export function toInspiration(row: InspirationRow): Inspiration {
  return { id: row.id, url: row.url, title: row.title, note: row.note, createdAt: row.created_at };
}

/** What the website's form and the app send. Any one of them is enough. */
export interface InspirationInput {
  url?: string | null;
  title?: string | null;
  note?: string | null;
}

export interface InspirationFields {
  url: string | null;
  title: string | null;
  note: string | null;
}

function parse(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.includes(".") ? url : null;
  } catch {
    return null;
  }
}

interface Site {
  name: string;
  /** The site's own domains. Their subdomains count too, like vm.tiktok.com. */
  domains: RegExp;
  /** What a card says when the save has no name. */
  unnamed: string;
  /** Which of the site's pages are posts. Its shops and profiles aren't. */
  post: (url: URL) => boolean;
}

const anyPath = (url: URL) => url.pathname.length > 1;

const SITES: Site[] = [
  {
    name: "Instagram",
    domains: /(^|\.)(instagram\.com|instagr\.am)$/,
    unnamed: "Instagram post",
    post: (url) => /^\/(?:[^/]+\/)?(?:reels?|p|tv|share|stories)\//.test(url.pathname),
  },
  {
    name: "TikTok",
    domains: /(^|\.)tiktok\.com$/,
    unnamed: "TikTok video",
    post: (url) =>
      /^(vm|vt)\.tiktok\.com$/.test(url.hostname)
        ? anyPath(url)
        : url.hostname !== "shop.tiktok.com" && /^\/(?:t\/|@[^/]+\/(?:video|photo)\/)/.test(url.pathname),
  },
  {
    name: "YouTube",
    domains: /(^|\.)(youtube\.com|youtu\.be)$/,
    unnamed: "YouTube video",
    post: (url) => (url.hostname === "youtu.be" ? anyPath(url) : /^\/(?:shorts\/|live\/|watch$)/.test(url.pathname)),
  },
  {
    name: "Pinterest",
    domains: /(^|\.)(pin\.it|pinterest\.(com|ca|co\.uk|com\.au|de|fr|es|it|jp|com\.mx))$/,
    unnamed: "Pinterest pin",
    post: (url) => (url.hostname === "pin.it" ? anyPath(url) : url.pathname.startsWith("/pin/")),
  },
  {
    name: "Facebook",
    domains: /(^|\.)(facebook\.com|fb\.watch)$/,
    unnamed: "Facebook video",
    post: (url) =>
      url.hostname === "fb.watch"
        ? anyPath(url)
        : /^\/(?:reel\/|watch\/?$|share\/[rv]\/|[^/]+\/videos\/)/.test(url.pathname),
  },
  {
    name: "Snapchat",
    domains: /(^|\.)snapchat\.com$/,
    unnamed: "Snapchat video",
    post: (url) => /^\/(?:t|spotlight)\//.test(url.pathname),
  },
  {
    name: "Threads",
    domains: /(^|\.)threads\.(net|com)$/,
    unnamed: "Threads post",
    post: (url) => /^\/(?:t\/|@[^/]+\/post\/)/.test(url.pathname),
  },
  {
    name: "X",
    domains: /(^|\.)(x|twitter)\.com$/,
    unnamed: "Post on X",
    post: (url) => /\/status\//.test(url.pathname),
  },
];

function siteOf(url: URL): Site | null {
  return SITES.find((site) => site.domains.test(url.hostname)) ?? null;
}

/**
 * Whether a shared link is a post on a social site: a reel, a TikTok, a pin.
 * The app saves those to Inspiration right away. Anything else, a product on
 * TikTok Shop included, still opens the add item form.
 */
export function isSocialPost(raw: string | null | undefined): boolean {
  const url = parse(raw ?? "");
  return Boolean(url && siteOf(url)?.post(url));
}

/** "TikTok", or a site's address without "www.". Null when there's no link. */
export function inspirationSite(raw: string | null | undefined): string | null {
  const url = parse(raw ?? "");
  if (!url) return null;
  return siteOf(url)?.name ?? url.hostname.replace(/^www\./, "");
}

/** What a card is called: its name, or what the link is. */
export function inspirationName(save: Pick<Inspiration, "url" | "title">): string {
  if (save.title) return save.title;
  const url = parse(save.url ?? "");
  if (!url) return "Note";
  const site = siteOf(url);
  return site?.post(url) ? site.unnamed : (site?.name ?? url.hostname.replace(/^www\./, ""));
}

/** Link settings that say who shared it or how, not what it opens. */
const SHARE_SETTINGS =
  /^(?:utm_\w+|igshid|igsh|ig_\w+|img_index|fbclid|gclid|mibextid|si|feature|_[tr]|is_from_webapp|is_copy_url|sender_device|sender_web_id|share_\w+|sharer_\w+|social_share\w*|tt_from|u_code|checksum|sec_u(?:ser_)?id|timestamp|ugbiz_name|source|xmt)$/;

/**
 * A social post's link without the parts that say who shared it, so the same
 * video shared twice is one save. Another site's link is left as it is.
 */
export function cleanInspirationLink(raw: string): string {
  const url = parse(raw);
  if (!url || !siteOf(url)?.post(url)) return raw;
  for (const name of [...url.searchParams.keys()]) {
    if (SHARE_SETTINGS.test(name)) url.searchParams.delete(name);
  }
  return url.toString();
}

/** What a site says about itself, not about the post. */
const SITE_WORDS = /^(?:instagram|tiktok(?: - make your day)?|youtube|pinterest|facebook|snapchat|threads|x)$/i;

/** Checks and cleans what was sent. A save needs a link, a name or a note. */
export function parseInspiration(
  input: unknown,
): { fields: InspirationFields; error?: undefined } | { error: string; fields?: undefined } {
  const value = input && typeof input === "object" ? (input as Record<string, unknown>) : {};

  const rawUrl = typeof value.url === "string" ? value.url.trim() : "";
  let url: string | null = null;
  if (rawUrl) {
    const link = parse(/^[a-z][a-z0-9+.-]*:/i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    if (!link) return { error: "That link doesn't look right. Check it, or leave it out." };
    url = cleanInspirationLink(link.toString());
    if (url.length > URL_MAX) return { error: "That link is too long to save." };
  }

  let title = typeof value.title === "string" ? value.title.replace(/\s+/g, " ").trim() : "";
  if (url && SITE_WORDS.test(title)) title = "";
  if (title.length > INSPIRATION_TITLE_MAX) return { error: `Keep the name under ${INSPIRATION_TITLE_MAX} characters.` };

  const note = typeof value.note === "string" ? value.note.trim() : "";
  if (note.length > INSPIRATION_NOTE_MAX) return { error: `Keep the note under ${INSPIRATION_NOTE_MAX} characters.` };

  if (!url && !title && !note) return { error: "Add a link or a note." };
  return { fields: { url, title: title || null, note: note || null } };
}
