/**
 * The link as typed, ready to open in a new tab, or null when it isn't a web
 * link. A link typed without https:// gets it. Saving adds http:// instead,
 * and stores redirect that to https:// anyway.
 */
export function openableLink(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const scheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(scheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    // Opened as typed, so the store's registry params stay exactly as they are.
    return scheme;
  } catch {
    return null;
  }
}
