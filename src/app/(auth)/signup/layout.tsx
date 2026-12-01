import type { Metadata } from "next";

// The page is a client component, which can't set a title, so its layout does.
export const metadata: Metadata = {
  title: "Create your registry | Regibee",
  description: "Make a free account to start a registry, a wishlist, an invitation or a gift exchange.",
  alternates: { canonical: "/signup" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
