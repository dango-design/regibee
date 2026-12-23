import Link from "next/link";
import { Lock, Plus } from "lucide-react";
import { WayArrow } from "@/components/gift-history/way-arrow";
import { ItemImage } from "@/components/item-image";
import type { GiftsBetween } from "@/lib/gift-history";

/**
 * On someone's profile: the last gifts between them and the viewer. It's from
 * the viewer's own gift history, so the person and everyone else never see it.
 * ph-no-capture keeps it out of PostHog's session recordings.
 */
export function GiftsBetweenSection({ between }: { between: GiftsBetween }) {
  const add = `${between.href}?add=1`;
  if (between.count === 0) {
    return (
      <section className="ph-no-capture">
        <h2 className="text-xl font-semibold">Gifts between you</h2>
        <Link
          href={add}
          className="mt-4 flex min-h-16 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-primary px-4 text-sm font-semibold text-brand-tertiary outline-focus-ring transition hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <Plus aria-hidden="true" className="size-4" />
          Add a gift
        </Link>
        <OnlyYou className="mt-2" />
      </section>
    );
  }
  return (
    <section className="ph-no-capture">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-semibold">Gifts between you</h2>
        <Link href={between.href} className="shrink-0 text-sm font-semibold text-brand-tertiary hover:underline">
          See all {between.count > 1 ? between.count : null}
        </Link>
      </div>
      <ul className="mt-4 divide-y divide-secondary rounded-2xl border border-secondary bg-primary shadow-xs">
        {between.latest.map((occasion) => (
          <li key={occasion.key} className="p-4">
            <h3 className="font-body text-sm font-semibold tracking-normal text-secondary">{occasion.title}</h3>
            <div className="mt-2 grid grid-cols-2 gap-4">
              <Side way="in" gift={occasion.in} />
              <Side way="out" gift={occasion.out} />
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between gap-3">
        <OnlyYou />
        <Link href={add} className="inline-flex min-h-10 shrink-0 items-center gap-1 text-sm font-semibold text-brand-tertiary hover:underline">
          <Plus aria-hidden="true" className="size-4" />
          Add a gift
        </Link>
      </div>
    </section>
  );
}

function Side({ way, gift }: { way: "in" | "out"; gift: GiftsBetween["latest"][number]["in"] }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {gift && <ItemImage imageUrl={gift.imageUrl} title={gift.title} giftArt={gift.giftArt} className="size-12!" />}
      <div className="min-w-0">
        <p className="flex items-center gap-1 text-sm text-tertiary">
          <WayArrow way={way} />
          {way === "in" ? "To you" : "To them"}
        </p>
        <p className={gift ? "line-clamp-2 text-sm font-semibold break-words text-primary" : "text-sm text-tertiary"}>
          {gift ? gift.title : "Nothing yet"}
          {gift && gift.more > 0 && <span className="font-normal text-tertiary"> and {gift.more} more</span>}
        </p>
      </div>
    </div>
  );
}

function OnlyYou({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-center gap-1.5 text-sm text-tertiary ${className}`}>
      <Lock aria-hidden="true" className="size-4 shrink-0" />
      Only you see this.
    </p>
  );
}
