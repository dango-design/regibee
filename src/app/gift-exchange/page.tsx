import type { Metadata } from "next";
import { Nav } from "@/components/nav";
import { OccasionLanding } from "@/components/occasion-landing";
import { occasionPage } from "@/lib/occasion-pages";

const page = occasionPage("/gift-exchange");

export const metadata: Metadata = {
  title: `${page.title} | Regibee`,
  description: page.description,
  alternates: { canonical: page.path },
};

export default function GiftExchangePage() {
  return <OccasionLanding page={page} nav={<Nav />} />;
}
