import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { NavigationProgress } from "@/components/navigation-progress";
import { StaleDeployReload } from "@/components/stale-deploy-reload";
import { Toaster } from "@/components/ui/sonner";
import { SITE_ORIGIN } from "@/lib/site-origin";
import { THEME_SCRIPT } from "@/lib/theme-choice";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  // Canonical links and the share picture's address are built from it.
  metadataBase: new URL(SITE_ORIGIN),
  // A page sets only its own name ("Gift lists", an event's name) and Next
  // adds " | Regibee". Pages without a title, like the home page, use the
  // default. A page that names Regibee already uses `absolute`.
  title: {
    default: "Regibee: gift lists and invitations for every celebration",
    template: "%s | Regibee",
  },
  description:
    "Make a registry or wishlist with gifts from any store, send invitations, collect RSVPs and run a Secret Santa. Free, and guests don't need an account.",
  // The web app manifest comes from manifest.ts and the home screen icon
  // from apple-icon.png. These name the app and keep its own window when an
  // owner adds it to an iPhone's home screen.
  applicationName: "Regibee",
  appleWebApp: {
    capable: true,
    title: "Regibee",
    statusBarStyle: "default",
  },
};

// Zooming stays allowed. Form fields are 16px or larger, so iOS has no reason
// to zoom in when one gets focus.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // The browser's own bars match the page: white, or the dark page color
  // (gray-950) when the device is in dark mode. A mode picked in the account
  // menu changes both (src/lib/theme-choice.ts).
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#110b0a" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The font variables go on <html> because theme tokens such as
    // --font-display are defined on :root and resolve var() there.
    // THEME_SCRIPT adds a class to <html> before React loads when someone
    // picked light or dark, so React mustn't warn that the class differs.
    <html lang="en" style={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body
        className="font-sans antialiased"
      >
        {/* It reads the address's query string, which needs a Suspense
            boundary so pages can still be built ahead of time. */}
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <StaleDeployReload />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
