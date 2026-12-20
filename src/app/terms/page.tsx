import type { Metadata } from "next";
import { Nav } from "@/components/nav";
import { TermsOfUse } from "@/components/terms-of-use";

// The markup is in TermsOfUse, so Storybook can show it.
export const metadata: Metadata = {
  title: "Terms of use",
  description:
    "The rules for using Regibee: what you can't post, what happens if someone breaks the rules, and how gifts and money work.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return <TermsOfUse nav={<Nav />} />;
}
