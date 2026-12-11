import type { Metadata } from "next";
import { managedListTitle } from "@/lib/page-titles-server";

// The settings page runs in the browser, which can't set a title, so this
// layout names the list in the tab.
export async function generateMetadata({ params }: { params: Promise<{ registryId: string }> }): Promise<Metadata> {
  const name = await managedListTitle((await params).registryId);
  return { title: name ? `${name} settings` : "List settings" };
}

export default function RegistrySettingsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
