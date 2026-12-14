import Link from "next/link";
import { Calendar, LockOpen } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { ListHeroTitle } from "@/components/list-hero-band";
import { RegistryAvatar } from "@/components/registry-avatar";
import { longDate } from "@/components/wish-list-hero";
import { listHeader } from "@/lib/list-headers";

export interface PublicRegistryHeroProps {
  title: string;
  photoUrl?: string | null;
  /** The honorees' names, for the avatar's initials. */
  names: string | null;
  /** YYYY-MM-DD */
  eventDate: string | null;
  description: string | null;
  fulfilledItems: number;
  totalItems: number;
  /** Who shared it, for registries on the owner's profile. */
  owner?: { name: string; path: string } | null;
  /** The Follow button under "Shared by", for anyone but the owner. */
  followButton?: React.ReactNode;
}

/**
 * The top of a baby registry's page for guests, while its owner hasn't picked
 * a band with Header: the photo or initials, title, date, welcome message and
 * progress on a plain background, with illustrations at the sides. With a
 * band, the page uses WishListHero, like every other list. The share page
 * (src/app/r/[slug]/page.tsx) and the demo both choose between them this way.
 */
export function PublicRegistryHero({
  title,
  photoUrl,
  names,
  eventDate,
  description,
  fulfilledItems,
  totalItems,
  owner,
  followButton,
}: PublicRegistryHeroProps) {
  const progress = totalItems > 0 ? (fulfilledItems / totalItems) * 100 : 0;

  return (
    // 400px leaves room for the illustrations.
    <section className="relative flex min-h-[400px] items-center justify-center overflow-hidden bg-primary py-12">
      {/* Pinned to a 1440px canvas centred on the page, so on a narrower
          screen the outer ones go off the edges instead of the panda and the
          bottle moving over the title. */}
      <div
        className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-[1440px] -translate-x-1/2 lg:block"
        aria-hidden="true"
      >
        {/* Left side */}
        <img src="/hero/star-teal-left.svg" alt="" className="absolute left-[89px] top-[108px] w-[62px] h-[63px]" />
        <img src="/hero/heart-red.svg" alt="" className="absolute left-[174px] top-[33px] w-[70px] h-[57px]" />
        <img src="/hero/panda.svg" alt="" className="absolute left-[209px] top-[98px] w-[192px] h-[220px]" />
        <img src="/hero/spoon-and-fork.svg" alt="" className="absolute left-[44px] top-[230px] w-[99px] h-[112px] -rotate-[29deg]" />
        {/* Right side */}
        <img src="/hero/heart-yellow.svg" alt="" className="absolute right-[134px] top-[45px] w-[55px] h-[45px]" />
        <img src="/hero/bottle.svg" alt="" className="absolute right-[284px] top-[71px] w-[72px] h-[122px] rotate-[21deg]" />
        <img src="/hero/bib.svg" alt="" className="absolute right-[55px] top-[139px] w-[113px] h-[96px] rotate-[4deg]" />
        <img src="/hero/socks.svg" alt="" className="absolute right-[245px] top-[265px] w-[130px] h-[105px]" />
        <img src="/hero/star-teal-right.svg" alt="" className="absolute right-[62px] top-[284px] w-[62px] h-[63px]" />
      </div>
      {/* Center content */}
      <div className="relative z-10 flex max-w-[575px] flex-col items-center gap-4 px-4 text-center">
        <RegistryAvatar photoUrl={photoUrl} names={names} />
        <ListHeroTitle header={listHeader()} cover={false}>{title}</ListHeroTitle>
        {eventDate && (
          <p className="flex items-center gap-2 text-secondary">
            <Calendar className="h-4 w-4" />
            {longDate(eventDate)}
          </p>
        )}
        {description && <p className="whitespace-pre-line text-secondary">{description}</p>}
        <div className="w-full max-w-[566px]">
          <div className="mb-1 flex justify-between text-sm text-secondary">
            <span>
              {fulfilledItems} of {totalItems} items gifted
            </span>
            <span>{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} aria-label="Items gifted" />
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-secondary">
          <LockOpen className="h-3.5 w-3.5" />
          No sign-up needed to give a gift.
        </p>
        {owner && (
          <div className="flex flex-col items-center gap-2 border-t border-secondary pt-4">
            <p className="text-sm text-secondary">
              Shared by{" "}
              <Link href={owner.path} className="font-medium text-primary underline-offset-2 hover:underline">
                {owner.name}
              </Link>
            </p>
            {followButton}
          </div>
        )}
      </div>
    </section>
  );
}
