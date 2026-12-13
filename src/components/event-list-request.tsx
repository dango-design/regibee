"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, X } from "lucide-react";
import { toast } from "sonner";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { cancelListRequest, resendListRequest } from "@/lib/actions/events";
import type { PendingListRequest } from "@/lib/events-page-types";

type Action = (eventId: string, requestId: string) => Promise<{ error: string | null }>;

const DEFAULT_ACTIONS: { resend: Action; cancel: Action } = { resend: resendListRequest, cancel: cancelListRequest };

/**
 * Someone the host asked to make a list for the event, who hasn't yet. The
 * "…" menu emails them again or cancels the request, which asks first. The
 * support team's copy and a co-host who can only view get the line alone.
 */
export function EventListRequest({
  eventId,
  request,
  canEdit,
  actions: overrides,
}: {
  eventId: string;
  request: PendingListRequest;
  canEdit: boolean;
  /** For stories. */
  actions?: Partial<typeof DEFAULT_ACTIONS>;
}) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...overrides };
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState("");

  const run = async (action: Action, done: string) => {
    setBusy(true);
    setError("");
    const result = await action(eventId, request.id);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setCancelling(false);
    toast.success(done);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-sm wrap-anywhere text-tertiary">
          Waiting for {request.name} to make their list. We emailed {request.email}.
        </p>
        {canEdit && (
          <RowActionsMenu
            label={`More actions for the request to ${request.name}`}
            disabled={busy}
            actions={[
              { id: "resend", label: "Send again", icon: Mail },
              { id: "cancel", label: "Cancel request", icon: X, destructive: true },
            ]}
            onAction={(id) => {
              setError("");
              if (id === "cancel") setCancelling(true);
              else void run(actions.resend, `Emailed ${request.email} again`);
            }}
          />
        )}
      </div>
      {error && !cancelling && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
      <ConfirmActionDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title="Cancel this request?"
        description={`The link we emailed ${request.name} stops working.`}
        confirmLabel="Cancel request"
        cancelLabel="Keep it"
        working={busy}
        error={error}
        onConfirm={() => void run(actions.cancel, "Request cancelled")}
      />
    </div>
  );
}
