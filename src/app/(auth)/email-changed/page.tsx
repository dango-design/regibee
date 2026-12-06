import type { Metadata } from "next";
import { EmailChangedCard } from "@/components/email-changed-card";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = {
  title: "Email address changed",
  robots: { index: false, follow: false },
};

// Where the link that confirms an account's new email address ends up, by
// way of src/app/auth/callback/route.ts. See src/lib/account-email.ts.
export default async function EmailChangedPage({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string; here?: string }>;
}) {
  const [{ failed, here }, viewer] = await Promise.all([searchParams, getViewer()]);
  return (
    <EmailChangedCard
      failed={Boolean(failed)}
      // Only when the link signed this browser in: otherwise it may be
      // signed in to another account.
      address={here && viewer ? viewer.email : null}
      signedIn={Boolean(viewer)}
    />
  );
}
