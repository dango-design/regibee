// Stores where owners can make their own registry, and how to recognise a
// link from one. Everything store-specific lives in this file so it's easy to
// update when a store changes its links or perks.
//
// Why it matters: when a guest buys through the link an owner copied from
// their store registry, the store counts the gift toward that registry, and
// the owner keeps perks like completion discounts and welcome boxes. A plain
// product link doesn't carry that.
//
// Never rewrite or strip the query string of a registry link. That's where the
// store keeps its registry tracking. Other links lose known ad and search
// tracking when they're saved, and only through src/lib/clean-link.ts.

export type StoreId = "amazon" | "target" | "walmart" | "potterybarnkids" | "babylist";

/**
 * How to tell a registry item link from a plain product link at one store.
 * The patterns come from real links: the 51 store links saved on a real
 * Regibee registry, plus the item links on the stores' own registry pages.
 */
interface LinkRules {
  /** Query params that must all be present for a registry item link. Matched ignoring case. */
  registryParams: string[];
  /** The store's product page paths. A product link without the registry params is a plain link. */
  productPath: RegExp;
  /** Hosts where product links follow these rules. Short-link hosts (a.co, amzn.to) aren't listed, because they hide the real link. */
  hosts: string[];
  /**
   * Captures the store's product ID from a product link's path, so a
   * registry link and a plain link to the same product count as one item.
   */
  productId: RegExp;
  /** The store's registry and list pages, which hold many items. A link to one isn't an item link. */
  listPath: RegExp;
}

/**
 * Where the browser extension reads the owner's registry items on the
 * store's own site. It reads only pages whose path matches.
 */
interface RegistryPage {
  path: RegExp;
  /** The page the extension's "Open" link goes to. */
  openUrl: string;
  /** False until someone has checked that the extension can read this store's page. */
  verified: boolean;
}

export interface StoreInfo {
  id: StoreId;
  name: string;
  /** Shown in copy, e.g. "Open your registry on target.com". */
  domain: string;
  /** Hostnames that belong to the store. Subdomains match too. */
  hosts: string[];
  /** Missing when we don't know the store's registry link format yet: its links are always "unknown". */
  links?: LinkRules;
  /** The copy-link step that says which page to copy from, when it matters. */
  openRegistryStep?: string;
  /** The copy-link step that says how to copy the item's link, when the store's registry page has no item links to copy. */
  copyItemLinkStep?: string;
  /** The same step in the phone app. */
  copyItemLinkStepOnPhone?: string;
  /** Missing when the extension can't read this store's registry yet. Needs `links` too. */
  registryPage?: RegistryPage;
}

