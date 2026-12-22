import Link from "next/link";
import { Cake } from "lucide-react";
import { birthdayCountdown, formatBirthdayDate, sortBirthdays, type UpcomingBirthday } from "@/lib/gift-profile";
import { HomeSection } from "@/components/home-section";
import { SavedIdeasLink } from "@/components/saved-ideas-link";
import { cx } from "@/lib/utils/cx";

/**
 * Birthdays in the next 30 days of people the viewer follows, who approved
 * them. Each one opens that person's wishlist, or their profile when they
 * have several. Renders nothing when there are none.
 */
export function BirthdaysComingUp({
  birthdays,
  today,
  basePath = "",
  className,
}: {
  birthdays: UpcomingBirthday[];
  /** YYYY-MM-DD. */
  today: string;
  /** Put in front of every link. The demo passes "/demo". */
  basePath?: string;
  className?: string;
}) {
  if (birthdays.length === 0) return null;

  return (
    <HomeSection id="birthdays-coming-up" title="Birthdays coming up" className={className}>
      <ul className="flex flex-col gap-3">
        {sortBirthdays(birthdays).map((birthday) => {
          const countdown = birthdayCountdown(birthday.date, today);
          const soon = countdown === "Today" || countdown === "Tomorrow";
          return (
            <li key={birthday.key}>
              <Link
                href={`${basePath}${birthday.href}`}
                className="group clickable-card flex items-center gap-4 rounded-2xl border border-secondary bg-primary p-4 shadow-sm"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-solid/10">
                  <Cake className="h-5 w-5 text-brand-tertiary motion-safe:group-hover:animate-wiggle" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  {birthday.parentName && (
                    <span className="block break-words text-xs font-medium text-tertiary">
                      {birthday.parentName}&apos;s list
                    </span>
                  )}
                  <span className="block break-words font-medium text-primary">
                    {birthday.name}
                  </span>
                  <span className="mt-0.5 block text-sm text-tertiary">
                    {formatBirthdayDate(birthday.date)}
                    <span className="sr-only">. {birthday.linkTo === "list" ? "Opens their wishlist" : "Opens their profile"}</span>
                  </span>
                </span>
                <span
                  className={cx(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                    soon ? "bg-brand-solid text-primary_on-brand" : "bg-secondary text-secondary",
                  )}
                >
                  {countdown}
                </span>
              </Link>
              {birthday.savedIdeas && <SavedIdeasLink ideas={birthday.savedIdeas} className="mt-2 px-4" />}
            </li>
          );
        })}
      </ul>
    </HomeSection>
  );
}
