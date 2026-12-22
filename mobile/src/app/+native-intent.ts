// Links that open the app from outside.
//
// The iPhone share extension opens regibee://dataUrl=<key>#weburl, which isn't
// a screen, so send it to the share screen. ShareIntentProvider reads the
// shared content itself.
//
// A link to a website page for guests and followers, such as
// regibee://r/<slug> or https://www.regibee.com/e/<slug>, opens inside the
// app: on the app's own screen at the same path when it has one (nativePath
// in src/lib/web.ts), and otherwise in the web view (src/app/web.tsx). That
// holds signed out too: links from outside (Android App Links and iPhone
// Universal Links) reach a signed-out app, and the native guest screens work
// without an account. An event's calendar file goes to the web view's screen
// too, which hands it to the browser (openCalendarFile in src/lib/web.ts).
//
// regibee://auth-callback is where Google and Apple sign-in come back to
// (src/lib/social-sign-in.ts). The browser sheet hands the link to the
// sign-in screen, which reads the session from it. On Android the link also
// reaches here, and it isn't a screen, so it goes to the start, which shows
// sign-in or Home.

import { nativePath, sitePathFromLink } from "@/lib/web";

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (path.includes("dataUrl=")) return "/share";
    if (/^(regibee:\/\/\/?)?\/?auth-callback\b/i.test(path)) return "/";
    const sitePath = sitePathFromLink(path);
    const native = sitePath ? nativePath(sitePath) : null;
    if (native) return native;
    if (sitePath) return `/web?path=${encodeURIComponent(sitePath)}`;
    return path;
  } catch {
    return "/";
  }
}
