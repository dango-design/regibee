"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ClipboardList, Crown, Eye, Link2, Loader2, LogOut, Pencil, Send, UserMinus, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/base/input/input";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { PreviewEmailButton, type EventEmailAbout } from "@/components/email-pane";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { RowActionsMenu, type RowAction } from "@/components/row-actions-menu";
import { SelectField } from "@/components/base/select/select-field";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";
import {
  createCoHostLink,
  handOffEvent,
  inviteCoHost,
  removeCoHost,
  revokeCoHostInvite,
  setCoHostRole,
} from "@/lib/actions/events";
import { coHostInviteHtml, coHostInviteSubject } from "@/lib/event-email-templates";
import { isEmail } from "@/lib/events";
import { offerPhotoAsk, type PhotoAsk } from "@/lib/photo-ask";
import {
  CO_HOST_ROLES,
  canEditEvent,
  canLeave,
  canManageHost,
  coHostRoleLabel,
  handOffWarning,
  readCoHostRole,
  roleChanges,
  type CoHostRole,
  type EventHostRole,
} from "@/lib/event-host-roles";

type ActionResult = { error: string | null; photoAsk?: PhotoAsk };

export interface CoHostActions {
  invite: (eventId: string, email: string, role: CoHostRole) => Promise<ActionResult>;
  createLink: (eventId: string, role: CoHostRole) => Promise<ActionResult & { token?: string }>;
  revoke: (eventId: string, inviteId: string) => Promise<ActionResult>;
  remove: (eventId: string, userId: string) => Promise<ActionResult>;
  setRole: (eventId: string, userId: string, role: CoHostRole) => Promise<ActionResult>;
  handOff: (eventId: string, userId: string) => Promise<ActionResult>;
}

const DEFAULT_ACTIONS: CoHostActions = {
  invite: inviteCoHost,
  createLink: createCoHostLink,
  revoke: revokeCoHostInvite,
  remove: removeCoHost,
  setRole: setCoHostRole,
  handOff: handOffEvent,
};

export interface EventCoHostsProps {
  eventId: string;
  hosts: { userId: string; name: string; isOwner: boolean; role?: EventHostRole }[];
  invites: { id: string; email: string | null; expires_at: string; role?: CoHostRole }[];
  viewerId: string;
  /** What the invitation email says, for its preview. Without it, there's no preview. */
  emailAbout?: EventEmailAbout;
  actions?: Partial<CoHostActions>;
  /**
   * The hosts on the invitation's "Hosted by" line, by user id
   * (accountsOnLine in src/lib/shown-hosts.ts). Each says "On the invitation",
   * so it's clear that the others manage the event without guests seeing
   * them as hosts. Null for an event from before the line was a list.
   */
  onInvitation?: ReadonlySet<string> | null;
}

const ROLE_ICONS = { view: Eye, plan: ClipboardList, add_guests: UserPlus, manage_guests: Users, edit: Pencil } satisfies Record<CoHostRole, unknown>;

/** A host's role, for a server from before roles, where every co-host could edit. */
function roleOf(host: { isOwner: boolean; role?: EventHostRole }): EventHostRole {
  return host.isOwner ? "owner" : readCoHostRole(host.role);
}

/**
 * Who hosts the event, what each co-host can do, and inviting more. On the
 * host's event page. Changing a co-host's role, handing them the event,
 * removing them, leaving and taking back an invitation are in each row's
 * "…" menu, so they can't be clicked by accident. Handing off, removing and
 * leaving ask first. The fields for inviting someone stay behind a button,
 * since it's done once or twice per event. A co-host who can't edit sees the
 * hosts and can leave.
 */
