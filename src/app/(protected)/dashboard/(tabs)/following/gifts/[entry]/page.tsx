import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EntryPage } from "@/components/gift-history/entry-page";
import { GIFTS_PATH } from "@/lib/gift-history";
import { loadEntryPage } from "@/lib/gift-history-page";
import { getSessionUser } from "@/lib/viewer";

// No name in the title: PostHog is off here, but the browser's history isn't.
export const metadata: Metadata = { title: "Gifts" };

// One person's or couple's gifts. An older address, from before they were put
// with someone else, still opens it.
export default async function GiftHistoryEntryPage({
  params,
  searchParams,
}: {
  params: Promise<{ entry: string }>;
  searchParams: Promise<{ add?: string }>;
}) {
  const [user, { entry: segment }, { add }] = await Promise.all([getSessionUser(), params, searchParams]);
  if (!user) redirect("/login");
  if (user.is_anonymous) redirect(`/signup?redirect=${GIFTS_PATH}`);

  const data = await loadEntryPage(decodeSegment(segment));
  // Someone just removed, or a link of another account's.
  if (!data) redirect(GIFTS_PATH);
  return <EntryPage {...data} addOnOpen={Boolean(add)} />;
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
