// The reports people sent, newest first (/support/reports). See "Reports" in
// .claude/rules/reports.md. Each row opens the support page of what was
// reported, and names the account that reported it. The page opens on the
// open reports; each one can be marked handled (see "Support actions" in
// .claude/rules/support-view.md).

import Link from "next/link";
import { reasonLabel, type ReportKind } from "@/lib/reports";
import type { SupportReport } from "@/lib/reports-server";
import { REPORT_FILTERS, type ReportFilter } from "@/lib/suspensions";
import { cx } from "@/lib/utils/cx";
import { ReportHandledButton } from "./support-actions";
import { SupportPage, SupportRow, SupportRows, SupportTag, supportDateTime } from "./support-parts";

const KIND_LABEL: Record<ReportKind, string> = {
  profile: "Profile",
  comment: "Comment",
  photo: "Photo",
  event: "Invitation",
  list: "List",
};

/** What the report is about, in a line: the comment's words, the title or the name. */
function subject(report: SupportReport): string {
  const { copy } = report;
  if (report.kind === "comment") return copy.text ? `“${copy.text}”` : "A comment";
  if (report.kind === "photo") return "A photo";
  if (report.kind === "profile") return copy.name || "A profile";
  return copy.title || (report.kind === "event" ? "An invitation" : "A list");
}

/** Who wrote it or owns it, and where a comment was. */
function whose(report: SupportReport): string | null {
  const { copy } = report;
  if (report.kind === "comment" || report.kind === "photo") return [copy.name && `By ${copy.name}`, copy.title && `on ${copy.title}`].filter(Boolean).join(" ") || null;
  if (report.kind === "profile") return null;
  return copy.name ? (report.kind === "event" ? `Hosted by ${copy.name}` : `${copy.name}’s list`) : null;
}

const EMPTY: Record<ReportFilter, string> = {
  open: "No open reports.",
  handled: "No handled reports.",
  all: "No reports.",
};

/** Open, Handled and All, as links, so the page works before its scripts load. */
function ReportFilterLinks({ filter }: { filter: ReportFilter }) {
  return (
    <nav aria-label="Which reports" className="mb-4 flex gap-1 rounded-lg bg-secondary p-1 text-sm font-medium w-fit">
      {REPORT_FILTERS.map((option) => (
        <Link
          key={option.value}
          href={option.value === "open" ? "/support/reports" : `/support/reports?show=${option.value}`}
          aria-current={option.value === filter ? "page" : undefined}
          className={cx(
            "rounded-md px-3 py-1.5 transition-colors",
            option.value === filter ? "bg-primary text-primary shadow-xs" : "text-tertiary hover:text-secondary",
          )}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}

/** One report: what it's about, why, who sent it, and whether it's handled. */
export function SupportReportRow({ report, actions = true }: { report: SupportReport; actions?: boolean }) {
  return (
    <SupportRow>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {report.href ? (
              <Link href={report.href} className="font-medium break-words text-primary hover:underline">
                {subject(report)}
              </Link>
            ) : (
              <span className="font-medium break-words text-primary">{subject(report)}</span>
            )}
            <SupportTag>{KIND_LABEL[report.kind]}</SupportTag>
            {report.handled && <SupportTag tone="success">Handled</SupportTag>}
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
          {report.handled && (
            <p className="break-words whitespace-pre-line text-tertiary">
              Handled by {report.handled.by?.name || (report.handled.by ? "an account with no name" : "a deleted account")}{" "}
              · {supportDateTime(report.handled.at)}
              {report.handled.note && (
                <>
                  <br />
                  <span className="text-secondary">{report.handled.note}</span>
                </>
              )}
            </p>
          )}
        </div>
        {actions && (
          <div className="shrink-0">
            <ReportHandledButton reportId={report.id} handled={Boolean(report.handled)} />
          </div>
        )}
      </div>
    </SupportRow>
  );
}

export function SupportReports({ reports, filter = "open" }: { reports: SupportReport[]; filter?: ReportFilter }) {
  return (
    <SupportPage back={{ href: "/support", label: "Search" }} recorded={false} acts="reports">
      <h1 className="font-display text-display-xs font-semibold text-primary">Reports</h1>
      <p className="mt-1 mb-6 text-sm text-tertiary">Newest first. Reports are deleted after a year.</p>
      <ReportFilterLinks filter={filter} />
      <SupportRows empty={EMPTY[filter]}>
        {reports.map((report) => (
          <SupportReportRow key={report.id} report={report} />
        ))}
      </SupportRows>
    </SupportPage>
  );
}
