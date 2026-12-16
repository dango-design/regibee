"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ProfileAvatar } from "@/components/profile-avatar";
import { answerFrom } from "@/lib/action-answer";
import { approveFollower, removeFollower } from "@/lib/actions/follows";
import { offerPhotoAsk } from "@/lib/photo-ask";
import type { DashboardFollowRequest } from "@/lib/dashboard-page-types";

/**
 * Follow requests on Home, each with Approve and Decline. Approving or
 * declining refreshes the page, so the request goes away. The rest of the
 * requests, past the few Home shows, are on the Account page.
 */
export function HomeFollowRequests({
  requests,
  total,
  basePath = "",
  photoAskSpot = "home",
}: {
  requests: DashboardFollowRequest[];
  /** Every request waiting, shown or not. */
  total: number;
  basePath?: string;
  /** Where the page shows PhotoAskLine after an approval: outside this card, which may go away. */
  photoAskSpot?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answer = (person: DashboardFollowRequest, approve: boolean) => {
    setBusy(person.publicId);
    setError(null);
    startTransition(async () => {
      const result = approve ? await answerFrom(approveFollower(person.publicId)) : await answerFrom(removeFollower(person.publicId));
      if (result && "error" in result && result.error) setError(result.error);
      // The request goes away, and maybe this card with it, so the page shows it.
      else if (approve) offerPhotoAsk(photoAskSpot, result, person.name);
      router.refresh();
      setBusy(null);
    });
  };

  return (
    <div className="rounded-2xl border border-secondary bg-primary">
      <ul className="divide-y divide-secondary">
        {requests.map((person) => {
          const working = pending && busy === person.publicId;
          return (
            <li key={person.publicId} className="flex flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3.5">
              <ProfileAvatar size="lg" name={person.name} photoUrl={person.photoUrl} />
              <div className="min-w-0 flex-[1_1_12rem]">
                <p className="font-semibold text-primary">{person.name} wants to follow you</p>
                <p className="text-sm text-tertiary">They&apos;ll see the lists you show to followers.</p>
              </div>
              <div className="flex shrink-0 gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
                <Button size="sm" disabled={working} onClick={() => answer(person, true)}>
                  Approve
                </Button>
                <Button size="sm" variant="outline" disabled={working} onClick={() => answer(person, false)}>
                  Decline
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {(total > requests.length || error) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-secondary px-4 py-3 text-sm">
          {error ? <p role="alert" className="text-error-primary">{error}</p> : <span />}
          {total > requests.length && (
            <Link href={`${basePath}/dashboard/account#follow-requests`} className="font-semibold text-brand-tertiary hover:underline">
              See all {total} requests
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
