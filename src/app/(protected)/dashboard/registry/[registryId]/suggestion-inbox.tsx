"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Lightbulb, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { ReadOnly } from "@/components/read-only";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { answerFrom } from "@/lib/action-answer";
import { acceptOffering, acceptSuggestion, declineSuggestion, deleteSuggestion } from "@/lib/actions/registry";
import { SuggestionActions } from "./suggestion-actions";
import { formatPrice } from "@/lib/money";

export type SuggestionStatus = "pending" | "offering" | "added" | "accepted" | "declined";
type FilterMode = "all" | SuggestionStatus;

export interface Suggestion {
  id: string;
  title: string;
  external_url: string | null;
  price: number | null;
  notes: string | null;
  suggested_by_name: string;
  suggested_by_email: string | null;
  status: SuggestionStatus;
  created_at: string;
}

const FILTERS: { value: FilterMode; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "offering", label: "Offering" },
  { value: "added", label: "Added" },
  { value: "accepted", label: "Accepted" },
  { value: "declined", label: "Declined" },
];

const TAG_STYLES: Record<SuggestionStatus, string> = {
  pending: "border-gray-500 text-primary",
  offering: "border-mint-200 dark:border-mint-800 text-primary",
  added: "bg-brand-solid border-brand-solid text-primary_on-brand",
  accepted: "bg-mint-200 dark:bg-mint-500/20 border-mint-200 dark:border-mint-800 text-primary",
  declined: "bg-blush-200 dark:bg-blush-300/20 border-blush-200 dark:border-blush-700/60 text-primary",
};

const TAG_LABELS: Record<SuggestionStatus, string> = {
  pending: "Pending",
  offering: "Offering to gift",
  added: "Added",
  accepted: "Accepted",
  declined: "Declined",
};

/**
 * What the inbox's buttons do. The owner's page saves through the server
 * actions. The demo (/demo) passes its own, which change its copy in the
 * browser, so both show the same inbox.
 */
export interface SuggestionHandlers {
  add: (suggestion: Suggestion) => Promise<unknown>;
  acceptOffering: (suggestion: Suggestion) => Promise<unknown>;
  decline: (suggestion: Suggestion) => Promise<unknown>;
  remove: (suggestion: Suggestion) => Promise<{ error?: string }>;
}

function deleteDescription(status: SuggestionStatus | undefined): string {
  if (status === "added") return "This can't be undone. The item you added from it stays on your list.";
  if (status === "pending" || status === "offering") return "This can't be undone. To say no, decline it instead.";
  return "This can't be undone.";
}

