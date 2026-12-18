"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import {
  FollowToggle,
  WithdrawRequest,
  useFollow,
  type FollowActions,
  type FollowToggleState,
} from "@/components/follow-button";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { ProfileAvatar } from "@/components/profile-avatar";
import { answerFrom } from "@/lib/action-answer";
import { searchPeople, type SearchResponse, type SearchResult } from "@/lib/actions/follows";
import { PreviewEmailButton, type LoadEmail } from "@/components/email-pane";
import { previewFollowInvite } from "@/lib/actions/email-previews";
import { sendFollowInvite } from "@/lib/actions/follow-invites";
import { looksLikeEmail } from "@/lib/email-address";
import { offerPhotoAsk } from "@/lib/photo-ask";
import { displayName, profilePath } from "@/lib/profile-link";

const MIN_NAME_LENGTH = 3;

type InviteState = { status: "idle" | "sending" | "sent"; error?: string };

// Each result matches the registry cards under the search on the Following
// page: a tinted circle, the name, a line of detail and the action.
const CARD = "rounded-2xl border border-secondary bg-primary p-4 shadow-sm";

function PersonCard({
  person,
  detail,
  error,
  action,
  photoAsk,
  basePath,
}: {
  person: SearchResult;
  detail?: React.ReactNode;
  error?: string;
  action?: React.ReactNode;
  photoAsk?: React.ReactNode;
  basePath: string;
}) {
  const name = displayName(person);
  return (
    <li className={`flex flex-wrap items-center gap-4 ${CARD}`}>
      <span aria-hidden="true">
        <ProfileAvatar
          size="lg"
          name={name}
          photoUrl={person.photoUrl}
          fallbackClassName="bg-brand-solid/10 font-semibold text-brand-tertiary"
        />
      </span>
      <span className="min-w-0 flex-1">
        <Link href={`${basePath}${profilePath(person)}`} className="block break-words font-medium text-primary hover:underline">
          {name}
        </Link>
        {detail && <span className="mt-0.5 block text-sm text-tertiary">{detail}</span>}
        {error && <span className="mt-0.5 block text-sm text-error-primary">{error}</span>}
      </span>
      {action && <span className="shrink-0">{action}</span>}
      {photoAsk}
    </li>
  );
}

const DETAIL: Record<FollowToggleState, string | undefined> = {
  none: undefined,
  pending: "Waiting for approval",
  approved: undefined,
};

function FollowablePerson({
  person,
  state: initialState,
  basePath,
  followActions,
}: {
  person: SearchResult;
  state: FollowToggleState;
  basePath: string;
  followActions?: FollowActions;
}) {
  const name = displayName(person);
  const { state, busy, error, toggle, dialog, photoAsk } = useFollow({
    publicId: person.public_id,
    name,
    state: initialState,
    ...followActions,
  });
  return (
    <PersonCard
      person={person}
      basePath={basePath}
      detail={
        state === "pending" ? (
          <>
            {DETAIL.pending} · <WithdrawRequest name={name} busy={busy} onClick={toggle} />
          </>
        ) : (
          DETAIL[state]
        )
      }
      error={error}
      photoAsk={photoAsk}
      action={
        <>
          <FollowToggle state={state} busy={busy} onClick={toggle} />
          {dialog}
        </>
      }
    />
  );
}

/**
 * Names are searched as you type. Email addresses are looked up only when
 * submitted, and only a whole address matches, so a half-typed one never
 * counts against the hourly lookup limit. When an address finds nobody, the
 * searcher can invite it.
 */
