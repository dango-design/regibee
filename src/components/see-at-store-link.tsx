import { ExternalLink } from "lucide-react";
import { classifyStoreLink } from "@/lib/retailers";
import { formatPrice } from "@/lib/money";
import { cx } from "@/lib/utils/cx";

/** A link's host, like "babyletto.com", for a store we don't know by name. */
export function hostName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * Opens an item's page at its store, for looking and not for giving: on an
 * item that's already bought, and in a guest's "Your gift". It never asks
 * "Did you buy it?" afterwards, as the gift dialog's Shop button does. The app
 * says the same (mobile/src/components/public-list).
 */
export function SeeAtStoreLink({ url, itemTitle, className }: { url: string; itemTitle: string; className?: string }) {
  const label = `See it at ${classifyStoreLink(url)?.store.name ?? hostName(url)}`;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label}: ${itemTitle}`}
      className={cx(
        // 44px tall on phones, like the dialogs' text buttons.
        "inline-flex min-w-0 items-center justify-center gap-1.5 text-sm font-medium text-brand-tertiary underline-offset-2 hover:underline max-sm:min-h-11",
        className,
      )}
    >
      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{label}</span>
    </a>
  );
}

/** The price and store link under the photo in a gift dialog. Null when there's no link. */
export function storeLinkRow(item: { title: string; price: number | null; external_url?: string | null }) {
  if (!item.external_url) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm">
      {item.price ? <span className="font-semibold text-primary">{formatPrice(item.price)}</span> : null}
      <SeeAtStoreLink url={item.external_url} itemTitle={item.title} />
    </div>
  );
}
