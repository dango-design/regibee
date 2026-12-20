// The reports people sent, newest first (/support/reports). See "Reports" in
// .claude/rules/reports.md. Each row opens the support page of what was
// reported, and names the account that reported it.

import Link from "next/link";
import { reasonLabel, type ReportKind } from "@/lib/reports";
import type { SupportReport } from "@/lib/reports-server";
import { SupportPage, SupportRow, SupportRows, SupportTag, supportDateTime } from "./support-parts";

const KIND_LABEL: Record<ReportKind, string> = {
  profile: "Profile",
  comment: "Comment",
  event: "Invitation",
  list: "List",
};

/** What the report is about, in a line: the comment's words, the title or the name. */
function subject(report: SupportReport): string {
  const { copy } = report;
  if (report.kind === "comment") return copy.text ? `“${copy.text}”` : "A comment";
  if (report.kind === "profile") return copy.name || "A profile";
  return copy.title || (report.kind === "event" ? "An invitation" : "A list");
}

/** Who wrote it or owns it, and where a comment was. */
function whose(report: SupportReport): string | null {
  const { copy } = report;
  if (report.kind === "comment") return [copy.name && `By ${copy.name}`, copy.title && `on ${copy.title}`].filter(Boolean).join(" ") || null;
  if (report.kind === "profile") return null;
  return copy.name ? (report.kind === "event" ? `Hosted by ${copy.name}` : `${copy.name}’s list`) : null;
}

export function SupportReports({ reports }: { reports: SupportReport[] }) {
  return (
    <SupportPage back={{ href: "/support", label: "Search" }} recorded={false}>
      <h1 className="font-display text-display-xs font-semibold text-primary">Reports</h1>
      <p className="mt-1 mb-6 text-sm text-tertiary">Newest first. Reports are deleted after a year.</p>
      <SupportRows empty="No reports.">
        {reports.map((report) => (
          <SupportRow key={report.id}>
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {report.href ? (
                  <Link href={report.href} className="font-medium break-words text-primary hover:underline">
                    {subject(report)}
                  </Link>
                ) : (
                  <span className="font-medium break-words text-primary">{subject(report)}</span>
                )}
                <SupportTag>{KIND_LABEL[report.kind]}</SupportTag>
              </div>
              {whose(report) && <p className="text-tertiary">{whose(report)}</p>}
              <p className="break-words whitespace-pre-line text-secondary">
                <span className="font-medium text-primary">{reasonLabel(report.reason)}</span>
                {report.note && `: ${report.note}`}
              </p>
              <p className="text-tertiary">
                {report.reporter ? (
                  <>
                    Reported by{" "}
                    <Link href={`/support/users/${report.reporter.id}`} className="hover:underline">
                      {report.reporter.name || "an account with no name"}
                    </Link>
                  </>
                ) : (
                  "Reported by someone signed out"
                )}
                {" · "}
                {supportDateTime(report.createdAt)}
              </p>
            </div>
          </SupportRow>
        ))}
      </SupportRows>
    </SupportPage>
  );
}