export function EventCoHosts({ eventId, hosts, invites, viewerId, emailAbout, actions: overrides, onInvitation = null }: EventCoHostsProps) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...overrides };
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<CoHostRole>("edit");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const inviteHeading = useId();
  const [inviting, setInviting] = useState(false);
  const inviteForm = useRef<HTMLFormElement>(null);
  const inviteButton = useRef<HTMLButtonElement>(null);
  // The keyboard goes to the fields when they open, and back to the button when they close.
  const wasInviting = useRef(false);
  useEffect(() => {
    if (inviting) inviteForm.current?.querySelector<HTMLInputElement>('input[type="email"]')?.focus();
    else if (wasInviting.current) inviteButton.current?.focus();
    wasInviting.current = inviting;
  }, [inviting]);
  const closeInvite = () => {
    setInviting(false);
    setEmail("");
    setError("");
  };
  const viewerHost = hosts.find((h) => h.userId === viewerId);
  const viewerRole: EventHostRole | null = viewerHost ? roleOf(viewerHost) : null;
  const canInvite = canEditEvent(viewerRole);
  // The co-host whose removal (or the viewer's own leaving) waits for a yes.
  const [removing, setRemoving] = useState<{ userId: string; name: string } | null>(null);
  const [removeError, setRemoveError] = useState("");
  // The pending invitation "Cancel invitation" asks about.
  const [cancelling, setCancelling] = useState<string | null>(null);
  const leaving = removing?.userId === viewerId;
  // The co-host the owner is about to hand the event to.
  const [handingTo, setHandingTo] = useState<{ userId: string; name: string } | null>(null);
  const [handOffError, setHandOffError] = useState("");

  const confirmHandOff = async () => {
    if (!handingTo) return;
    setBusy(true);
    setHandOffError("");
    const result = await answerFrom(actions.handOff(eventId, handingTo.userId), MAY_HAVE_SAVED);
    setBusy(false);
    if (result.error) {
      setHandOffError(result.error);
      return;
    }
    toast.success(`${handingTo.name} is the owner now`);
    setHandingTo(null);
    router.refresh();
  };

  const confirmRemove = async () => {
    if (!removing) return;
    setBusy(true);
    setRemoveError("");
    const result = await answerFrom(actions.remove(eventId, removing.userId));
    setBusy(false);
    if (result.error) {
      setRemoveError(result.error);
      return;
    }
    setRemoving(null);
    router.refresh();
  };

  const run = async (work: () => Promise<ActionResult>, success?: string) => {
    setBusy(true);
    setError("");
    const result = await answerFrom(work());
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return false;
    }
    if (success) toast.success(success);
    offerPhotoAsk("co-hosts", result);
    router.refresh();
    return true;
  };

  const invite = async (event: React.FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!isEmail(address)) {
      setError("That email address doesn't look right.");
      return;
    }
    const invited = await run(
      () => answerFrom(actions.invite(eventId, address, role), MAY_HAVE_SAVED),
      `Invited ${address} to co-host`,
    );
    if (invited) closeInvite();
  };

  const copyLink = async () => {
    setBusy(true);
    setError("");
    const result = await answerFrom(actions.createLink(eventId, role));
    setBusy(false);
    if (result.error || !result.token) {
      setError(result.error ?? "The link wasn't made. Try again.");
      return;
    }
    offerPhotoAsk("co-hosts", result);
    const url = `${window.location.origin}/host-invite/${result.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success("Co-host link copied. It works for 14 days.");
    } catch {
      toast.message(`Copy this link: ${url}`);
    }
    router.refresh();
  };

  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-3 p-4">
        <h2 className="font-medium text-primary">Hosts</h2>
        <ul className="flex flex-col gap-1.5">
          {hosts.map((host) => {
            const isViewer = host.userId === viewerId;
            const manage = canManageHost(viewerRole, { isOwner: host.isOwner, isViewer });
            const menu: RowAction[] = manage
              ? [
                  ...roleChanges(readCoHostRole(host.role), host.name).map((change) => ({
                    id: change.role,
                    label: change.label,
                    icon: ROLE_ICONS[change.role],
                  })),
                  { id: "handoff", label: "Make owner", icon: Crown },
                  { id: "remove", label: "Remove co-host", icon: UserMinus, destructive: true },
                ]
              : isViewer && canLeave(viewerRole)
                ? [{ id: "remove", label: "Leave this event", icon: LogOut, destructive: true }]
                : [];
            return (
              <li key={host.userId} className="flex items-center justify-between gap-2 text-sm">
                {/* Wraps rather than cuts off: what they can do comes last. */}
                <span className="min-w-0 break-words text-primary">
                  {host.name}
                  {isViewer ? " (you)" : ""}
                  <span className="text-tertiary"> · {host.isOwner ? "Owner" : coHostRoleLabel(readCoHostRole(host.role))}</span>
                  {onInvitation?.has(host.userId) && (
                    <span className="ml-2 inline-block rounded-full bg-brand-primary px-2 py-0.5 align-middle text-xs font-medium text-brand-secondary">
                      On the invitation
                    </span>
                  )}
                </span>
                <RowActionsMenu
                  label={`More actions for ${isViewer ? "you" : host.name}`}
                  disabled={busy}
                  actions={menu}
                  onAction={(id) => {
                    const change = roleChanges(readCoHostRole(host.role), host.name).find((c) => c.role === id);
                    if (change) {
                      void run(() => actions.setRole(eventId, host.userId, change.role), change.done);
                    } else if (id === "handoff") {
                      setHandOffError("");
                      setHandingTo({ userId: host.userId, name: host.name });
                    } else {
                      setRemoveError("");
                      setRemoving({ userId: host.userId, name: host.name });
                    }
                  }}
                />
              </li>
            );
          })}
          {invites.map((pending) => (
            <li key={pending.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 flex-col text-tertiary">
                <span className="truncate">{pending.email ?? "Shared link"}</span>
                <span className="text-xs">Invited · {coHostRoleLabel(readCoHostRole(pending.role))}</span>
              </span>
              {canInvite && (
                <RowActionsMenu
                  label={`More actions for the invitation${pending.email ? ` to ${pending.email}` : ""}`}
                  disabled={busy}
                  actions={[{ id: "revoke", label: "Cancel invitation", icon: X, destructive: true }]}
                  onAction={() => setCancelling(pending.id)}
                />
              )}
            </li>
          ))}
        </ul>
        {canInvite && !inviting && (
          <Button
            ref={inviteButton}
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => setInviting(true)}
          >
            <span className="inline-flex items-center gap-1.5">
              <UserPlus aria-hidden="true" className="size-4" />
              Invite a co-host
            </span>
          </Button>
        )}
        {canInvite && inviting && (
          // What they can do, then who, then send: the same order as the app.
          <form ref={inviteForm} onSubmit={invite} aria-labelledby={inviteHeading} className="flex flex-col gap-3 border-t border-secondary pt-3">
            <h3 id={inviteHeading} className="text-sm font-medium text-primary">
              Invite a co-host
            </h3>
            <SelectField
              aria-label="What co-hosts you invite can do"
              value={role}
              onChange={(value) => setRole(readCoHostRole(value))}
              options={CO_HOST_ROLES.map(({ value, label, hint }) => ({ value, label, description: hint }))}
            />
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(value) => {
                setEmail(value);
                setError("");
              }}
              placeholder="their@email.com"
              autoComplete="off"
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button type="submit" disabled={busy || !email.trim()}>
                <span className="inline-flex items-center gap-1.5">
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  Send invite
                </span>
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={closeInvite}>
                Cancel
              </Button>
              <button
                type="button"
                onClick={copyLink}
                disabled={busy}
                className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11"
              >
                {copied ? <Check aria-hidden="true" className="size-4" /> : <Link2 aria-hidden="true" className="size-4" />}
                {copied ? "Copied" : "Copy co-host link"}
              </button>
              {emailAbout && (
                <PreviewEmailButton
                  className="self-auto"
                  email={{
                    subject: coHostInviteSubject(emailAbout.hostName, emailAbout.eventTitle),
                    html: coHostInviteHtml({
                      inviterName: emailAbout.hostName,
                      eventTitle: emailAbout.eventTitle,
                      inviteUrl: "https://www.regibee.com/host-invite/…",
                      role,
                    }),
                    from: "Regibee",
                    to: email.trim(),
                  }}
                />
              )}
            </div>
          </form>
        )}
        <PhotoAskLine spot="co-hosts" />
        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}
      </CardContent>
      <ConfirmActionDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={leaving ? "Leave this event?" : `Remove ${removing?.name ?? ""} as a co-host?`}
        description={
          leaving
            ? "You'll stop seeing the event's guest list and RSVPs. The owner can invite you again."
            : "They'll stop seeing the event's guest list and RSVPs. You can invite them again."
        }
        confirmLabel={leaving ? "Leave" : "Remove"}
        working={busy}
        error={removeError}
        onConfirm={confirmRemove}
      />
      <ConfirmActionDialog
        open={cancelling !== null}
        onOpenChange={(open) => !open && setCancelling(null)}
        title="Cancel this invitation?"
        description="The link in it stops working."
        confirmLabel="Cancel invitation"
        cancelLabel="Keep it"
        working={busy}
        error={cancelling ? error : ""}
        onConfirm={async () => {
          if (cancelling && (await run(() => actions.revoke(eventId, cancelling)))) setCancelling(null);
        }}
      />
      <ConfirmActionDialog
        open={handingTo !== null}
        onOpenChange={(open) => !open && setHandingTo(null)}
        title={`Make ${handingTo?.name ?? ""} the owner?`}
        description={handOffWarning(handingTo?.name ?? "")}
        confirmLabel="Make owner"
        destructive={false}
        working={busy}
        error={handOffError}
        onConfirm={confirmHandOff}
      />
    </Card>
  );
}
