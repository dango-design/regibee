import Link from "next/link";
import { Gift, HandCoins, Users } from "lucide-react";
import { GiftThanksLine } from "@/components/gift-thanks";
import { ItemImage } from "@/components/item-image";
import { Tag } from "@/components/ui/tag";
import { formatReservedUntil } from "@/lib/gifts";
import { GIFTS_GIVEN_INTRO, givenEmptyMessage, givenGiftLine, type GivenGift, type GivenList } from "@/lib/gifts-given";
import { cx } from "@/lib/utils/cx";

// Saved → Given: the gifts you've given, by list. The data and how gifts are
// matched to an account are in src/lib/gifts-given-server.ts.

export function GiftsGiven({ email, lists }: { email: string | null; lists: GivenList[] }) {
  return (
    <div className="container mx-auto px-4 pt-6 pb-8">
      <h1 className="sr-only">Gifts you&apos;ve given</h1>
      <p className="text-tertiary">{GIFTS_GIVEN_INTRO}</p>

      {lists.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-secondary px-4 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-brand-primary">
            <Gift aria-hidden="true" className="size-6 text-brand-tertiary" />
          </span>
          <h2 className="mt-3 font-semibold text-primary">No gifts yet</h2>
          <p className="mt-1 max-w-md text-sm text-secondary">{givenEmptyMessage(email)}</p>
        </div>
      ) : (
        <div className="mt-6 space-y-11">
          {lists.map((list) => (
            <GivenListSection key={list.id} list={list} />
          ))}
        </div>
      )}
    </div>
  );
}

function GivenListSection({ list }: { list: GivenList }) {
  const headingId = `given-${list.id}`;
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="truncate font-display text-lg font-semibold text-primary">
        {list.href ? (
          <Link href={list.href} className="rounded-sm outline-focus-ring hover:underline focus-visible:outline-2">
            {list.title}
          </Link>
        ) : (
          list.title
        )}
      </h2>
      <ul aria-label={`Gifts on ${list.title}`} className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.gifts.map((gift) => (
          <GivenGiftCard key={gift.id} gift={gift} />
        ))}
      </ul>
    </section>
  );
}

function GivenGiftCard({ gift }: { gift: GivenGift }) {
  const line = givenGiftLine(gift);
  return (
    <li
      className={cx(
        "flex gap-3 rounded-xl border border-secondary bg-primary p-3 shadow-xs",
        gift.href && "clickable-card",
      )}
    >
      {gift.kind === "fund" ? (
        <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-md bg-mint-50 dark:bg-mint-400/10">
          <HandCoins className="size-7 text-mint-700 dark:text-mint-300" />
        </span>
      ) : (
        <ItemImage imageUrl={gift.imageUrl} title={gift.title} />
      )}
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 text-sm font-semibold break-words text-primary">
          {gift.href ? (
            <Link href={gift.href} className="card-link">
              {gift.title}
            </Link>
          ) : (
            gift.title
          )}
        </h3>
        {line && (
          <p className="mt-0.5 flex items-center gap-1 text-sm text-tertiary">
            {gift.kind === "group" && <Users aria-hidden="true" className="size-3.5 shrink-0" />}
            {line}
          </p>
        )}
        {gift.reservedUntil && (
          // Drawn on the server, so it shows the day only (formatReservedUntil).
          <Tag variant="reserved" className="mt-1.5">
            Reserved until {formatReservedUntil(gift.reservedUntil, "short")}
          </Tag>
        )}
        {gift.message && (
          <p className="mt-1.5 text-sm break-words whitespace-pre-line text-secondary">&ldquo;{gift.message}&rdquo;</p>
        )}
        {gift.thanks && <GiftThanksLine thanks={gift.thanks} className="mt-1.5" />}
      </div>
    </li>
  );
}
