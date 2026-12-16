"use client";

import { useEffect, useRef, useState } from "react";
import { updateElement } from "@/lib/update-page";
import { cx } from "@/lib/utils/cx";

// The preview's links don't go anywhere. Some are made up, since the real
// ones are made when the email is sent.
const NO_LINKS = "<style>a{pointer-events:none}</style>";

/** How long to wait before each new try at a picture that didn't load. */
const PICTURE_RETRIES = [1000, 4000];

/**
 * An email in a window of its own, so the site's styles don't reach it.
 *
 * The email loads once. After that, a change to `html` changes the email
 * that's showing (updateElement). Giving the iframe a new `srcDoc` instead
 * would load the whole email again on every key the host types: the picture on
 * top is fetched again, and the email jumps back to its start.
 *
 * `allow-same-origin` lets this component reach into the iframe to do that.
 * Scripts stay off, since `allow-scripts` isn't there. Don't add it: the two
 * together would let an email's script run as the site.
 */
export function EmailFrame({ html, className }: { html: string; className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [first] = useState(html);

  const update = () => {
    const page = frame.current?.contentDocument;
    if (!page?.documentElement) return;
    updateElement(page.documentElement, new DOMParser().parseFromString(html + NO_LINKS, "text/html").documentElement);
  };
  useEffect(update, [html]);

  const onLoad = () => {
    // What changed while it was loading.
    update();
    const page = frame.current?.contentDocument;
    if (!page) return;
    const tries = new WeakMap<HTMLImageElement, number>();
    const retry = (picture: HTMLImageElement) => {
      const wait = PICTURE_RETRIES[tries.get(picture) ?? 0];
      if (wait === undefined) return;
      tries.set(picture, (tries.get(picture) ?? 0) + 1);
      // Setting the same address again makes the browser ask for it again.
      setTimeout(() => picture.isConnected && picture.setAttribute("src", picture.getAttribute("src") ?? ""), wait);
    };
    // An image's error doesn't bubble, so this listens on the way down.
    page.addEventListener("error", (event) => (event.target as Element | null)?.nodeName === "IMG" && retry(event.target as HTMLImageElement), true);
    for (const picture of page.images) if (picture.complete && picture.naturalWidth === 0 && picture.getAttribute("src")) retry(picture);
  };

  return (
    <iframe
      ref={frame}
      title="Email preview"
      srcDoc={first + NO_LINKS}
      onLoad={onLoad}
      sandbox="allow-same-origin"
      className={cx("w-full rounded-xl border border-secondary bg-white", className)}
    />
  );
}
