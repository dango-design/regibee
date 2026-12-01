import type { Metadata } from "next";
import { DemoDashboardHome } from "./demo-dashboard-home";

// The page itself is a client component, which can't set a title, so this file
// only adds one. The demo's layout keeps its other pages out of search results.
export const metadata: Metadata = {
  title: "Try the owner dashboard | Regibee",
  description:
    "Try Regibee with sample lists and events: add gifts from any store, see who's coming to a party, and run a Secret Santa. Nothing is saved.",
  robots: { index: true, follow: true },
  alternates: { canonical: "/demo/dashboard" },
};

export default function DemoDashboardPage() {
  return <DemoDashboardHome />;
}
