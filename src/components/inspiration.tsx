"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Lock, NotebookPen, Play, Plus } from "lucide-react";
import { Link01 } from "@untitledui/icons";
import { AddItemDialog } from "@/components/add-item-dialog";
import { InspirationDialog, type InspirationDialogProps } from "@/components/inspiration-dialog";
import { Button } from "@/components/ui/button";
import { INSPIRATION_INTRO, inspirationName, inspirationSite, isSocialPost, type Inspiration } from "@/lib/inspiration";
import type { SavedList } from "@/lib/saved-items-types";

// The Saved tab's Inspiration view: things to come back to, newest first.
// Often a reel or a TikTok, and often a look rather than a product. "Add to a
// wishlist" opens an empty add item dialog: only the product goes on the
// list, and the video and the note stay here.

export interface InspirationViewProps {
  saves: Inspiration[];
  /** The person's own lists, their wishlists first, as on the For me view. */
  lists: SavedList[];
  /** Shared from a phone (/share): open the save dialog on it. */
  openWithLink?: { url: string; title?: string };
  // Stories pass stand-ins. The page uses the real server actions.
  saveAction?: InspirationDialogProps["saveAction"];
  updateAction?: InspirationDialogProps["updateAction"];
  deleteAction?: InspirationDialogProps["deleteAction"];
}

function SaveCard({ save, addButton, editButton }: { save: Inspiration; addButton: React.ReactNode; editButton: React.ReactNode }) {
  const name = inspirationName(save);
  const site = inspirationSite(save.url);
  const Icon = isSocialPost(save.url) ? Play : save.url ? Link01 : NotebookPen;
  return (
    <li className="flex flex-col rounded-xl border border-secondary bg-primary p-3 shadow-xs">
      <div className="flex gap-3">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-brand-primary">
          <Icon aria-hidden="true" className="size-6 text-brand-tertiary" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 text-sm font-semibold break-words text-primary">
            {save.url ? (
              <a
                href={save.url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-sm outline-focus-ring hover:underline focus-visible:outline-2"
              >
                {name}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              name
            )}
          </h2>
          {site && site !== name && <p className="mt-0.5 truncate text-sm text-tertiary">{site}</p>}
          {save.note && (
            <p className="mt-1 line-clamp-4 text-sm break-words whitespace-pre-line text-secondary">{save.note}</p>
          )}
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-3">
        {addButton}
        {editButton}
      </div>
    </li>
  );
}

export function InspirationView({ saves, lists, openWithLink, saveAction, updateAction, deleteAction }: InspirationViewProps) {
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const [notice, setNotice] = useState("");

  const dialogProps = { saveAction, updateAction, deleteAction };
  const onDone = (text: string) => {
    setNotice(text);
    startRefresh(() => router.refresh());
  };

  const saveButton = (
    <InspirationDialog
      openWithLink={openWithLink}
      {...dialogProps}
      onDone={onDone}
      trigger={
        <Button>
          <span className="inline-flex items-center gap-1.5">
            <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
            Save inspiration
          </span>
        </Button>
      }
    />
  );

  const addButton = (save: Inspiration) => {
    const label = (
      <>
        Add to a wishlist<span className="sr-only">: a product from {inspirationName(save)}</span>
      </>
    );
    const first = lists[0];
    if (!first) {
      return (
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/registry/new">{label}</Link>
        </Button>
      );
    }
    return (
      <AddItemDialog
        registryId={first.id}
        categories={first.categories}
        registryType={first.registryType}
        eventType={first.eventType}
        saveTo={lists.map((list) => ({
          id: list.id,
          title: list.title,
          categories: list.categories,
          registryType: list.registryType,
          eventType: list.eventType,
          look: list.look,
        }))}
        onAdded={(listId) => onDone(`Added to ${lists.find((list) => list.id === listId)?.title ?? "your list"}.`)}
        trigger={
          <Button variant="outline" size="sm">
            {label}
          </Button>
        }
      />
    );
  };

  // ph-no-capture: PostHog's session recordings show this as a blank box. They
  // also stop on this page (src/instrumentation-client.ts); this is a second guard.
  return (
    <div className="ph-no-capture container mx-auto px-4 pt-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="sr-only">Inspiration</h1>
          <p className="flex items-start gap-1.5 text-tertiary">
            <Lock aria-hidden="true" className="mt-1 size-4 shrink-0" />
            {INSPIRATION_INTRO}
          </p>
        </div>
        {saves.length > 0 && <div className="shrink-0">{saveButton}</div>}
      </div>

      <p role="status" className="mt-3 min-h-5 text-sm text-secondary">
        {notice}
      </p>

      {saves.length === 0 ? (
        <div className="mt-3 flex flex-col items-center rounded-2xl border border-secondary px-4 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-brand-primary">
            <Bookmark aria-hidden="true" className="size-6 text-brand-tertiary" />
          </span>
          <h2 className="mt-3 font-semibold text-primary">Nothing saved yet</h2>
          <p className="mt-2 max-w-md text-sm text-secondary">
            Share a reel or a TikTok to the Regibee app, or paste its link here.
          </p>
          <div className="mt-6">{saveButton}</div>
        </div>
      ) : (
        <ul aria-label="Inspiration" className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {saves.map((save) => (
            <SaveCard
              key={save.id}
              save={save}
              addButton={addButton(save)}
              editButton={
                <InspirationDialog
                  save={save}
                  {...dialogProps}
                  onDone={onDone}
                  trigger={
                    <Button variant="ghost" size="sm">
                      Edit<span className="sr-only"> {inspirationName(save)}</span>
                    </Button>
                  }
                />
              }
            />
          ))}
        </ul>
      )}
    </div>
  );
}
