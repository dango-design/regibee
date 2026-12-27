import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { InspirationView } from "@/components/inspiration";
import { loadInspirations } from "@/lib/inspiration-server";
import { loadSavedItems } from "@/lib/saved-items";
import { findSharedLink } from "@/lib/shared-link";
import { getSessionUser } from "@/lib/viewer";

export const metadata: Metadata = { title: "Inspiration" };

type SearchParams = { add?: string; url?: string; title?: string };

// Things to come back to, such as a reel or a TikTok. Only you can see them:
// the query runs as you, and the table's access rules return only your own.
export default async function InspirationPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([getSessionUser(), searchParams]);

  if (!user) {
    redirect("/login");
  }

  // Guests have anonymous sessions from reserving a gift, which get past the
  // /dashboard check, but they have no account to save to.
  if (user.is_anonymous) {
    redirect("/signup?redirect=/dashboard/saved/inspiration");
  }

  const [saves, { lists }] = await Promise.all([loadInspirations(user.id), loadSavedItems(user.id)]);

  // Shared from a phone (/share): open the save dialog on it.
  const shared = params.add ? findSharedLink({ url: params.url, title: params.title }) : null;

  return <InspirationView saves={saves} lists={lists} openWithLink={shared ?? undefined} />;
}
