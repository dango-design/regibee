import type { Metadata } from "next";
import { DeadLink } from "@/components/invite-card";

export const metadata: Metadata = { title: "Page not found" };

// Any address that's no page, and any page with no not-found page of its own.
export default function NotFound() {
  return <DeadLink title="There's nothing here">The link may be wrong or out of date.</DeadLink>;
}
