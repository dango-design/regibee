import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChecklistManager } from "@/components/checklist-manager";
import { LinkCodeInAddress } from "@/components/link-code-in-address";
import { loadChecklistPage } from "@/lib/checklist-page";
import { openGuestPage } from "@/lib/open-guest-page";
import { managedListTitle } from "@/lib/page-titles-server";
import { getSessionUser } from "@/lib/viewer";

export async function generateMetadata({ params }: { params: Promise<{ registryId: string }> }): Promise<Metadata> {
  const name = await managedListTitle((await params).registryId);
  return { title: name ? `${name} checklist` : "Checklist" };
}

export default async function ChecklistPage({
  params,
  searchParams,
}: {
  params: Promise<{ registryId: string }>;
  searchParams: Promise<{ link?: string }>;
}) {
  const [{ registryId }, { link }] = await Promise.all([params, searchParams]);
  if (!(await getSessionUser())) redirect("/login");

  // The phone app loads the same data (src/lib/checklist-page.ts). Only baby
  // registries have a checklist.
  const data = await loadChecklistPage(registryId);
  if (!data) return openGuestPage(registryId, link);

  return (
    <>
      <LinkCodeInAddress slug={data.registry.slug} />
      <ChecklistManager data={data} />
    </>
  );
}
