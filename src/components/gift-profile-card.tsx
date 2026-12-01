import type { ComponentType, ReactNode } from "react";
import { Ban, Cake, Heart, Palette, Ruler, StickyNote } from "lucide-react";
import { AudienceIcon } from "@/components/gift-profile-audience-icon";
import {
  formatBirthday,
  hasGiftDetails,
  sizeSummary,
  type GiftProfile,
  type GiftProfileAudience,
  type GiftProfileAudiences,
} from "@/lib/gift-profile";
import { cx } from "@/lib/utils/cx";

export interface GiftProfileCardProps {
  profile: GiftProfile;
  /** Whose profile it is, as in "About Dorothy". */
  name: string;
  /**
   * Shows the birthday. Pass a profile that holds no more than the viewer may
   * see (visibleGiftProfile), since its owner chooses who sees each part.
   */
  showBirthday?: boolean;
  /** Goes next to the heading, like an Edit link on your own profile. */
  action?: ReactNode;
  /**
   * Who sees each part, on your own profile. Each row then shows a small icon
   * for its audience, with the words in a tooltip.
   */
  audiences?: GiftProfileAudiences;
  className?: string;
}

function Chips({ tags, tone }: { tags: string[]; tone: "like" | "skip" }) {
  return (
    <ul className="flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => (
        <li
          key={tag}
          className={cx(
            "max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-medium",
            tone === "like"
              ? "bg-brand-primary text-brand-secondary"
              : "bg-primary text-tertiary ring-1 ring-secondary ring-inset",
          )}
        >
          {tag}
        </li>
      ))}
    </ul>
  );
}

type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

function Row({
  icon: Icon,
  label,
  audience,
  children,
}: {
  icon: Icon;
  label: string;
  /** Who sees this row, shown only on your own profile. */
  audience?: GiftProfileAudience;
  children: ReactNode;
}) {
  // A <dl> group may hold only its <dt> and <dd>, so the icons sit inside
  // the <dt>: the row's own in the left gutter, who sees it on the right.
  return (
    <div className="relative min-w-0 pl-7">
      <dt className="flex items-center justify-between gap-2 text-xs font-medium text-tertiary">
        <Icon className="absolute top-0.5 left-0 size-4 text-fg-quaternary" aria-hidden />
        {label}
        {audience && <AudienceIcon audience={audience} />}
      </dt>
      <dd className="mt-0.5 break-words text-sm text-primary">{children}</dd>
    </div>
  );
}

/**
 * What someone likes and their sizes, for the people giving them gifts.
 * Renders nothing when there's nothing to show.
 */
export function GiftProfileCard({
  profile,
  name,
  showBirthday = false,
  action,
  audiences,
  className,
}: GiftProfileCardProps) {
  const birthday = showBirthday && profile.birthday ? formatBirthday(profile.birthday) : null;
  if (!hasGiftDetails(profile) && !birthday) return null;

  const sizes = sizeSummary(profile.sizes);
  const likes = profile.likes ?? [];
  const skip = profile.skip ?? [];

  return (
    <section className={cx("rounded-2xl border border-secondary bg-primary p-4", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="min-w-0 break-words font-semibold text-primary">About {name}</h2>
        {action}
      </div>
      <dl className="mt-3 space-y-3">
        {birthday && (
          <Row icon={Cake} label="Birthday" audience={audiences?.birthday}>
            {birthday}
          </Row>
        )}
        {sizes.length > 0 && (
          <Row icon={Ruler} label="Sizes" audience={audiences?.sizes}>
            <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
              {sizes.map((size) => (
                <li key={size}>{size}</li>
              ))}
            </ul>
          </Row>
        )}
        {profile.colors && (
          <Row icon={Palette} label="Favorite colors" audience={audiences?.likes}>
            {profile.colors}
          </Row>
        )}
        {likes.length > 0 && (
          <Row icon={Heart} label="Likes" audience={audiences?.likes}>
            <Chips tags={likes} tone="like" />
          </Row>
        )}
        {skip.length > 0 && (
          <Row icon={Ban} label="Please skip" audience={audiences?.likes}>
            <Chips tags={skip} tone="skip" />
          </Row>
        )}
        {profile.notes && (
          <Row icon={StickyNote} label="Notes" audience={audiences?.likes}>
            <p className="whitespace-pre-line">{profile.notes}</p>
          </Row>
        )}
      </dl>
    </section>
  );
}

/** The likes or skip chips, for other places that show a gift profile. */
export { Chips as GiftProfileChips };
