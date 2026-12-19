import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LinkCodeInAddress } from "@/components/link-code-in-address";
import { ListManageView } from "@/components/list-manage-view";
import { findSharedLink } from "@/lib/shared-link";
import { getSessionUser } from "@/lib/viewer";
import { loadListPage } from "@/lib/list-page";
import { openGuestPage } from "@/lib/open-guest-page";
import { managedListTitle } from "@/lib/page-titles-server";

export async function generateMetadata({ params }: { params: Promise<{ registryId: string }> }): Promise<Metadata> {
  return { title: (await managedListTitle((await params).registryId)) ?? "Gift list" };
}

export default async function RegistryManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ registryId: string }>;
  searchParams: Promise<{ highlight?: string; tab?: string; add?: string; url?: string; title?: string; link?: string }>;
}) {
  const { registryId } = await params;
  const { highlight, tab, add, url: addUrl, title: addTitle, link } = await searchParams;
  // A product shared from a phone (/share): open the add item dialog on it.
  const sharedLink = add ? findSharedLink({ url: addUrl, title: addTitle }) : null;

  if (!(await getSessionUser())) {
    redirect("/login");
  }

  // The phone app loads the same data (src/lib/list-page.ts).
  const data = await loadListPage(registryId);
  if (!data) {
    return openGuestPage(registryId, link);
  }

  // The support team's page for a list shows the same view, read only.
  return (
    <>
      <LinkCodeInAddress slug={data.registry.slug} />
      <ListManageView data={data} highlight={highlight} tab={tab} sharedLink={sharedLink} />
    </>
  );
}
