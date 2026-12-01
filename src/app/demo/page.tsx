import type { Metadata } from "next";
import { DemoPublicRegistry } from "./_components/demo-public-registry";

export const metadata: Metadata = {
  title: "See an example registry | Regibee",
  description:
    "What your guests see on a Regibee registry: gifts from any store, gift funds, group gifts, and reserving a gift so nobody buys it twice.",
  robots: { index: true, follow: true },
  alternates: { canonical: "/demo" },
};

/** Remi & Max's baby registry, as a guest sees it. The landing page links here. */
export default function DemoPage() {
  return <DemoPublicRegistry slug="remi-and-max" />;
}
