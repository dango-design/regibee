import type { Metadata } from "next";
import { SupportReports } from "@/components/support/support-reports";
import { loadReportsForSupport } from "@/lib/reports-server";
import { requireSupport } from "@/lib/support";

export const metadata: Metadata = { title: "Reports" };

// The reports people sent (see "Reports" in .claude/rules/reports.md). Like
// the search page, this list isn't recorded: opening what a report is about
// goes to the support page for it, which records the look.
export default async function SupportReportsPage() {
  await requireSupport();
  return <SupportReports reports={await loadReportsForSupport()} />;
}
