import type { Metadata } from "next";
import { requireSupport } from "@/lib/support";

// The support team's pages. See "Support view" in CLAUDE.md. Each page also
// checks on its own, since a layout doesn't run again on every navigation.
export const metadata: Metadata = { title: "Support | Regibee", robots: { index: false, follow: false } };

export default async function SupportLayout({ children }: { children: React.ReactNode }) {
  await requireSupport();
  // ph-no-capture keeps these pages out of PostHog's session recordings, as a
  // second guard: recording also stops on them (src/instrumentation-client.ts).
  return <div className="ph-no-capture contents">{children}</div>;
}
