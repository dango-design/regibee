import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DashboardHome } from "@/components/dashboard-home";
import { SupportSubpage } from "@/components/support/support-subpage";
import { loadDashboardForSupport } from "@/lib/dashboard-page";
import { loadEventFactsForSupport, recordSupportView, requireSupport } from "@/lib/support";

export const metadata: Metadata = { title: "Home" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupportHomePage({ params }: { params: Promise<{ userId: string }> }) {
  const support = await requireSupport();
  const { userId } = await params;
  if (!UUID.test(userId)) notFound();

  // The account's Home tab as they see it now, from the loader their tab uses
  // (src/lib/dashboard-page.ts).
  const [data, person] = await Promise.all([loadDashboardForSupport(userId), loadEventFactsForSupport(userId)]);
  if (!data || !person) notFound();

  // Recorded before anything is shown. If it can't be saved, the page fails.
  await recordSupportView({ supportUserId: support.id, what: "account", accountId: userId });

  return (
    <SupportSubpage back={{ href: `/support/users/${userId}`, label: person.name || "Their account" }}>
      <DashboardHome
        {...data}
        lists={data.lists ?? [...data.owned, ...data.shared]}
        now={new Date().toISOString()}
        allListsHref="/dashboard/lists"
        readOnly
      />
    </SupportSubpage>
  );
}