export function PeopleSearch({
  searchAction = searchPeople,
  inviteAction = sendFollowInvite,
  // A stand-in for sending, as in the demo, has no account to draw the email for.
  previewAction = inviteAction === sendFollowInvite ? previewFollowInvite : undefined,
  followActions,
  basePath = "",
}: {
  searchAction?: typeof searchPeople;
  inviteAction?: typeof sendFollowInvite;
  /** Draws the invite email for its preview. Without it, there's no preview. */
  previewAction?: LoadEmail;
  /** Stand-ins for the Follow buttons' server actions. The demo passes them. */
  followActions?: FollowActions;
  /** Put in front of profile links. The demo passes "/demo". */
  basePath?: string;
}) {
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState<(SearchResponse & { query: string }) | null>(null);
  const [searching, setSearching] = useState(false);
  const [invite, setInvite] = useState<InviteState>({ status: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(0);

  const isEmailQuery = query.includes("@");

  const run = async (value: string) => {
    const request = ++latest.current;
    setSearching(true);
    setInvite({ status: "idle" });
    const result = await answerFrom(searchAction(value));
    // Ignore answers to older searches that arrive after newer ones.
    if (request !== latest.current) return;
    setResponse({ ...result, results: result.results ?? [], query: value.trim() });
    setSearching(false);
  };

  const handleChange = (value: string) => {
    setQuery(value);
    if (timer.current) clearTimeout(timer.current);
    latest.current++;
    setSearching(false);
    if (value.includes("@") || value.trim().length < MIN_NAME_LENGTH) {
      setResponse(null);
      return;
    }
    timer.current = setTimeout(() => run(value), 300);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (timer.current) clearTimeout(timer.current);
    if (isEmailQuery ? looksLikeEmail(query) : query.trim().length >= MIN_NAME_LENGTH) {
      run(query);
    }
  };

  const handleInvite = async (email: string) => {
    setInvite({ status: "sending" });
    const result = await answerFrom(inviteAction(email));
    offerPhotoAsk("search-invite", result);
    setInvite(result?.error ? { status: "idle", error: result.error } : { status: "sent" });
  };

  // Nothing shows under the box until someone types.
  const hint = !isEmailQuery
    ? null
    : looksLikeEmail(query)
      ? "Press Enter to look it up."
      : "Type the whole email address.";

  const results = response?.results ?? [];
  const answered = !searching && response !== null && !response.error;
  const showEmpty = answered && results.length === 0;

  return (
    <div className="space-y-3">
      <form onSubmit={handleSubmit} className="space-y-1.5">
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Input
              label="Find people"
              placeholder="Name or email address"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck="false"
              value={query}
              onChange={handleChange}
              aria-describedby={hint ? "people-search-hint" : undefined}
            />
          </div>
          {isEmailQuery && (
            <Button type="submit" variant="outline" disabled={!looksLikeEmail(query) || searching} className="h-10">
              Look up
            </Button>
          )}
        </div>
        {hint && (
          <p id="people-search-hint" className="text-sm text-tertiary">
            {hint}
          </p>
        )}
      </form>

      {response?.error && <p className="text-sm text-error-primary">{response.error}</p>}
      {searching && <p className="text-sm text-tertiary">Searching...</p>}

      {showEmpty && response.kind === "email" && (
        <div className={`space-y-3 ${CARD}`}>
          {invite.status === "sent" ? (
            <>
              <p className="text-sm text-secondary">
                Invite sent to <strong className="break-words">{response.query}</strong>.
              </p>
              <PhotoAskLine spot="search-invite" />
            </>
          ) : (
            <>
              <p className="text-sm text-secondary">
                No one found with <strong className="break-words">{response.query}</strong>. Invite
                them to follow each other? They&apos;ll see your email address.
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button
                  size="sm"
                  onClick={() => handleInvite(response.query)}
                  disabled={invite.status === "sending"}
                >
                  {invite.status === "sending" ? "Sending..." : "Send invite"}
                </Button>
                {previewAction && (
                  <PreviewEmailButton email={previewAction} to={response.query} className="self-auto" />
                )}
              </div>
              {invite.error && <p className="text-sm text-error-primary">{invite.error}</p>}
            </>
          )}
        </div>
      )}

      {!searching && results.length > 0 && (
        <ul aria-label="Search results" className="flex flex-col gap-3">
          {results.map((person) =>
            person.state === "self" ? (
              <PersonCard key={person.public_id} person={person} detail="That's you" basePath={basePath} />
            ) : (
              <FollowablePerson
                key={person.public_id}
                person={person}
                state={person.state}
                basePath={basePath}
                followActions={followActions}
              />
            ),
          )}
        </ul>
      )}

      {/* An email address that finds nobody has its own answer, the invite above. */}
      {answered && response.kind !== "email" && (
        <p className="text-sm text-tertiary">
          {showEmpty ? "No one found." : "Can't find someone?"} They may be hidden from search. Enter their email to invite them, or ask for their profile link.
        </p>
      )}
    </div>
  );
}
