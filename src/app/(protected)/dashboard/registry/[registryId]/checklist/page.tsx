import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ChecklistManager } from "@/components/checklist-manager";
import { loadChecklistPage } from "@/lib/checklist-page";
import { managedListTitle } from "@/lib/page-titles-server";
import { getSessionUser } from "@/lib/viewer";

export async function generateMetadata({ params }: { params: Promise<{ registryId: string }> }): Promise<Metadata> {
  const name = await managedListTitle((await params).registryId);
  return { title: name ? `${name} checklist` : "Checklist" };
}

export default async function ChecklistPage({ params }: { params: Promise<{ registryId: string }> }) {
  const { registryId } = await params;
  if (!(await getSessionUser())) redirect("/login");

  // The phone app loads the same data (src/lib/checklist-page.ts). Only baby
  // registries have a checklist.
  const data = await loadChecklistPage(registryId);
  if (!data) notFound();

  return <ChecklistManager data={data} />;
}
