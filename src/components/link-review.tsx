"use client";

import { useRef, useState } from "react";
import { CheckCircle2, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { answerFrom } from "@/lib/action-answer";
import { chooseSwappedLink, finishLinkReview } from "@/lib/actions/item-details";
import { linkReviewHeading, linkReviewMessage, type LinkSide } from "@/lib/link-swaps";
import type { ListPageLinkReview } from "@/lib/list-page-types";
import { cn } from "@/lib/utils";

interface LinkReviewProps {
  registryId: string;
  /** Links the extension swapped that nobody has reviewed yet (src/lib/link-swaps-server.ts). */
  reviews: ListPageLinkReview[];
  /** Stories pass stand-ins for these, so nothing is saved. */
  chooseAction?: typeof chooseSwappedLink;
  finishAction?: typeof finishLinkReview;
  className?: string;
}

/** More items than this start folded, so a whole registry's links don't push the list down the page. */
const SHOWN_OPEN = 3;

/**
 * Shown above the items on a list's page after the browser extension swapped
 * items' plain store links for their registry links. Each item has its new and
 * old link to open, and a button that switches between them. Most people only
 * click "Looks good", which hides it. The items keep the links they have.
 *
 * Like DetailReview, a switch shows at once and saves in the background, one
 * at a time in the order clicked.
 */
export function LinkReview({
  registryId,
  reviews,
  chooseAction = chooseSwappedLink,
  finishAction = finishLinkReview,
  className,
}: LinkReviewProps) {
  const [finishing, setFinishing] = useState(false);
  // The links "Looks good" was clicked for. More swaps later show the notice again.
  const [finishedFor, setFinishedFor] = useState<string | null>(null);
  const [error, setError] = useState("");
  // What was picked here, by item, until the page catches up.
  const [picked, setPicked] = useState<Record<string, LinkSide>>({});
  // The saves still to run, one after another.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const reviewsKey = reviews.map((r) => `${r.itemId} ${r.after}`).join(",");
  const [pickedFor, setPickedFor] = useState(reviewsKey);
  if (pickedFor !== reviewsKey) {
    setPickedFor(reviewsKey);
    setPicked({});
  }

  const enqueue = <T,>(save: () => Promise<T>): Promise<T> => {
    const run = queue.current.then(save, save);
    queue.current = run.catch(() => undefined);
    return run;
  };

  if (reviews.length === 0 || finishedFor === reviewsKey) return null;

  const choose = async (review: ListPageLinkReview, side: LinkSide) => {
    setError("");
    setPicked((current) => ({ ...current, [review.itemId]: side }));
    const result = await answerFrom(
      enqueue(() => chooseAction(registryId, review.itemId, side)),
      "Couldn't save that. Try again.",
    );
    if (result?.error) {
      setError(result.error);
      // Put back what the page shows, unless a later click already changed it.
      setPicked((current) => {
        if (current[review.itemId] !== side) return current;
        const { [review.itemId]: _dropped, ...rest } = current;
        return rest;
      });
    }
  };

  const finish = async () => {
    setFinishing(true);
    setError("");
    // Waits for any switch still saving, since a finished review can't be changed.
    const result = await answerFrom(
      enqueue(() =>
        finishAction(
          registryId,
          reviews.map((r) => r.itemId),
        ),
      ),
      "Couldn't save that. Try again.",
    );
    setFinishing(false);
    if (result?.error) setError(result.error);
    else setFinishedFor(reviewsKey);
  };

  const list = (
    <ul className="divide-y divide-secondary rounded-lg border border-secondary">
      {reviews.map((review) => (
        <LinkRow
          key={review.itemId}
          review={review}
          shown={picked[review.itemId] ?? review.shown}
          disabled={finishing}
          onChoose={(side) => choose(review, side)}
        />
      ))}
    </ul>
  );

  return (
    <section
      aria-labelledby="link-review-heading"
      className={cn("space-y-3 rounded-xl border border-success-200 dark:border-success-800 bg-primary p-3.5", className)}
    >
      <div className="flex items-start gap-2.5">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-700 dark:text-success-300" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <h3 id="link-review-heading" className="text-sm font-semibold text-primary">
            {linkReviewHeading(reviews)}
          </h3>
          <p className="text-sm text-secondary">{linkReviewMessage(reviews)}</p>
        </div>
      </div>

      {reviews.length <= SHOWN_OPEN ? (
        <div className="sm:pl-6.5">{list}</div>
      ) : (
        <details className="group sm:pl-6.5">
          <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-sm font-semibold text-secondary [&::-webkit-details-marker]:hidden">
            See which items
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="pt-2">{list}</div>
        </details>
      )}

      {error && (
        <p role="alert" className="text-sm text-error-primary sm:pl-6.5">
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <Button size="sm" onClick={finish} disabled={finishing}>
          {finishing ? "Saving…" : "Looks good"}
        </Button>
      </div>
    </section>
  );
}

interface LinkRowProps {
  review: ListPageLinkReview;
  /** The link the item has, counting a switch that's still saving. */
  shown: LinkSide;
  disabled: boolean;
  onChoose: (side: LinkSide) => void;
}

function LinkRow({ review, shown, disabled, onChoose }: LinkRowProps) {
  const swapped = shown === "after";
  const links = [
    { side: "after" as const, label: "Registry link", url: review.after },
    { side: "before" as const, label: "Old link", url: review.before },
  ];
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5">
      <div className="min-w-0 flex-1 basis-56 space-y-0.5">
        <p className="text-sm font-semibold break-words text-primary">{review.title}</p>
        <p className="flex flex-wrap gap-x-3 text-sm">
          {links.map((link) => (
            <span key={link.side} className="text-tertiary">
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${link.label} for ${review.title}`}
                className="text-secondary underline underline-offset-2 hover:text-primary"
              >
                {link.label}
              </a>
              {shown === link.side && " (in use)"}
            </span>
          ))}
        </p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        // Lines its words up with the title on a phone, where it's on its own line.
        className="max-sm:-ml-4 sm:-mr-2"
        disabled={disabled}
        aria-label={swapped ? `Switch back to the old link for ${review.title}` : `Use the registry link for ${review.title}`}
        onClick={() => onChoose(swapped ? "before" : "after")}
      >
        {swapped ? "Switch back" : "Use registry link"}
      </Button>
    </li>
  );
}
