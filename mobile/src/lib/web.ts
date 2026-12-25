// Website pages inside the app. Pages for guests and followers open as the
// app's own screens where it has one (nativeRoute below), and otherwise in
// its web view (src/app/web.tsx), signed in as this account, so they work the
// way they do for the account on the website. The plan for the rest is in
// docs/native-guest-screens.md.

import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Alert, Linking, Platform } from "react-native";

import { readGiftsPath } from "@shared/gift-history";
import { isWebViewPath, safeAppPath } from "@shared/in-app";
import { ITEM_SHARE_PARAM, sharedItemParam } from "@shared/item-share";

import { isDemo } from "@/lib/demo";
import { SITE_URL, supabase } from "@/lib/supabase";

/** A value from a query string, decoded, or undefined. */
function queryValue(query: string, name: string): string | undefined {
  const raw = query.match(new RegExp(`(?:^|&)${name}=([^&]*)`))?.[1];
  if (raw === undefined) return undefined;
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return undefined;
  }
}

/** A list's slug from a gift link's `to`: a slug, or a link to /r/<slug>. */
function listSlugFrom(to: string): string | null {
  const fromPath = to.match(/(?:^|\/)r\/([a-z0-9][a-z0-9-]{0,120})(?:[/?#]|$)/i);
  if (fromPath) return fromPath[1].toLowerCase();
  return /^[a-z0-9][a-z0-9-]{2,120}$/i.test(to) ? to.toLowerCase() : null;
}

/**
 * The app's own screen for a website page, or null when it shows the page in
 * the web view. Each native screen lives at the website's own path, so a
 * link from outside can open it as it is.
 *
 * - /e/<slug>, with the guest's ?g=<token>: the invitation (src/app/e/[slug].tsx).
 * - /r/<slug>: someone else's list (src/app/r/[slug].tsx), with an item's
 *   ?item=<id> when the link shares one item (@shared/item-share). Not with a signed
 *   buyer link (?email=&sig=) or a step from a gift email (?gift=&step=):
 *   the web view still handles those.
 * - /e/<event>/gifts?g=<token>&to=<list>, a gift link on a guest's
 *   invitation: the list, with the event and token, so a gift is matched to
 *   the guest's RSVP.
 *
 * - /u/<profile>: a profile (src/app/u/[profile].tsx).
 * - /group-gift/<token>: a group gift (src/app/group-gift/[token].tsx), with
 *   a pledger's own ?p=<pledge> from their email. From an invitation, the app
 *   adds the event and the guest's token (groupGiftFromInvitation).
 * - /invite, /host-invite, /follow-invite, /list-request and
 *   /address-request: an emailed or shared link, each with a screen of its own.
 *
 * Signed in or out: the screens work without an account, as the website's
 * pages do (the guest calls in src/lib/api.ts).
 */
export function nativeRoute(path: string): Href | null {
  const [beforeHash] = path.split("#");
  const [pathname, query = ""] = beforeHash.split("?");
  const giftLink = pathname.match(/^\/e\/([^/]+)\/gifts\/?$/);
  if (giftLink) {
    const slug = listSlugFrom(queryValue(query, "to") ?? "");
    if (!slug) return null;
    const token = queryValue(query, "g");
    const event = decodeURIComponent(giftLink[1]);
    return token ? { pathname: "/r/[slug]", params: { slug, event, g: token } } : { pathname: "/r/[slug]", params: { slug } };
  }
  const invitation = pathname.match(/^\/e\/([^/]+)\/?$/);
  if (invitation) {
    const token = query.match(/(?:^|&)g=([^&]*)/)?.[1];
    const slug = decodeURIComponent(invitation[1]);
    if (token) return { pathname: "/e/[slug]", params: { slug, g: decodeURIComponent(token) } };
    // From a notification (ownInvitationPath in src/lib/push.ts on the website).
    return { pathname: "/e/[slug]", params: queryValue(query, "mine") === "1" ? { slug, mine: "1" } : { slug } };
  }
  const list = pathname.match(/^\/r\/([^/]+)\/?$/);
  if (list) {
    if (queryValue(query, "sig") !== undefined || queryValue(query, "gift") !== undefined) return null;
    const slug = decodeURIComponent(list[1]);
    const item = sharedItemParam(queryValue(query, ITEM_SHARE_PARAM));
    return item ? { pathname: "/r/[slug]", params: { slug, item } } : { pathname: "/r/[slug]", params: { slug } };
  }
  const profile = pathname.match(/^\/u\/([^/]+)\/?$/);
  if (profile) return { pathname: "/u/[profile]", params: { profile: decodeURIComponent(profile[1]) } };
  const groupGift = pathname.match(/^\/group-gift\/([^/]+)\/?$/);
  if (groupGift) {
    const params: Record<string, string> = {};
    for (const name of ["p", "event", "g"]) {
      const value = queryValue(query, name);
      if (value) params[name] = value;
    }
    return { pathname: "/group-gift/[token]", params: { token: decodeURIComponent(groupGift[1]), ...params } };
  }
  const invite = pathname.match(/^\/(invite|host-invite|follow-invite|list-request)\/([^/]+)\/?$/);
  if (invite) return { pathname: LINK_SCREENS[invite[1] as keyof typeof LINK_SCREENS], params: { token: decodeURIComponent(invite[2]) } };
  const addressRequest = pathname.match(/^\/address-request\/([^/]+)\/?$/);
  if (addressRequest) return { pathname: "/address-request/[id]", params: { id: decodeURIComponent(addressRequest[1]) } };
  return null;
}

/** The screens for an emailed or shared link, each at the website's own path with the link's token or id. */
const LINK_SCREENS = {
  invite: "/invite/[token]",
  "host-invite": "/host-invite/[token]",
  "follow-invite": "/follow-invite/[token]",
  "list-request": "/list-request/[token]",
} as const;

/** A group gift's link from a guest's invitation, so its page can fill in their name and email. */
export function groupGiftFromInvitation(giftToken: string, event: string, guestToken: string | null): string {
  const path = `/group-gift/${encodeURIComponent(giftToken)}`;
  return guestToken ? `${path}?event=${encodeURIComponent(event)}&g=${encodeURIComponent(guestToken)}` : path;
}

/** A native route's path with its first part filled in, such as "/r/<slug>", and the rest of its params. */
function filledRoute(path: string): { path: string; rest: Record<string, string> } | null {
  const route = nativeRoute(path);
  if (!route || typeof route === "string" || !("pathname" in route)) return null;
  const rest = { ...(route.params as Record<string, string> | undefined) };
  const filled = route.pathname.replace(/\[(\w+)\]/, (_, name: string) => {
    const value = rest[name] ?? "";
    delete rest[name];
    return value;
  });
  return { path: filled, rest };
}

/**
 * The native screen a website path opens, with its slug filled in, such as
 * "/r/<slug>", or null when it has none. Two paths with the same key open the
 * same screen: /e/<event>/gifts?to=<list> and the /r/<list> it leads to.
 */
export function nativeScreenKey(path: string): string | null {
  return filledRoute(path)?.path ?? null;
}

/**
 * The app's own path for a website page that has a native screen, for a link
 * from outside the app (+native-intent.ts), or null.
 */
export function nativePath(path: string): string | null {
  const route = filledRoute(path);
  if (!route) return null;
  const query = Object.entries(route.rest)
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join("&");
  return `${encodeURI(route.path)}${query ? `?${query}` : ""}`;
}

/** Opens a page of the website, such as "/r/<slug>", inside the app: its own screen, or the web view. */
export function openSite(path: string) {
  const demoPage = isDemo() ? demoSitePath(sitePath(path)) : null;
  if (demoPage) return openWebView(demoPage);
  // The New page, where the offer of an account leads after signing up
  // (@shared/account-prompt). Only here, not in nativeRoute: it needs an account.
  const [pathname, query = ""] = sitePath(path).split("?");
  if (pathname === "/dashboard/new") {
    return router.push({ pathname: "/new", params: queryValue(query, "first") === "events" ? { first: "events" } : {} });
  }
  const gifts = giftHistoryRoute(sitePath(path));
  if (gifts) return router.navigate(gifts);
  const native = nativeRoute(sitePath(path));
  if (native) router.push(native);
  else openWebView(path);
}

/**
 * The app's screen for a page of the website's gift history, or null for any
 * other page. Only for links inside the app, since it needs an account.
 */
function giftHistoryRoute(path: string): Href | null {
  const link = readGiftsPath(path);
  if (!link) return null;
  // `at` opens the view again after someone switched to the tab's other one.
  if (link.page === "gifts") return { pathname: "/following", params: { view: "gifts", at: String(Date.now()) } };
  if (link.page === "entry") return { pathname: "/gifts/[entry]", params: { entry: link.key } };
  const thanks = queryValue(path.split("?")[1] ?? "", "step") === "thanks";
  return { pathname: thanks ? "/gifts/round-up/[key]/thanks" : "/gifts/round-up/[key]", params: { key: link.key } };
}

/**
 * The website's demo page for a guest page the app's demo links to, or null
 * for any other path. The demo's events, lists and people exist only in the
 * website's demo (src/app/demo), which shows each one at /demo plus its usual
 * path. The demo's own list is the one /demo itself shows.
 */
export function demoSitePath(path: string): string | null {
  const cut = path.search(/[?#]/);
  const pathname = cut === -1 ? path : path.slice(0, cut);
  const rest = cut === -1 ? "" : path.slice(cut);
  if (/^\/r\/(demo|remi-and-max)\/?$/.test(pathname)) return "/demo";
  if (!/^\/(e|r|u|group-gift)\/[^/]/.test(pathname)) return null;
  return `/demo${pathname}${rest}`;
}

/**
 * Whether a website path is an event's calendar file (/e/<slug>/calendar).
 * It's a download, so the web view would stay blank. On Android, a tap on it
 * in an email reaches the app, since APP_LINK_PATHS (app.config.ts) can't
 * leave out part of /e/.
 */
export function isCalendarFile(path: string): boolean {
  return /^(\/demo)?\/e\/[^/]+\/calendar\/?$/.test(path.split(/[?#]/)[0]);
}

/**
 * Opens a page of the website in the phone's browser, even one whose links
 * open this app. On Android the browser has to be named: without that, Android
 * hands the page to this app again (APP_LINK_PATHS in app.config.ts).
 */
export async function openInBrowser(url: string) {
  try {
    if (Platform.OS !== "android") {
      await WebBrowser.openBrowserAsync(url);
      return;
    }
    const { preferredBrowserPackage, browserPackages } = await WebBrowser.getCustomTabsSupportingBrowsersAsync();
    const browserPackage = preferredBrowserPackage ?? browserPackages[0];
    if (!browserPackage) throw new Error("No browser");
    await WebBrowser.openBrowserAsync(url, { browserPackage });
  } catch {
    Alert.alert("Couldn't open your browser", "Try again, or open the link in a browser yourself.");
  }
}

/**
 * Opens an event's calendar file outside the app. Safari offers to add it to
 * the calendar. A browser on Android downloads it, for a calendar app to open.
 */
export async function openCalendarFile(path: string) {
  const url = `${SITE_URL}${path}`;
  if (Platform.OS === "ios") await Linking.openURL(url).catch(() => {});
  else await openInBrowser(url);
}

/** Opens a page of the website in the web view, even one the app has its own screen for. */
export function openWebView(path: string, { replace = false }: { replace?: boolean } = {}) {
  const target = { pathname: "/web", params: { path: sitePath(path) } } as const;
  if (replace) router.replace(target);
  else router.push(target);
}

/** A website address or path, as a path on the website. */
export function sitePath(pathOrUrl: string): string {
  const path = pathOrUrl.startsWith(SITE_URL) ? pathOrUrl.slice(SITE_URL.length) || "/" : pathOrUrl;
  return safeAppPath(path);
}

// The web view stays signed in only while this access token lasts (see
// src/app/api/app/open/route.ts on the website). Get a new one when the
// current one has less than this left.
const FRESH_FOR_SECONDS = 20 * 60;

/** This session's access token with a while left on it, or null when signed out. */
export async function freshAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) return null;
  const left = (session.expires_at ?? 0) - Date.now() / 1000;
  if (left > FRESH_FOR_SECONDS) return session.access_token;
  const refreshed = await supabase.auth.refreshSession();
  return refreshed.data.session?.access_token ?? session.access_token;
}

/** The address that signs the web view in and then shows `path`. */
export function signedInAddress(path: string): string {
  return `${SITE_URL}/api/app/open?next=${encodeURIComponent(sitePath(path))}`;
}

/**
 * The website path in a link someone was sent, such as
 * https://www.regibee.com/r/<slug> or regibee://e/<slug>, when it's a page the
 * app shows. Null for anything else.
 */
export function sitePathFromLink(link: string): string | null {
  const text = link.trim();
  const rest = text.startsWith(SITE_URL)
    ? text.slice(SITE_URL.length)
    : text.replace(/^regibee:\/\/\/?/i, "/").replace(/^(https?:\/\/)?(www\.)?regibee\.com/i, "");
  if (/^[a-z][a-z0-9+.-]*:/i.test(rest)) return null;
  const path = rest.startsWith("/") ? rest : `/${rest}`;
  return isWebViewPath(path.split(/[?#]/)[0]) ? safeAppPath(path) : null;
}
