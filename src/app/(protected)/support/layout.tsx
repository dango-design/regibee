import type { Metadata } from "next";
import { requireSupport } from "@/lib/support";

// The support team's pages. See "Support view" in CLAUDE.md. Each page also
// checks on its own, since a layout doesn't run again on every navigation.
// Support pages name what kind of thing they show, never whose it is: a page
// fails when it can't record the look in support_views, and the title could
// reach the browser before that.
export const metadata: Metadata = {
  title: { default: "Support", template: "%s · Support | Regibee" },
  robots: { index: false, follow: false },
};

export default async function SupportLayout({ children }: { children: React.ReactNode }) {
  await requireSupport();
  // ph-no-capture keeps these pages out of PostHog's session recordings, as a
  // second guard: recording also stops on them (src/instrumentation-client.ts).
  return <div className="ph-no-capture contents">{children}</div>;
}