export function SuggestionInbox({
  suggestions,
  registryId,
  handlers,
  readOnly = false,
}: {
  suggestions: Suggestion[];
  registryId: string;
  handlers?: SuggestionHandlers;
  /** The support team's copy: the filters and Shop work, and nothing else does. */
  readOnly?: boolean;
}) {
  const router = useRouter();
  const form = (suggestion: Suggestion) => {
    const formData = new FormData();
    formData.set("suggestionId", suggestion.id);
    formData.set("registryId", registryId);
    return formData;
  };
  const actions: SuggestionHandlers = handlers ?? {
    add: (s) => acceptSuggestion(form(s)),
    acceptOffering: (s) => acceptOffering(form(s)),
    decline: (s) => declineSuggestion(form(s)),
    remove: async (s) => {
      const result = await deleteSuggestion(form(s));
      if ("error" in result) return { error: result.error };
      router.refresh();
      return {};
    },
  };
  const [filter, setFilter] = useState<FilterMode>("all");
  // Deleting is rare, so it sits in each card's "…" menu and asks first.
  const [toDelete, setToDelete] = useState<Suggestion | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteError(undefined);
    const result = await answerFrom(actions.remove(toDelete));
    setDeleting(false);
    if (result.error) {
      setDeleteError(result.error);
      return;
    }
    setToDelete(null);
  }

  const filtered =
    filter === "all"
      ? suggestions
      : suggestions.filter((s) => s.status === filter);

  const counts: Record<FilterMode, number> = {
    all: suggestions.length,
    pending: suggestions.filter((s) => s.status === "pending").length,
    offering: suggestions.filter((s) => s.status === "offering").length,
    added: suggestions.filter((s) => s.status === "added").length,
    accepted: suggestions.filter((s) => s.status === "accepted").length,
    declined: suggestions.filter((s) => s.status === "declined").length,
  };

  return (
    <>
      <div className="mb-6">
        <h2 className="text-xl font-semibold">Suggestion Inbox</h2>
      </div>

      {suggestions.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Lightbulb className="h-8 w-8 text-tertiary mb-2" />
            <p className="text-tertiary">
              No suggestions yet.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex gap-8 items-start">
          <nav className="hidden md:flex flex-col gap-1 w-40 shrink-0 sticky top-20">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => setFilter(f.value)}
                className={`flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors ${
                  filter === f.value
                    ? "bg-active font-medium text-secondary"
                    : "text-tertiary hover:text-secondary hover:bg-active"
                }`}
              >
                <span>{f.label}</span>
                <span className="text-xs text-tertiary">{counts[f.value]}</span>
              </button>
            ))}
          </nav>

          <div className="flex-1 min-w-0 space-y-3">
            {/* Phones don't have room for the side list, so the filters
                are a row of chips instead. */}
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide md:hidden">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm whitespace-nowrap ring-1 ring-inset transition-colors ${
                    filter === f.value
                      ? "bg-active font-medium text-secondary ring-primary"
                      : "text-tertiary ring-secondary"
                  }`}
                >
                  {f.label}
                  <span className="text-xs text-tertiary">{counts[f.value]}</span>
                </button>
              ))}
            </div>
            {filtered.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <p className="text-tertiary">
                    No {filter} suggestions.
                  </p>
                </CardContent>
              </Card>
            ) : (
              filtered.map((suggestion) => (
                <Card key={suggestion.id} className="py-0">
                  <CardContent className="p-4">
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="flex-1 min-w-0 text-base font-semibold text-secondary max-sm:basis-full">
                          {suggestion.title}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium shrink-0 ${TAG_STYLES[suggestion.status]}`}
                        >
                          {TAG_LABELS[suggestion.status]}
                        </span>
                        <span className="text-xs text-secondary shrink-0">
                          {new Date(suggestion.created_at).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                        <ReadOnly on={readOnly} className="contents">
                        <RowActionsMenu
                          label={`More actions for ${suggestion.title}`}
                          actions={[{ id: "delete", label: "Delete suggestion", icon: Trash2, destructive: true }]}
                          onAction={() => {
                            setDeleteError(undefined);
                            setToDelete(suggestion);
                          }}
                          className="-my-1.5 -mr-2 shrink-0"
                        />
                        </ReadOnly>
                      </div>
                      {suggestion.price && (
                        <p className="text-sm font-semibold text-secondary">
                          {formatPrice(suggestion.price)}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2.5 text-xs text-secondary">
                        <span>Suggested by {suggestion.suggested_by_name}</span>
                        {suggestion.suggested_by_email && (
                          <span className="break-all">{suggestion.suggested_by_email}</span>
                        )}
                      </div>
                      {suggestion.notes && (
                        <p className="text-xs text-secondary whitespace-pre-line">
                          &ldquo;{suggestion.notes}&rdquo;
                        </p>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        {suggestion.external_url ? (
                          <Button variant="outline" size="sm" asChild>
                            <a
                              href={suggestion.external_url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <ExternalLink className="h-4 w-4 shrink-0" />
                                Shop
                              </span>
                            </a>
                          </Button>
                        ) : (
                          <div />
                        )}
                        {(suggestion.status === "pending" || suggestion.status === "offering") && (
                          <ReadOnly on={readOnly}>
                          <SuggestionActions
                            status={suggestion.status}
                            onAdd={() => actions.add(suggestion)}
                            onAcceptOffering={() => actions.acceptOffering(suggestion)}
                            onDecline={() => actions.decline(suggestion)}
                          />
                          </ReadOnly>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      <ConfirmDeleteDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this suggestion?"
        description={deleteDescription(toDelete?.status)}
        phrase={null}
        confirmLabel="Delete"
        working={deleting}
        error={deleteError}
        onConfirm={confirmDelete}
      />
    </>
  );
}
