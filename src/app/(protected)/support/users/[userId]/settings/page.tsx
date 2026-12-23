import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountSettings } from "@/components/account-settings";
import { SupportSubpage } from "@/components/support/support-subpage";
import { loadAccountPageForSupport } from "@/lib/people-page";
import { recordSupportView, requireSupport } from "@/lib/support";

export const metadata: Metadata = { title: "Account page" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupportAccountSettingsPage({ params }: { params: Promise<{ userId: string }> }) {
  const support = await requireSupport();
  const { userId } = await params;
  if (!UUID.test(userId)) notFound();

  // The account's Account page as they see it, from the loader their page
  // uses (src/lib/people-page.ts).
  const data = await loadAccountPageForSupport(userId);
  if (!data) notFound();

  // Recorded before anything is shown. If it can't be saved, the page fails.
  await recordSupportView({ supportUserId: support.id, what: "account", accountId: userId });

  return (
    <SupportSubpage back={{ href: `/support/users/${userId}`, label: data.profile.full_name || "Their account" }}>
      <AccountSettings
        profile={data.profile}
        registries={data.registries}
        follows={data.follows}
        giftProfile={data.giftProfile}
        birthdayEmails={data.birthdayEmails}
        giftEmails={data.giftEmails ?? "instant"}
        planEmails={data.planEmails}
        shippingAddress={data.shippingAddress ?? null}
        email={data.email}
        hasPassword={data.hasPassword}
        readOnly
      />
    </SupportSubpage>
  );
}
