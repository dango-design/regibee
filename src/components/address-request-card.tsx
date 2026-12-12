"use client";

import { useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { TextArea } from "@/components/base/textarea/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { declineAddressRequest, sendAddress } from "@/lib/actions/address-requests";
import { MAX_ADDRESS_LENGTH, addressRequestPath, cleanAddress, type AddressRequestStatus } from "@/lib/address-requests";

/** What a list's owner needs to answer a request for their address. */
export interface AddressRequestView {
  id: string;
  name: string;
  email: string;
  status: AddressRequestStatus;
  listTitle: string;
  /** Fills in the address: the one saved on the account, or on another of their lists. */
  address: string;
  /** `address` is already saved on the account. */
  saved: boolean;
}

/**
 * Where the email about a request leads. The owner sends their address to the
 * guest who asked, or keeps it to themselves.
 */
export function AddressRequestCard({
  id,
  request,
  signedIn,
  sendAction = sendAddress,
  declineAction = declineAddressRequest,
}: {
  id: string;
  /** Null when signed out, or when the request isn't for this account. */
  request: AddressRequestView | null;
  signedIn: boolean;
  sendAction?: typeof sendAddress;
  declineAction?: typeof declineAddressRequest;
}) {
  const [status, setStatus] = useState(request?.status ?? "open");
  const [address, setAddress] = useState(request?.address ?? "");
  // With an address saved already, a different one may be just for this gift.
  const [save, setSave] = useState(!request?.saved);
  const [busy, setBusy] = useState<"send" | "decline" | null>(null);
  const [error, setError] = useState("");

  const run = async (kind: "send" | "decline") => {
    if (!request || busy) return;
    setBusy(kind);
    setError("");
    // Nothing to save when the saved address goes as it is.
    const saving = save && !(request.saved && cleanAddress(address) === request.address);
    const result = kind === "send" ? await sendAction(id, { address, save: saving }) : await declineAction(id);
    setBusy(null);
    if (result.error) setError(result.error);
    else setStatus(kind === "send" ? "sent" : "declined");
  };

  let title: string;
  let body: React.ReactNode;
  let content: React.ReactNode;

  if (!request) {
    const returnTo = encodeURIComponent(addressRequestPath(id));
    title = signedIn ? "This request isn't here" : "Someone asked for your address";
    body = signedIn
      ? "It may be for another account, or its list was deleted."
      : "Sign in to see who, and to answer.";
    content = (
      <div className="flex justify-center">
        <Button asChild>
          <Link href={signedIn ? "/dashboard" : `/login?redirect=${returnTo}`}>{signedIn ? "Go to Home" : "Sign in"}</Link>
        </Button>
      </div>
    );
  } else if (status === "sent") {
    title = "Address sent";
    body = (
      <>
        {request.name} has it, at <span className="break-all">{request.email}</span>.
      </>
    );
    content = (
      <div className="flex justify-center">
        <Button asChild>
          <Link href="/dashboard">Done</Link>
        </Button>
      </div>
    );
  } else {
    const declined = status === "declined";
    title = declined ? "Address not sent" : `${request.name} asked where to send you a gift`;
    body = declined ? (
      <>{request.name} won&apos;t be told. If you change your mind, you can still send it.</>
    ) : (
      <>From {request.listTitle}</>
    );
    content = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run("send");
        }}
        className="space-y-4"
      >
        <div className="rounded-lg border border-secondary bg-secondary/60 px-3.5 py-2.5 text-sm text-secondary">
          Your address goes only to{" "}
          <span className="break-all font-semibold text-primary">{request.email}</span>. Check that you know them first.
        </div>
        <TextArea
          label="Your address"
          name="address"
          placeholder={"Remi & Max Porter\n123 Main Street, Apt 4B\nNew York, NY 10001"}
          rows={4}
          value={address}
          onChange={setAddress}
          maxLength={MAX_ADDRESS_LENGTH}
          isRequired
        />
        {!(request.saved && cleanAddress(address) === request.address) && (
          <Checkbox isSelected={save} onChange={setSave} label="Save it to my account for next time" />
        )}
        {error && <p className="text-sm text-error-primary">{error}</p>}
        <div className="grid gap-2">
          <Button type="submit" className="w-full" disabled={busy !== null || !address.trim()}>
            {busy === "send" ? "Sending..." : "Send address"}
          </Button>
          {!declined && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={busy !== null}
              onClick={() => void run("decline")}
            >
              Don&apos;t send
            </Button>
          )}
        </div>
      </form>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <Link href={signedIn ? "/dashboard" : "/"} className="mx-auto mb-4 flex items-center gap-2 font-semibold">
            <Logo size="lg" />
          </Link>
          <CardTitle className="break-words text-2xl">
            <h1>{title}</h1>
          </CardTitle>
          <CardDescription className="break-words">{body}</CardDescription>
        </CardHeader>
        <CardContent>{content}</CardContent>
      </Card>
    </div>
  );
}