export const STORES: StoreInfo[] = [
  {
    id: "amazon",
    name: "Amazon",
    domain: "amazon.com",
    hosts: ["amazon.com", "a.co", "amzn.to"],
    // Registry item links are /dp/<ASIN> links (sometimes /<slug>/dp/<ASIN>)
    // with colid and coliid, often with sbo, psc, th and others too. Every
    // item on the owner's "Your registry" page (/baby-reg/your-registry/...)
    // links this way. sbo alone isn't a marker: item links on the registry
    // home page carry sbo without colid.
    //
    // /clp/<ASIN> is a second product page layout. Google Shopping links
    // there. It's never a registry link, but it's the same product as
    // /dp/<ASIN>.
    links: {
      registryParams: ["colid", "coliid"],
      productPath: /\/(dp|gp\/product|clp)\//i,
      hosts: ["amazon.com"],
      productId: /\/(?:dp|gp\/product|clp)\/([A-Z0-9]{10})(?=[/?#]|$)/i,
      listPath: /^\/(baby-reg|registries|hz\/wishlist)(\/|$)/i,
    },
    openRegistryStep:
      'Open the "Your registry" page on amazon.com, not the registry home page.',
    // Checked on a real registry: /baby-reg/your-registry redirects to the
    // owner's own list, and every item there has its registry link, name,
    // price and image on the page.
    registryPage: {
      path: /^\/baby-reg\/your-registry/i,
      openUrl: "https://www.amazon.com/baby-reg/your-registry",
      verified: true,
    },
  },
  {
    id: "target",
    name: "Target",
    domain: "target.com",
    hosts: ["target.com"],
    // Registry item links are /p/<slug>/-/A-<tcin> with registryId and
    // itemLineNum, plus regMode, pageFrom, lnk and others. Target shows one
    // when the owner opens an item on their own view,
    // /gift-registry/my-registry. The page itself has no item links:
    // targetRegistryItemLink builds the same link.
    links: {
      registryParams: ["registryId"],
      productPath: /^\/p\//i,
      hosts: ["target.com"],
      productId: /\/A-(\d+)(?=[/?#]|$)/i,
      listPath: /^\/gift-registry(\/|$)/i,
    },
    openRegistryStep:
      "Open your own registry view at target.com/gift-registry/my-registry, not the guest view.",
    // Target's registry page has no item links to right-click, and the
    // page's own address is the whole registry's. Opening an item gives its
    // registry link.
    copyItemLinkStep:
      "Click the item to open it, then copy the address from the top of the browser. On a phone, use Share, then Copy.",
    copyItemLinkStepOnPhone: "Tap the item to open it, then use Share and Copy to copy its link.",
    // Checked on a real owner view on 2026-11-29: each item is a card with
    // the product's path and Target's id for the item, and the extension
    // builds the registry link from those (see targetRegistryItemLink). Still
    // unverified until the built extension has read a real page. The guest
    // view (/gift-registry/gift-giver) has no item links at all, so the
    // extension can't read that one.
    registryPage: {
      path: /^\/gift-registry\//i,
      openUrl: "https://www.target.com/gift-registry/my-registry",
      verified: false,
    },
  },
  {
    id: "walmart",
    name: "Walmart",
    domain: "walmart.com",
    hosts: ["walmart.com"],
    // Registry item links are /ip/seort/<id> with listRegistryId and
    // listRegistryType=BR. Every item on the registry page
    // (/registry/BR/<id>) links this way.
    links: {
      registryParams: ["listRegistryId"],
      productPath: /^\/ip\//i,
      hosts: ["walmart.com"],
      productId: /^\/ip\/(?:[^/?#]+\/)?(\d+)(?=[/?#]|$)/i,
      listPath: /^\/(registry|lists)(\/|$)/i,
    },
    // Checked on a real registry: the registry page lists every item with its
    // registry link, even without signing in.
    registryPage: {
      path: /^\/registry\//i,
      openUrl: "https://www.walmart.com/registry",
      verified: true,
    },
  },
  {
    id: "potterybarnkids",
    name: "Pottery Barn Kids",
    domain: "potterybarnkids.com",
    hosts: ["potterybarnkids.com"],
    // Registry item links are /products/<id>/ with wlid and wlitemid, plus
    // fromrgl and atrelev.
    links: {
      registryParams: ["wlid", "wlitemid"],
      productPath: /^\/products\//i,
      hosts: ["potterybarnkids.com"],
      productId: /^\/products\/([^/?#]+)/i,
      listPath: /^\/registry(\/|$)/i,
    },
    // The owner's registry page is /registry/<id>/registry-list.html. Each
    // item's name link has the price on the end of its aria-label, which
    // the reader takes off (src/lib/store-item-name.ts). Checked on a real
    // registry on 2026-11-30.
    registryPage: {
      path: /\/registry\//i,
      openUrl: "https://www.potterybarnkids.com/registry/",
      verified: true,
    },
  },
  {
    id: "babylist",
    name: "Babylist",
    domain: "babylist.com",
    hosts: ["babylist.com"],
    // Babylist has no registry item links: its items link to Babylist's own
    // product page (/gp/<slug>/<num>/<num>, no query string), or to another
    // shop. So its links stay "unknown", and the extension doesn't read it as
    // a store. It brings in a Babylist registry through Babylist's API
    // instead (extension/src/babylist-reader.ts). Checked 2026-11-30.
  },
];

const STORE_IDS = new Set<string>(STORES.map((s) => s.id));

export function isStoreId(value: unknown): value is StoreId {
  return typeof value === "string" && STORE_IDS.has(value);
}

export function getStore(id: StoreId): StoreInfo {
  return STORES.find((s) => s.id === id)!;
}

function parseUrl(raw: string | null | undefined): URL | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

function hostMatches(hostname: string, host: string): boolean {
  return hostname === host || hostname.endsWith(`.${host}`);
}

/** The store a link belongs to, or null for any other site. */
export function detectStore(raw: string | null | undefined): StoreInfo | null {
  const url = parseUrl(raw);
  if (!url) return null;
  const hostname = url.hostname.toLowerCase();
  return STORES.find((s) => s.hosts.some((h) => hostMatches(hostname, h))) ?? null;
}

/**
 * The store to offer "Open it again" for when a guest comes back from this
 * link, or null. Amazon sometimes stops a browser it hasn't seen before with a
 * "Continue shopping" page, whose button goes to its home page, or with a sign
 * in. Opening the same link a second time shows the item. We haven't seen
 * another store do this.
 */
export function storeToReopen(raw: string | null | undefined): StoreInfo | null {
  const store = detectStore(raw);
  return store?.id === "amazon" ? store : null;
}

/** True when the link is on the given store's site. Used to check registry links in settings. */
export function isLinkForStore(raw: string, storeId: StoreId): boolean {
  return detectStore(raw)?.id === storeId;
}

/**
 * - "registry": a registry item link, so gifts bought through it count toward
 *   the owner's store registry.
 * - "plain": a store product page link without the registry params.
 * - "unknown": anything else, such as short links, registry pages, or stores
 *   whose registry links we haven't seen. Treat it neutrally.
 */
export type StoreLinkKind = "registry" | "plain" | "unknown";

export function classifyStoreLink(
  raw: string | null | undefined
): { store: StoreInfo; kind: StoreLinkKind } | null {
  const url = parseUrl(raw);
  if (!url) return null;
  const store = detectStore(url.toString());
  if (!store) return null;
  const rules = store.links;
  if (!rules) return { store, kind: "unknown" };

  // Only product page links count either way. A registry page link (say
  // /gift-registry/gift-giver?registryId=...) also carries the registry
  // params, but it isn't an item.
  const hostname = url.hostname.toLowerCase();
  const isProductLink =
    rules.hosts.some((h) => hostMatches(hostname, h)) && rules.productPath.test(url.pathname);
  if (!isProductLink) return { store, kind: "unknown" };

  const params = new Set([...url.searchParams.keys()].map((k) => k.toLowerCase()));
  const hasRegistryParams = rules.registryParams.every((p) => params.has(p.toLowerCase()));
  return { store, kind: hasRegistryParams ? "registry" : "plain" };
}

/** True for a product page at a store whose links we know, registry link or not. */
export function isStoreProductLink(raw: string | null | undefined): boolean {
  const kind = classifyStoreLink(raw)?.kind;
  return kind === "registry" || kind === "plain";
}

/**
 * The store whose registry or list page this link opens, or null. Such a link
 * holds every item on the registry, so a guest sent there has to find the
 * item themselves. It's "unknown" to classifyStoreLink.
 */
export function storeListPageFor(raw: string | null | undefined): StoreInfo | null {
  const url = parseUrl(raw);
  if (!url) return null;
  const store = detectStore(url.toString());
  const rules = store?.links;
  if (!store || !rules) return null;
  const hostname = url.hostname.toLowerCase();
  if (!rules.hosts.some((h) => hostMatches(hostname, h))) return null;
  return rules.listPath.test(url.pathname) ? store : null;
}

/**
 * True for a store's short link, such as a.co/d/... It hides the product's
 * real address, so nothing in it says which product it opens or whether it's
 * a registry link.
 */
export function isShortStoreLink(raw: string | null | undefined): boolean {
  const url = parseUrl(raw);
  if (!url) return false;
  const rules = detectStore(url.toString())?.links;
  if (!rules) return false;
  const hostname = url.hostname.toLowerCase();
  return !rules.hosts.some((h) => hostMatches(hostname, h));
}

/**
 * The address to save in place of a short link: the page it opened, when
 * that's a product page at the same store. Null when `raw` isn't a short link,
 * or it led anywhere else. The page's address is kept exactly, so a registry
 * link stays one.
 */
export function fullLinkForShortLink(
  raw: string | null | undefined,
  pageUrl: string | null | undefined
): string | null {
  if (!pageUrl || !isShortStoreLink(raw)) return null;
  const page = classifyStoreLink(pageUrl);
  if (!page || page.kind === "unknown" || page.store.id !== detectStore(raw)?.id) return null;
  return pageUrl;
}

/**
 * The store whose registry a gift bought through this link counts toward, or
 * null. A registry item link counts on its own. A short link never does, since
 * it may open a plain product page. Any other link we can't classify counts
 * only if the owner linked that store.
 */
export function registryStoreFor(
  raw: string | null | undefined,
  linkedStores: StoreId[]
): StoreInfo | null {
  const result = classifyStoreLink(raw);
  if (!result) return null;
  if (result.kind === "registry") return result.store;
  if (isShortStoreLink(raw)) return null;
  if (result.kind === "unknown" && linkedStores.includes(result.store.id)) return result.store;
  return null;
}

/**
 * "<store>:<product ID>" for a product link at a store whose links we know,
 * e.g. "amazon:B0EXAMPLE1". A registry link and a plain link to the same
 * product get the same key. Null for anything else, including short links.
 */
export function storeItemKey(raw: string | null | undefined): string | null {
  const url = parseUrl(raw);
  if (!url) return null;
  const store = detectStore(url.toString());
  const rules = store?.links;
  if (!store || !rules) return null;
  const hostname = url.hostname.toLowerCase();
  if (!rules.hosts.some((h) => hostMatches(hostname, h))) return null;
  const match = url.pathname.match(rules.productId);
  if (!match?.[1]) return null;
  // Amazon product IDs are uppercase; the others are digits or lowercase slugs.
  const id = store.id === "amazon" ? match[1].toUpperCase() : match[1].toLowerCase();
  return `${store.id}:${id}`;
}

/**
 * The registry link for one item on Target's owner view
 * (/gift-registry/my-registry), built the way Target builds it when the owner
 * opens the item. The page has no item links of its own: each item card holds
 * only a plain product path, such as "/p/<slug>/-/A-<tcin>?preselect=<tcin>".
 *
 * - productPath: the card's product path. When it picks a size or color with
 *   `preselect`, the link goes to that one, as Target's does.
 * - pageUrl: the registry page's address, which carries registryId.
 * - itemLineNum: Target's id for the item on the registry, from the card.
 *
 * Null when the page has no registryId or the path isn't a product page.
 */
export function targetRegistryItemLink(productPath: string, pageUrl: string, itemLineNum: string): string | null {
  let page: URL;
  let product: URL;
  try {
    page = new URL(pageUrl);
    product = new URL(productPath, "https://www.target.com");
  } catch {
    return null;
  }
  const registryId = page.searchParams.get("registryId");
  const match = product.pathname.match(/^\/p\/([^/]*)\/-\/A-(\d+)\/?$/i);
  if (!registryId || !match || !itemLineNum) return null;
  const tcin = product.searchParams.get("preselect")?.match(/^\d+$/)?.[0] ?? match[2];

  const link = new URL(`/p/${match[1]}/-/A-${tcin}`, "https://www.target.com");
  // The same params as Target's own link, in its order, less the ones that
  // only lead the owner back to their page: backLinkUrl, backLinkName and
  // registryTitle.
  const type = page.searchParams.get("type")?.toLowerCase();
  link.searchParams.set("regMode", page.searchParams.get("regMode") ?? "REGST");
  link.searchParams.set("registryId", registryId);
  link.searchParams.set("lnk", "reg_items_view");
  link.searchParams.set("pageFrom", "myitems");
  if (type) {
    link.searchParams.set("reg_type", type);
    link.searchParams.set("registryType", type);
  }
  link.searchParams.set("itemLineNum", itemLineNum);
  return link.toString();
}

/** A name's words, lowercased, without punctuation or marks like ™. */
function nameWords(title: string | null | undefined): string[] {
  return (title ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f™®©]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * Whether two names are for the same item: the same words, or every word of
 * the shorter one is in the longer one. A one-word name only matches the same
 * one word, since "Stroller" fits too many items.
 */
export function sameItemName(a: string | null | undefined, b: string | null | undefined): boolean {
  const [short, long] = [nameWords(a), nameWords(b)].sort((x, y) => x.length - y.length);
  if (short.length === 0) return false;
  if (short.length === 1 && long.length !== 1) return false;
  const words = new Set(long);
  return short.every((w) => words.has(w));
}

/**
 * Items on a list whose link opens a store's whole registry page, matched by
 * name to the items read from that store's registry, so each can get its own
 * registry link. The page's link names no product, so the name is all there
 * is to go on. A match counts only when it's the one match both ways, and
 * the product isn't on the list already.
 */
export function planRegistryPageSwaps(
  existing: { id: string; title: string; external_url: string | null }[],
  incoming: { url: string; title?: string | null }[]
): { id: string; title: string; key: string; from: string; to: string }[] {
  const onList = new Set(existing.map((row) => storeItemKey(row.external_url)).filter((key) => key !== null));
  const candidates: { key: string; url: string; title: string; store: StoreId }[] = [];
  const seen = new Set<string>();
  for (const item of incoming) {
    const key = storeItemKey(item.url);
    const link = classifyStoreLink(item.url);
    if (!key || !item.title || link?.kind !== "registry" || onList.has(key) || seen.has(key)) continue;
    seen.add(key);
    candidates.push({ key, url: item.url, title: item.title, store: link.store.id });
  }
  if (candidates.length === 0) return [];

  const rows = existing.filter((row) => storeListPageFor(row.external_url));
  const matchesFor = (row: (typeof rows)[number]) => {
    const store = storeListPageFor(row.external_url)!.id;
    return candidates.filter((c) => c.store === store && sameItemName(row.title, c.title));
  };
  const swaps: { id: string; title: string; key: string; from: string; to: string }[] = [];
  for (const row of rows) {
    const matches = matchesFor(row);
    if (matches.length !== 1) continue;
    const [match] = matches;
    // Two list items that both fit this one product: leave both.
    if (rows.some((other) => other.id !== row.id && matchesFor(other).some((c) => c.key === match.key))) continue;
    swaps.push({ id: row.id, title: row.title, key: match.key, from: row.external_url!, to: match.url });
  }
  return swaps;
}

/** Stores the browser extension can read registries from. */
export const EXTENSION_STORES: StoreInfo[] = STORES.filter((s) => s.links && s.registryPage);

/** The store whose registry page this is, if the extension can read it. */
export function extensionStoreForPage(raw: string | null | undefined): StoreInfo | null {
  const url = parseUrl(raw);
  if (!url) return null;
  const store = detectStore(url.toString());
  if (!store?.links || !store.registryPage) return null;
  return store.registryPage.path.test(url.pathname) ? store : null;
}

/** Stores that at least one of these links is a registry item link for. */
export function storesWithRegistryLinks(urls: (string | null | undefined)[]): StoreId[] {
  const found = new Set<StoreId>();
  for (const url of urls) {
    const result = classifyStoreLink(url);
    if (result?.kind === "registry") found.add(result.store.id);
  }
  return STORES.filter((s) => found.has(s.id)).map((s) => s.id);
}

/**
 * Items with a plain product link, or a short link such as a.co, at a store
 * where the owner has a registry, by store. Gifts bought through those links
 * won't count toward the store registry (see registryStoreFor). The owner "has a registry" at a store when they linked it in
 * settings, or when another item already has a registry link from it.
 * In the same order as STORES.
 */
export function plainLinksByStore<T extends { external_url: string | null }>(
  items: T[],
  linkedStores: StoreId[]
): Map<StoreId, T[]> {
  const known = new Set<StoreId>([
    ...linkedStores,
    ...storesWithRegistryLinks(items.map((i) => i.external_url)),
  ]);
  const byStore = new Map<StoreId, T[]>();
  for (const item of items) {
    const result = classifyStoreLink(item.external_url);
    if (!result || !known.has(result.store.id)) continue;
    if (result.kind !== "plain" && !isShortStoreLink(item.external_url)) continue;
    byStore.set(result.store.id, [...(byStore.get(result.store.id) ?? []), item]);
  }
  return new Map(STORES.filter((s) => byStore.has(s.id)).map((s) => [s.id, byStore.get(s.id)!]));
}

/**
 * Item IDs the owner asked not to be reminded about, from
 * `settings.hidden_plain_link_items`. Read defensively, since settings is
 * untyped jsonb.
 */
export function parseHiddenPlainLinkItems(settings: unknown): string[] {
  const raw =
    settings && typeof settings === "object"
      ? (settings as Record<string, unknown>).hidden_plain_link_items
      : undefined;
  return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : [];
}

/**
 * Steps for copying an item's registry link from the store's registry page.
 * The phone app passes `onPhone`, which leaves out the steps for a mouse.
 */
export function copyLinkSteps(store: StoreInfo, { onPhone = false }: { onPhone?: boolean } = {}): string[] {
  return [
    `Add the item to your ${store.name} registry.`,
    store.openRegistryStep ?? `Open your registry on ${store.domain}.`,
    onPhone
      ? (store.copyItemLinkStepOnPhone ?? "Press and hold the item's name, then copy the link.")
      : (store.copyItemLinkStep ??
        "Right-click the item's name and choose Copy Link Address. On a phone, press and hold the name instead."),
    "Paste the link here.",
  ];
}

export interface RetailerRegistry {
  store: StoreId;
  url: string;
}

export const MAX_RETAILER_REGISTRIES = STORES.length;

/**
 * Reads `settings.retailer_registries` defensively, since settings is untyped
 * jsonb. Drops malformed entries and keeps one registry per store.
 */
export function parseRetailerRegistries(settings: unknown): RetailerRegistry[] {
  const raw =
    settings && typeof settings === "object"
      ? (settings as Record<string, unknown>).retailer_registries
      : undefined;
  if (!Array.isArray(raw)) return [];
  const seen = new Set<StoreId>();
  const result: RetailerRegistry[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const { store, url } = entry as Record<string, unknown>;
    if (!isStoreId(store) || typeof url !== "string" || seen.has(store)) continue;
    seen.add(store);
    result.push({ store, url });
  }
  return result;
}
