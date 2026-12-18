import { Nav } from "@/components/nav";
import { WhatsNewPopup } from "@/components/whats-new-popup";
import { track } from "@/lib/analytics-server";
import { noteNewAccount } from "@/lib/new-accounts";
import { getViewer } from "@/lib/viewer";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // getViewer is shared with the top bar, so this adds no request.
  const viewer = await getViewer();
  if (viewer) {
    noteNewAccount(viewer);
    // Active accounts on the website are counted here, since the browser
    // never tells PostHog who is signed in. The layout stays up as someone
    // moves between pages, so this is about once per visit. The app's screen
    // views already carry the account.
    track("account_active", { userId: viewer.id }, {});
  }
  return (
    <div className="min-h-screen flex flex-col">
      <Nav />
      <main id="main-content" className="flex-1">{children}</main>
      {viewer && <WhatsNewPopup joinedAt={viewer.created_at ?? null} />}
    </div>
  );
}
