import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GiftsGiven } from "@/components/gifts-given";
import { loadGiftsGiven } from "@/lib/gifts-given-server";
import { getSessionUser } from "@/lib/viewer";

export const metadata: Metadata = {
  title: "Gifts you've given",
};

// The gifts you've given on any list, matched by your confirmed email
// (src/lib/gifts-given-server.ts).
export default async function GiftsGivenPage() {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  // Guests have anonymous sessions from reserving a gift, which get past the
  // /dashboard check. An account is what finds their gifts.
  if (user.is_anonymous) {
    redirect("/signup?redirect=/dashboard/saved/given");
  }

  const data = await loadGiftsGiven();
  if (!data) redirect("/login");

  return <GiftsGiven email={data.email} lists={data.lists} />;
}
