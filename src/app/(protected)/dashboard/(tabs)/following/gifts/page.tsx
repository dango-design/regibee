import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GiftsPage } from "@/components/gift-history/gifts-page";
import { GIFTS_PATH } from "@/lib/gift-history";
import { loadGiftsPage } from "@/lib/gift-history-page";
import { getSessionUser } from "@/lib/viewer";

export const metadata: Metadata = { title: "Gifts" };

// The gifts between you and everyone: ones from Regibee lists, and ones you
// wrote down. Only you can see them (see .claude/rules/gift-history.md).
export default async function GiftHistoryPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  // Guests have anonymous sessions, which get past the /dashboard check.
  if (user.is_anonymous) redirect(`/signup?redirect=${GIFTS_PATH}`);

  const data = await loadGiftsPage();
  if (!data) redirect("/login");
  return <GiftsPage {...data} />;
}
