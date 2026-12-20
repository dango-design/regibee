import { SupportSearch } from "@/components/support/support-search";
import { countOpenReports } from "@/lib/reports-server";
import { requireSupport, searchForSupport } from "@/lib/support";

export default async function SupportSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSupport();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  const [results, openReports] = await Promise.all([query ? searchForSupport(query) : null, countOpenReports()]);
  return <SupportSearch query={query} results={results} openReports={openReports} />;
}
