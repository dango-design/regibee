// Lets a page hear about the browser's Back and Forward buttons before Next.js
// does, so it can keep one from changing the page (AskBeforeLeaving in
// src/components/setting-rows.tsx).
//
// The listener has to be the first one on the window. Chrome runs popstate
// listeners in the order they were added, even one for the capture phase, and
// Next.js adds its own as it starts. So src/instrumentation-client.ts, which
// Next.js runs before that, adds this one.

type Guard = (event: PopStateEvent) => void;

let guard: Guard | null = null;

/** Called once, before Next.js starts. */
export function listenForBack() {
  window.addEventListener("popstate", (event) => guard?.(event), true);
}

/** Hears about Back and Forward first, until the function it returns is called. */
export function guardBack(next: Guard): () => void {
  guard = next;
  return () => {
    if (guard === next) guard = null;
  };
}
