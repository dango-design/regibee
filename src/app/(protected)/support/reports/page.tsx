import type { Metadata } from "next";
import { SupportReports } from "@/components/support/support-reports";
import { loadReportsForSupport } from "@/lib/reports-server";
import { requireSupport } from "@/lib/support";
import { parseReportFilter } from "@/lib/suspensions";

export const metadata: Metadata = { title: "Reports" };

// The reports people sent (see "Reports" in .claude/rules/reports.md). Like
// the search page, this list isn't recorded: opening what a report is about
// goes to the support page for it, which records the look. Marking a report
// handled is recorded in support_actions (src/lib/actions/support.ts).
export default async function SupportReportsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireSupport();
  const filter = parseReportFilter((await searchParams).show);
  return <SupportReports reports={await loadReportsForSupport(filter)} filter={filter} />;
}
