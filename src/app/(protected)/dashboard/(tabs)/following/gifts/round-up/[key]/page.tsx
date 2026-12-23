import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RoundupPage } from "@/components/gift-history/roundup-page";
import { GIFTS_PATH } from "@/lib/gift-history";
import { historyViewer } from "@/lib/gift-history-server";
import { loadRoundup } from "@/lib/gift-roundup-server";
import { getSessionUser } from "@/lib/viewer";

export const metadata: Metadata = { title: "Gifts" };

// Who gave you what for one occasion, and then the thanks (src/lib/gift-roundup.ts).
export default async function GiftRoundupPage({ params }: { params: Promise<{ key: string }> }) {
  const [user, { key }] = await Promise.all([getSessionUser(), params]);
  if (!user) redirect("/login");
  if (user.is_anonymous) redirect(`/signup?redirect=${GIFTS_PATH}`);

  const today = new Date().toISOString().slice(0, 10);
  const data = await loadRoundup(historyViewer(user), key, today);
  // An event that isn't this account's, or was deleted.
  if (!data) redirect(GIFTS_PATH);
  return <RoundupPage {...data} today={today} />;
}
