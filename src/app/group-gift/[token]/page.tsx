import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Nav } from "@/components/nav";
import { GroupGiftPage } from "@/components/group-gift-page";
import { GroupGiftSurprise } from "@/components/group-gift-surprise";
import { readEventGuestCookie } from "@/lib/event-guest-cookie";
import { loadGroupGiftPage } from "@/lib/group-gift-page";
import { groupGiftUrl, isGroupGiftToken } from "@/lib/group-gifts";
import { rememberedPledgeToken } from "@/lib/group-gifts-server";

// A group gift's page, by the secret token in the link its organizer shares
// (src/lib/group-gifts.ts). It's never in search results.

// The link's preview says nothing about the gift or who it's for, since it
// could reach them: an open chat, or a forwarded message. Only the page does,
// and not to the list's own managers.
export const metadata: Metadata = {
  title: "Group gift",
  description: "Open it to see the gift and chip in.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Chip in on a group gift",
    description: "Open it to see the gift and chip in.",
    images: [{ url: "/api/group-gift-card" }],
  },
};

/** The event guest this browser came from an invitation as, if any. */
async function eventGuest() {
  try {
    return await readEventGuestCookie();
  } catch {
    // An unreadable cookie only means no prefill.
    return null;
  }
}

export default async function GroupGiftRoute({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ p?: string }>;
}) {
  const [{ token }, { p }] = await Promise.all([params, searchParams]);
  if (!isGroupGiftToken(token)) notFound();
  // The phone app's group gift screen loads the same.
  const page = await loadGroupGiftPage(token, {
    pledgeToken: isGroupGiftToken(p) ? p : await rememberedPledgeToken(token),
    eventGuest: await eventGuest(),
  });
  if (!page) notFound();

  // The site's top bar. Logging in or signing up from it comes back to this
  // group gift, with the visitor's own pledge link when they came on one.
  const header = (
    <Nav returnTo={`/group-gift/${token}${p && isGroupGiftToken(p) ? `?p=${encodeURIComponent(p)}` : ""}`} />
  );

  // The list's owner and managers never see the pledges: it's their surprise.
  if (page.surprise) {
    return (
      <div className="min-h-screen bg-primary">
        {header}
        <main id="main-content" className="container mx-auto px-4 py-8 sm:py-12">
          <GroupGiftSurprise listSlug={page.listSlug} />
        </main>
      </div>
    );
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  return (
    <div className="flex min-h-screen flex-col bg-primary">
      {header}
      <main id="main-content" className="container mx-auto flex-1 px-4 py-8 sm:py-12">
        <GroupGiftPage view={page.view} viewer={page.viewer} shareUrl={groupGiftUrl(siteUrl, page.view.token)} />
      </main>
      <footer className="mt-8 border-t py-6">
        <div className="container mx-auto px-4 text-center text-sm text-tertiary">
          Powered by{" "}
          <a href="/" className="font-medium text-brand-tertiary hover:underline">
            Regibee
          </a>
          . Regibee doesn&apos;t handle the money: everyone pays the organizer back directly.
        </div>
      </footer>
    </div>
  );
}
