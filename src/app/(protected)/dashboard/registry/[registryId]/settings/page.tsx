import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { RegistrySettingsView } from "@/components/registry-settings-view";
import { managedListTitle } from "@/lib/page-titles-server";
import { loadRegistrySettingsPage } from "@/lib/registry-settings-page";
import { getSessionUser } from "@/lib/viewer";

export async function generateMetadata({ params }: { params: Promise<{ registryId: string }> }): Promise<Metadata> {
  const name = await managedListTitle((await params).registryId);
  return { title: name ? `${name} settings` : "List settings" };
}

// The support team's page for a list's settings shows the same view, read only.
export default async function RegistrySettingsPage({ params }: { params: Promise<{ registryId: string }> }) {
  const { registryId } = await params;
  if (!(await getSessionUser())) redirect("/login");

  const data = await loadRegistrySettingsPage(registryId);
  if (!data) notFound();

  return <RegistrySettingsView registryId={registryId} data={data} />;
}
