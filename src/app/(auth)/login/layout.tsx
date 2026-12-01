import type { Metadata } from "next";

// The page is a client component, which can't set a title, so its layout does.
export const metadata: Metadata = {
  title: "Sign in | Regibee",
  alternates: { canonical: "/login" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
