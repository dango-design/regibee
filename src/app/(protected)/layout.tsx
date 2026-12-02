import { Nav } from "@/components/nav";
import { WhatsNewPopup } from "@/components/whats-new-popup";
import { getViewer } from "@/lib/viewer";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // getViewer is shared with the top bar, so this adds no request.
  const viewer = await getViewer();
  return (
    <div className="min-h-screen flex flex-col">
      <Nav />
      <main id="main-content" className="flex-1">{children}</main>
      {viewer && <WhatsNewPopup joinedAt={viewer.created_at ?? null} />}
    </div>
  );
}
