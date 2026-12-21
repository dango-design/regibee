"use client";

// The theme on the Planning tab: its name and colors, a board of pictures and
// links, and an invitation design that suits its name.

import { useRef, useState } from "react";
import { Check, ExternalLink, ImagePlus, Link as LinkIcon, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { scenePicture } from "@/lib/event-scenes";
import { sceneForTheme } from "@/lib/event-plan-scene";
import type { PlanTheme, ThemePicture } from "@/lib/event-planning";
import { cx } from "@/lib/utils/cx";
import { ChipPopover, LineField, NoteField, QuickAdd } from "./controls";
import { Card, newId, usePlan } from "./shared";

/** The theme's colors as a row of dots. */
export function ThemeColors({ colors, size = "size-7" }: { colors: string[]; size?: string }) {
  if (colors.length === 0) return null;
  return (
    <span className="flex gap-1.5" aria-label="Theme colors" role="img">
      {colors.map((color, i) => (
        <span key={`${color}-${i}`} className={`${size} rounded-full border border-secondary`} style={{ backgroundColor: color }} />
      ))}
    </span>
  );
}

/** A picture on the board, or a block in one of the theme's colors for a link with no picture. */
export function ThemeTile({ picture, color, className }: { picture: ThemePicture; color: string; className?: string }) {
  return picture.src ? (
    // eslint-disable-next-line @next/next/no-img-element -- a picture a host uploaded, or a scene's own file
    <img src={picture.src} alt={picture.caption} className={`object-cover ${className ?? ""}`} />
  ) : (
    <span className={`flex items-center justify-center ${className ?? ""}`} style={{ backgroundColor: color }}>
      <LinkIcon aria-hidden="true" className="size-5 text-gray-900/60" />
    </span>
  );
}

/** The most pictures and links a board takes (PLAN_ROW_LIMITS.picture). */
const MOST_PICTURES = 40;

export function PlanTheme() {
  const { plan, update, askRemove, applyScene, sceneInUse, uploadPicture, canEdit } = usePlan();
  const { theme } = plan;
  const [uploading, setUploading] = useState(0);
  const [over, setOver] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const setTheme = (change: (theme: PlanTheme) => PlanTheme) => update((p) => ({ ...p, theme: change(p.theme) }));
  const addPicture = (picture: Omit<ThemePicture, "id">) => setTheme((t) => ({ ...t, pictures: [...t.pictures, { id: newId(), ...picture }] }));
  const setPicture = (id: string, change: Partial<ThemePicture>) =>
    setTheme((t) => ({ ...t, pictures: t.pictures.map((picture) => (picture.id === id ? { ...picture, ...change } : picture)) }));
  const scene = sceneForTheme(theme.name);

  const upload = async (picked: File[]) => {
    const room = MOST_PICTURES - theme.pictures.length;
    const pictures = picked.filter((file) => file.type.startsWith("image/")).slice(0, Math.max(room, 0));
    if (picked.length > 0 && room <= 0) toast.error(`A board can have up to ${MOST_PICTURES} pictures and links.`);
    if (pictures.length === 0) return;
    setUploading((n) => n + pictures.length);
    await Promise.all(
      pictures.map(async (file) => {
        const uploaded = await uploadPicture(file);
        setUploading((n) => n - 1);
        if ("error" in uploaded) toast.error(uploaded.error);
        else addPicture({ src: uploaded.url, caption: "", link: null });
      }),
    );
  };

  return (
    <section aria-label="Theme" className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-3">
          <LineField
            label="Theme"
            value={theme.name}
            onSave={(name) => setTheme((t) => ({ ...t, name }))}
            placeholder="Name your theme"
            maxLength={80}
            className="font-display text-2xl font-semibold"
          />
          <div role="group" aria-label="Colors" className="flex flex-wrap items-center gap-2">
            {theme.colors.map((color, i) => (
              <ChipPopover
                key={i}
                label={`Color ${i + 1}: ${color}. Change`}
                width="w-44"
                className="size-9 cursor-pointer rounded-full border border-secondary outline-focus-ring transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:size-11"
                face={<span aria-hidden="true" className="block size-full rounded-full" style={{ backgroundColor: color }} />}
              >
                {(close) => (
                  <div className="flex items-center justify-between gap-2 p-2">
                    <input
                      type="color"
                      aria-label={`Color ${i + 1}`}
                      value={color}
                      onChange={(e) => setTheme((t) => ({ ...t, colors: t.colors.map((c, at) => (at === i ? e.target.value : c)) }))}
                      className="h-9 w-16 cursor-pointer rounded-md border border-secondary bg-transparent p-0.5"
                    />
                    <Button
                      variant="ghost"
                      onClick={() => {
                        close();
                        askRemove({
                          title: "Remove this color?",
                          description: "It comes off the theme.",
                          onConfirm: () => setTheme((t) => ({ ...t, colors: t.colors.filter((_, at) => at !== i) })),
                        });
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                )}
              </ChipPopover>
            ))}
            {theme.colors.length < 6 && (
              <label
                title="Add a color"
                className="relative flex size-9 cursor-pointer items-center justify-center rounded-full border border-dashed border-primary text-fg-quaternary outline-focus-ring hover:border-brand hover:text-brand-secondary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 max-sm:size-11"
              >
                <Plus aria-hidden="true" className="size-4" />
                <NewColor onAdd={(color) => setTheme((t) => ({ ...t, colors: [...t.colors, color].slice(0, 6) }))} />
              </label>
            )}
          </div>
          <NoteField
            label="About the theme"
            value={theme.note}
            onSave={(note) => setTheme((t) => ({ ...t, note }))}
            placeholder="What you're picturing"
            maxLength={1000}
            className="text-secondary"
          />
        </div>

        <div
          className="flex flex-col gap-3"
          onDragOver={(e) => {
            if (!canEdit || !e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
          onDrop={(e) => {
            if (!canEdit) return;
            e.preventDefault();
            setOver(false);
            void upload([...e.dataTransfer.files]);
          }}
        >
          <h3 className="font-semibold text-primary">Board</h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {theme.pictures.map((picture, i) => (
              <li key={picture.id} className="group relative flex flex-col gap-1">
                <ThemeTile
                  picture={picture}
                  color={theme.colors[i % Math.max(theme.colors.length, 1)] ?? "#e6dccf"}
                  className="aspect-[4/3] w-full rounded-xl border border-secondary"
                />
                <div className="flex items-center gap-1">
                  <LineField
                    label="Caption"
                    value={picture.caption}
                    onSave={(caption) => setPicture(picture.id, { caption })}
                    placeholder="Add a caption"
                    maxLength={120}
                    className="min-w-0 flex-1 truncate text-md text-secondary sm:text-sm"
                  />
                  {picture.link && (
                    <a
                      href={picture.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${picture.caption || "this link"}`}
                      className="flex size-8 shrink-0 items-center justify-center rounded-full text-fg-quaternary hover:bg-secondary hover:text-secondary max-sm:size-11"
                    >
                      <ExternalLink aria-hidden="true" className="size-4" />
                    </a>
                  )}
                  <RowActionsMenu
                    label={`More actions for ${picture.caption || "this picture"}`}
                    actions={[{ id: "remove", label: "Remove", icon: Trash2, destructive: true }]}
                    onAction={() =>
                      askRemove({
                        title: `Remove "${picture.caption || "this picture"}"?`,
                        description: "It comes off the board.",
                        onConfirm: () => setTheme((t) => ({ ...t, pictures: t.pictures.filter((p) => p.id !== picture.id) })),
                      })
                    }
                  />
                </div>
              </li>
            ))}
            {Array.from({ length: uploading }, (_, i) => (
              <li key={`uploading-${i}`} role="status" aria-label="Uploading a picture" className="aspect-[4/3] animate-pulse rounded-xl bg-tertiary" />
            ))}
            <li>
              <button
                type="button"
                onClick={() => files.current?.click()}
                className={cx(
                  "flex aspect-[4/3] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed text-sm font-medium outline-focus-ring transition-colors hover:border-brand hover:text-brand-secondary focus-visible:outline-2 focus-visible:outline-offset-2",
                  over ? "border-brand bg-brand-primary text-brand-secondary" : "border-primary text-tertiary",
                )}
              >
                <ImagePlus aria-hidden="true" className="size-5" />
                Add pictures
              </button>
              <input
                ref={files}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  void upload([...(e.target.files ?? [])]);
                  e.target.value = "";
                }}
              />
            </li>
          </ul>
          <div className="rounded-xl border border-secondary bg-primary">
            <QuickAdd
              label="Add a link"
              hint="Paste a link"
              onAdd={(text) => {
                const found = text.match(/(?:https?:\/\/|www\.)\S+/i)?.[0] ?? (/^\S+\.\S{2,}$/.test(text) ? text : null);
                if (!found) return void toast.error("Paste a link that starts with https://");
                const link = /^https?:/i.test(found) ? found : `https://${found}`;
                const caption = text.replace(found, "").trim();
                addPicture({ src: null, caption: caption || siteName(link), link });
              }}
            />
          </div>
        </div>
      </div>

      {scene && (
        <Card title="Invitation to match">
          {/* eslint-disable-next-line @next/next/no-img-element -- a scene's own file */}
          <img src={scenePicture(scene.id, "small")} alt="" className="aspect-[4/3] w-full rounded-xl border border-secondary object-cover" />
          <p className="text-sm text-secondary">{scene.label}</p>
          {sceneInUse === scene.id ? (
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-secondary">
              <Check aria-hidden="true" className="size-4" />
              On the invitation
            </p>
          ) : applyScene ? (
            <>
              <Button variant="outline" className="self-start" onClick={() => applyScene(scene.id)}>
                Use on the invitation
              </Button>
              <p className="text-xs text-tertiary">Guests see it right away.</p>
            </>
          ) : null}
        </Card>
      )}
    </section>
  );
}

/** "etsy.com" for a link, as its caption until a host writes one. */
function siteName(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return "Link";
  }
}

/** The browser's own color picker. Dragging in it passes through many colors, so only the one it's left on is added. */
function NewColor({ onAdd }: { onAdd: (color: string) => void }) {
  const picked = useRef<string | null>(null);
  return (
    <input
      type="color"
      aria-label="Add a color"
      defaultValue="#bcd3b5"
      onChange={(e) => {
        picked.current = e.target.value;
      }}
      onBlur={() => {
        if (picked.current) onAdd(picked.current);
        picked.current = null;
      }}
      className="absolute inset-0 size-full cursor-pointer rounded-full opacity-0"
    />
  );
}
