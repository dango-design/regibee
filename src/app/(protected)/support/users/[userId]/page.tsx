import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SupportAccountView } from "@/components/support/support-account";
import { loadReportsAboutAccount } from "@/lib/reports-server";
import { loadAccountForSupport, recordSupportView, requireSupport } from "@/lib/support";
import { loadSuspension } from "@/lib/suspensions-server";

export const metadata: Metadata = { title: "Account" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupportAccountPage({ params }: { params: Promise<{ userId: string }> }) {
  const support = await requireSupport();
  const { userId } = await params;
  if (!UUID.test(userId)) notFound();

  const account = await loadAccountForSupport(userId);
  if (!account) notFound();

  // Recorded before anything is shown. If it can't be saved, the page fails.
  await recordSupportView({ supportUserId: support.id, what: "account", accountId: account.id });
  const [suspension, reports] = await Promise.all([loadSuspension(account.id), loadReportsAboutAccount(account.id)]);
  return (
    <SupportAccountView
      account={account}
      suspension={suspension}
      reports={reports}
      canSuspend={account.id !== support.id}
    />
  );
}
