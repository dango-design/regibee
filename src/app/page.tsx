import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";
import { Nav } from "@/components/nav";
import { SITE_ORIGIN } from "@/lib/site-origin";
import { getViewer } from "@/lib/viewer";

// The title and description come from the root layout.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// Tells search engines the site's name and logo, so results show "Regibee"
// with the panda. https://developers.google.com/search/docs/appearance/site-names
const STRUCTURED_DATA = JSON.stringify([
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Regibee",
    url: `${SITE_ORIGIN}/`,
  },
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Regibee",
    url: `${SITE_ORIGIN}/`,
    logo: `${SITE_ORIGIN}/apple-icon.png`,
  },
]);

export default async function HomePage() {
  // Same check as the nav, so a gift giver's guest session still counts as
  // signed out and sees the sign-up buttons.
  const viewer = await getViewer();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: STRUCTURED_DATA }} />
      <LandingPage signedIn={Boolean(viewer)} nav={<Nav dashboardButton />} />
    </>
  );
}
