// Reads the items on a store's registry page.
//
// One reader works for every store: it looks for links that are registry item
// links by the store's rules in src/lib/retailers.ts, then reads each item's
// name, price and image from the smallest part of the page around its links
// that holds no other item. Stores redesign their pages often; keeping the
// reader tied to the registry links, not to class names, makes it less likely
// to break.

import type { StoreItem } from "@/lib/extension";
import { classifyStoreLink, storeItemKey, targetRegistryItemLink, type StoreInfo } from "@/lib/retailers";
import { withoutPriceTail } from "@/lib/store-item-name";

// How far up from a link to look for the rest of its item.
const MAX_DEPTH = 12;
// How much further up to look for how many are wanted.
const QUANTITY_DEPTH = 3;
const PRICE = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/;
// Link text that isn't a product name.
const NOT_A_TITLE = /^(add to cart|add to registry|view|view details|shop|buy|buy now|see (more|details|options)|choose options|\$.*|\d+(\.\d+)?)$/i;

function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function textOf(el: Element): string {
  return clean((el as HTMLElement).innerText ?? el.textContent);
}

function parsePrice(text: string): number | null {
  const match = text.match(PRICE);
  if (!match) return null;
  const value = Number(`${match[1].replace(/,/g, "")}.${(match[2] ?? "0").padEnd(2, "0")}`);
  return Number.isFinite(value) ? value : null;
}

/** How many the owner asked for, when the text says. */
function parseQuantity(text: string): number | null {
  // Walmart's registry page says "0 of 1 purchased": the second number is how many are wanted.
  const ofPurchased = text.match(/(?<!\d)\d{1,2}\s+of\s+(\d{1,2})\s+(?:purchased|bought)\b/i);
  // No \b after the number: inline labels can run together, as in "Requested: 2Purchased: 0".
  const match =
    ofPurchased ??
    // Pottery Barn Kids says "Asking for: 1".
    text.match(/\b(?:requested|wants?|needs?|asking for)\s*:?\s*(\d{1,2})(?!\d)/i) ??
    text.match(/(?<!\d)(\d{1,2})\s+(?:needed|requested|wanted)\b/i);
  if (!match) return null;
  const value = Number(match[1]);
  return value >= 1 && value <= 99 ? value : null;
}

function httpsUrl(raw: string | null | undefined, base: string): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim(), base);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function imageSource(img: HTMLImageElement, base: string): string | null {
  const direct = img.currentSrc || img.getAttribute("src");
  if (direct && !direct.startsWith("data:")) return httpsUrl(direct, base);
  // Lazy-loaded images keep the real address elsewhere until they scroll into view.
  const lazy = img.getAttribute("data-src") ?? img.getAttribute("data-lazy-src");
  if (lazy) return httpsUrl(lazy, base);
  const dynamic = img.getAttribute("data-a-dynamic-image");
  if (dynamic) {
    try {
      const first = Object.keys(JSON.parse(dynamic) as Record<string, unknown>)[0];
      if (first) return httpsUrl(first, base);
    } catch {
      // Not JSON; fall through.
    }
  }
  const srcset = img.getAttribute("srcset") ?? img.getAttribute("data-srcset");
  const fromSet = srcset?.split(",")[0]?.trim().split(/\s+/)[0];
  return httpsUrl(fromSet, base);
}

function bestImage(card: Element, base: string): string | null {
  let best: { src: string; area: number } | null = null;
  for (const img of card.querySelectorAll("img")) {
    const src = imageSource(img, base);
    if (!src) continue;
    const rect = img.getBoundingClientRect();
    const area = rect.width * rect.height || img.naturalWidth * img.naturalHeight || 1;
    // Skip icons: badges, stars, logos.
    if (rect.width > 0 && rect.width < 40 && rect.height < 40) continue;
    if (!best || area > best.area) best = { src, area };
  }
  return best?.src ?? null;
}

function bestTitle(links: ItemLink[], card: Element): string {
  const named = links.find((l) => l.title)?.title;
  if (named) return named;
  const candidates: string[] = [];
  for (const { el: a } of links) {
    candidates.push(textOf(a), clean(a.getAttribute("aria-label")), clean(a.getAttribute("title")));
    for (const img of a.querySelectorAll("img")) candidates.push(clean(img.getAttribute("alt")));
  }
  for (const img of card.querySelectorAll("img")) candidates.push(clean(img.getAttribute("alt")));
  const usable = candidates.map(withoutPriceTail).filter((t) => t.length >= 3 && !NOT_A_TITLE.test(t));
  // The longest name is usually the full one; short ones are often cut off.
  usable.sort((a, b) => b.length - a.length);
  return usable[0] ?? "";
}

