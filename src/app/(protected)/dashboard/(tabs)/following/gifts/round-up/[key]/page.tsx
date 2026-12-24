import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RoundupPage } from "@/components/gift-history/roundup-page";
import { GIFTS_PATH } from "@/lib/gift-history";
import { loadRoundupPage } from "@/lib/gift-history-page";
import { getSessionUser } from "@/lib/viewer";

export const metadata: Metadata = { title: "Gifts" };

// Who gave you what for one occasion, and then the thanks (src/lib/gift-roundup.ts).
export default async function GiftRoundupPage({ params }: { params: Promise<{ key: string }> }) {
  const [user, { key }] = await Promise.all([getSessionUser(), params]);
  if (!user) redirect("/login");
  if (user.is_anonymous) redirect(`/signup?redirect=${GIFTS_PATH}`);

  const data = await loadRoundupPage(key);
  // An event that isn't this account's, or was deleted.
  if (!data) redirect(GIFTS_PATH);
  return <RoundupPage {...data} />;
}
