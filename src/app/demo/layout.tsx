import type { Metadata } from "next";
import { connection } from "next/server";
import { DemoTodayProvider } from "./demo-today";

// Search engines only list the two demo pages the home page links: the guest's
// view (/demo) and the owner's dashboard (/demo/dashboard). Those two set their
// own title and index themselves. The rest of the demo would fill search
// results with pages that only make sense after one of those.
export const metadata: Metadata = {
  title: "Demo | Regibee",
  robots: { index: false, follow: true },
};

// The demo's dates count from today (src/lib/demo-data.ts). So render each
// request: a page built at deploy time would keep that day's dates. The day is
// worked out here and handed down, so the server's HTML and the browser agree.
export default async function DemoLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const today = new Date().toISOString().slice(0, 10);
  return <DemoTodayProvider today={today}>{children}</DemoTodayProvider>;
}
