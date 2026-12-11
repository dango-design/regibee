import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GiftListsPage } from "@/components/dashboard-home";
import { loadDashboard } from "@/lib/dashboard-page";

export const metadata: Metadata = { title: "Gift lists" };

// The Gift lists tab: every list the person owns or helps manage, with
// Reorder. Home shows the first few of the same lists.
export default async function GiftListsTab() {
  // Only the lists: Home's other sections aren't shown here.
  const data = await loadDashboard({ feed: false });
  if (!data) redirect("/login");

  return <GiftListsPage lists={data.lists ?? [...data.owned, ...data.shared]} today={data.today} />;
}
