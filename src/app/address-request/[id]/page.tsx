import type { Metadata } from "next";
import { AddressRequestCard, type AddressRequestView } from "@/components/address-request-card";
import { addressFromOwnLists, getAddressRequest, getSavedAddress } from "@/lib/address-requests-server";
import { isUuid } from "@/lib/extension";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = {
  title: "Address request",
  robots: { index: false, follow: false },
};

// Where the email about a guest's request leads (see askForAddress in
// src/lib/actions/address-requests.ts). Only the list's owner sees who asked
// and can answer, so the link alone shows nothing.
export default async function AddressRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  const request = viewer && isUuid(id) ? await getAddressRequest(id, viewer.id) : null;

  let view: AddressRequestView | null = null;
  if (viewer && request) {
    const saved = await getSavedAddress(viewer.id);
    view = {
      id: request.id,
      name: request.name,
      email: request.email,
      status: request.status,
      listTitle: request.list.title,
      address: saved ?? (await addressFromOwnLists(viewer.id)) ?? "",
      saved: Boolean(saved),
    };
  }

  return <AddressRequestCard id={id} request={view} signedIn={Boolean(viewer)} />;
}