/** An element on the page that stands for one item, and the item's registry link. */
interface ItemLink {
  el: Element;
  href: string;
  /** The item's name, when the page shows it somewhere bestTitle wouldn't pick. */
  title?: string;
}

function anchorLinks(root: ParentNode, baseUrl: string): ItemLink[] {
  const links: ItemLink[] = [];
  for (const a of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    try {
      links.push({ el: a, href: new URL(a.getAttribute("href")!, baseUrl).toString() });
    } catch {
      // Not a usable address.
    }
  }
  return links;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Target's owner view has no item links. Each item is a card with the class
 * "registryItem <Target's id for the item>", and a button that holds the
 * product's path in its hreflang attribute and opens the item's details.
 * Build each one's registry link from those. A discontinued item has no
 * product button, so it's skipped.
 */
function targetItemLinks(root: ParentNode, baseUrl: string): ItemLink[] {
  const links: ItemLink[] = [];
  for (const card of root.querySelectorAll(".registryItem")) {
    const lineNum = [...card.classList].find((c) => UUID.test(c));
    const button = card.querySelector("[hreflang^='/p/']");
    if (!lineNum || !button) continue;
    const href = targetRegistryItemLink(button.getAttribute("hreflang")!, baseUrl, lineNum);
    if (!href) continue;
    // The button's text runs the badges, price, name and ratings together. Its picture's alt is the name.
    const title = clean(button.querySelector("img[alt]")?.getAttribute("alt"));
    links.push({ el: button, href, title: title.length >= 3 ? title : undefined });
  }
  return links;
}

export function readRegistryItems(root: ParentNode, store: StoreInfo, baseUrl: string): StoreItem[] {
  const candidates = anchorLinks(root, baseUrl);
  if (store.id === "target") candidates.push(...targetItemLinks(root, baseUrl));

  // Group the page's registry links by product, in page order.
  const linksByKey = new Map<string, ItemLink[]>();
  const keyOfLink = new Map<Element, string>();
  for (const link of candidates) {
    const kind = classifyStoreLink(link.href);
    if (kind?.store.id !== store.id || kind.kind !== "registry") continue;
    const key = storeItemKey(link.href);
    if (!key) continue;
    keyOfLink.set(link.el, key);
    const group = linksByKey.get(key);
    if (group) group.push(link);
    else linksByKey.set(key, [link]);
  }

  const holdsOtherItem = (el: Element, key: string) => {
    for (const [other, otherKey] of keyOfLink) {
      if (otherKey !== key && el.contains(other)) return true;
    }
    return false;
  };

  // How many are wanted can sit below the box with the picture and price, as
  // on Pottery Barn Kids, so look a few steps further up for it, still
  // without taking in another item.
  const quantityAbove = (box: Element, key: string): number | null => {
    let el = box.parentElement;
    for (let depth = 0; el && depth < QUANTITY_DEPTH; depth++, el = el.parentElement) {
      if (holdsOtherItem(el, key)) return null;
      const quantity = parseQuantity(textOf(el));
      if (quantity !== null) return quantity;
    }
    return null;
  };

  const items: StoreItem[] = [];
  for (const [key, links] of linksByKey) {
    // Climb from the first link until the next step up would take in another
    // item. Stop early at the first box that has both a picture and a price.
    let card: Element = links[0].el;
    let complete: Element | null = null;
    let el: Element | null = links[0].el.parentElement;
    for (let depth = 0; el && depth < MAX_DEPTH; depth++, el = el.parentElement) {
      if (holdsOtherItem(el, key)) break;
      card = el;
      if (el.querySelector("img") && PRICE.test(textOf(el))) {
        complete = el;
        break;
      }
    }
    const box = complete ?? card;
    const text = textOf(box);
    const title = bestTitle(links, box);
    if (!title) continue;

    items.push({
      url: links[0].href,
      title,
      price: parsePrice(text),
      imageUrl: bestImage(box, baseUrl),
      quantity: parseQuantity(text) ?? quantityAbove(box, key) ?? 1,
    });
  }
  return items;
}
