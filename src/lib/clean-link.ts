// Takes known tracking off a product link when it's saved: who shared it,
// which ad or search it came from. Everything else stays exactly as it was,
// since stores keep sizes, colors, sellers and registries in the same place.
//
// Only names we know are tracking are listed. When in doubt, leave a name out:
// a long link still opens the right item, and a wrong guess may not.
//
// The website, the extension and the phone app all use this. Relative imports
// only, so the app and Node's test runner can load it.

import { detectStore, isStoreProductLink } from "./retailers.ts";

/** Added by ad networks, newsletters and analytics, on any store's links. */
const TRACKING =
  /^(?:utm_\w+|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|gad_source|gad_campaignid|srsltid|_gl|msclkid|ttclid|twclid|igshid|mc_cid|mc_eid)$/i;

/**
 * Amazon's own, on its product pages: the search or the page the link came
 * from, and who shared it. Not here, on purpose: th and psc (size and color),
 * smid (the seller), tag and linkCode (someone's affiliate link), and the ones
 * its app adds that we can't read, such as rsd and edk.
 */
const AMAZON_TRACKING = /^(?:dib|dib_tag|crid|qid|sprefix|sr|keywords|ref_?|p[df]_rd_\w+|content-id|social_share)$/i;

/** The same on the end of the path, as in /dp/B0EXAMPLE1/ref=sr_1_5. */
const AMAZON_PATH_REF = /\/ref=[^/]*$/i;

function settingName(part: string): string {
  const name = part.split("=", 1)[0];
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/**
 * The link without known tracking. A store registry's link, and a link to a
 * registry page, come back untouched: the store needs all of it to count a
 * gift. So does anything that isn't a web link.
 */
export function cleanProductLink(raw: string): string {
  const link = raw.trim();
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return raw;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return raw;

  const store = detectStore(link);
  const rules = store?.links;
  if (rules) {
    const names = new Set([...url.searchParams.keys()].map((name) => name.toLowerCase()));
    if (rules.registryParams.some((name) => names.has(name.toLowerCase()))) return raw;
    if (rules.listPath.test(url.pathname)) return raw;
  }
  const amazon = store?.id === "amazon" && isStoreProductLink(link);

  // Cut from the text itself, so what stays keeps its exact spelling.
  const [, start, query, hash] = link.match(/^([^?#]*)(\?[^#]*)?(#[\s\S]*)?$/)!;
  const address = amazon ? start.replace(AMAZON_PATH_REF, "") : start;
  const parts = (query ?? "").slice(1).split("&");
  const kept = parts.filter((part) => {
    const name = settingName(part);
    return !TRACKING.test(name) && !(amazon && AMAZON_TRACKING.test(name));
  });
  if (address === start && kept.length === parts.length) return raw;
  const rest = kept.join("&");
  return `${address}${rest ? `?${rest}` : ""}${hash ?? ""}`;
}

/**
 * The link to save from a form. One that's already saved stays as it is, and
 * a new one loses its tracking.
 */
export function linkToSave(sent: string | null | undefined, saved?: string | null): string | null {
  if (!sent) return null;
  return sent === saved ? sent : cleanProductLink(sent);
}
