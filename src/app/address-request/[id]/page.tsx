import type { Metadata } from "next";
import { AddressRequestCard } from "@/components/address-request-card";
import { loadAddressRequest } from "@/lib/invite-pages";

export const metadata: Metadata = {
  title: "Address request",
  robots: { index: false, follow: false },
};

// Where the email about a guest's request leads (see askForAddress in
// src/lib/actions/address-requests.ts). Only the list's owner sees who asked
// and can answer, so the link alone shows nothing. The phone app's screen
// loads the same (loadAddressRequest).
export default async function AddressRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { signedIn, request } = await loadAddressRequest(id);
  return <AddressRequestCard id={id} request={request} signedIn={signedIn} />;
}
