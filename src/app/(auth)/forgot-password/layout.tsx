import type { Metadata } from "next";

// The page is a client component, which can't set a title, so its layout does.
export const metadata: Metadata = {
  title: "Reset your password | Regibee",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
