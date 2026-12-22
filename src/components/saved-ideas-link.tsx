import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { savedIdeasText, type SavedIdeas } from "@/lib/gift-ideas";
import { cx } from "@/lib/utils/cx";

/**
 * "You saved 2 gift ideas for Mom", a link to Gift ideas. It shows where that
 * person's occasions come up, and only to the account that saved the ideas:
 * the server sends `ideas` to nobody else (src/lib/gift-idea-people-server.ts).
 *
 * ph-no-capture: PostHog's session recordings show it as a blank box.
 */
export function SavedIdeasLink({
  ideas,
  onlyYou = false,
  className,
}: {
  ideas: SavedIdeas;
  /** Says that only the viewer sees it, on a page other people open too. */
  onlyYou?: boolean;
  className?: string;
}) {
  return (
    <p className={cx("ph-no-capture flex items-start gap-1.5 text-left text-sm", className)}>
      <Lightbulb aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-tertiary" />
      <span className="min-w-0 break-words">
        <Link href="/dashboard/saved/ideas" className="font-medium text-brand-tertiary hover:underline">
          {savedIdeasText(ideas)}
        </Link>
        {onlyYou && <span className="text-tertiary"> · Only you see this</span>}
      </span>
    </p>
  );
}
