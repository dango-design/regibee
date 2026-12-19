"use client";

// The theme on the Planning tab: its name and colors, a board of pictures and
// links, and an invitation design that suits its name.

import { useState, type FormEvent } from "react";
import { Check, ExternalLink, ImagePlus, Link as LinkIcon, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { scenePicture } from "@/lib/event-scenes";
import { sceneForTheme } from "@/lib/event-plan-scene";
import type { PlanTheme, ThemePicture } from "@/lib/event-planning";
import { Card, SectionTop, newId, usePlan } from "./shared";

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

export function PlanTheme() {
  const { plan, update, askRemove, applyScene, sceneInUse } = usePlan();
  const { theme } = plan;
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const setTheme = (change: (theme: PlanTheme) => PlanTheme) => update((p) => ({ ...p, theme: change(p.theme) }));
  const scene = sceneForTheme(theme.name);

  return (
    <section aria-label="Theme" className="flex flex-col gap-5">
      <SectionTop title="Theme" />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="rounded-2xl border border-secondary bg-primary p-4 sm:p-5">
            {editing ? (
              <ThemeEditor
                theme={theme}
                onSave={(next) => {
                  setTheme(() => next);
                  setEditing(false);
                }}
                onCancel={() => setEditing(false)}
              />
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-2xl font-semibold text-primary">{theme.name || "No theme yet"}</h3>
                  <Button variant="outline" onClick={() => setEditing(true)}>
                    <span className="inline-flex items-center gap-1.5">
                      <Pencil className="size-4" />
                      Edit
                    </span>
                  </Button>
                </div>
                <ThemeColors colors={theme.colors} />
                {theme.note && <p className="text-sm whitespace-pre-line text-secondary">{theme.note}</p>}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold text-primary">Board</h3>
              {!adding && (
                <Button variant="outline" onClick={() => setAdding(true)}>
                  <span className="inline-flex items-center gap-1.5">
                    <ImagePlus className="size-4" />
                    Add a picture or link
                  </span>
                </Button>
              )}
            </div>
            {adding && (
              <PictureForm
                onAdd={(picture) => {
                  setTheme((t) => ({ ...t, pictures: [...t.pictures, picture] }));
                  setAdding(false);
                }}
                onCancel={() => setAdding(false)}
              />
            )}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {theme.pictures.map((picture, i) => (
                <li key={picture.id} className="flex flex-col gap-1.5">
                  <ThemeTile
                    picture={picture}
                    color={theme.colors[i % Math.max(theme.colors.length, 1)] ?? "#e6dccf"}
                    className="aspect-[4/3] w-full rounded-xl border border-secondary"
                  />
                  <div className="flex items-start justify-between gap-1">
                    <p className="min-w-0 text-sm text-secondary">
                      {picture.link ? (
                        <a href={picture.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                          {picture.caption || "Link"}
                          <ExternalLink aria-hidden="true" className="size-3 shrink-0 text-tertiary" />
                        </a>
                      ) : (
                        picture.caption
                      )}
                    </p>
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
            </ul>
            {theme.pictures.length === 0 && !adding && (
              <p className="rounded-xl border border-dashed border-secondary p-6 text-center text-sm text-tertiary">
                Add pictures and links that show the look you want.
              </p>
            )}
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
            ) : (
              <>
                <Button variant="outline" className="self-start" onClick={() => applyScene(scene.id)}>
                  Use on the invitation
                </Button>
                <p className="text-xs text-tertiary">Guests see it right away.</p>
              </>
            )}
          </Card>
        )}
      </div>
    </section>
  );
}

function ThemeEditor({ theme, onSave, onCancel }: { theme: PlanTheme; onSave: (theme: PlanTheme) => void; onCancel: () => void }) {
  const [name, setName] = useState(theme.name);
  const [note, setNote] = useState(theme.note);
  const [colors, setColors] = useState(theme.colors);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({ ...theme, name: name.trim(), note: note.trim(), colors });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Input label="Theme" value={name} onChange={setName} autoFocus />
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-secondary">Colors</span>
        <div className="flex flex-wrap items-center gap-3">
          {colors.map((color, i) => (
            <span key={i} className="inline-flex items-center gap-1">
              <input
                type="color"
                aria-label={`Color ${i + 1}`}
                value={color}
                onChange={(e) => setColors((list) => list.map((c, at) => (at === i ? e.target.value : c)))}
                className="size-9 cursor-pointer rounded-full border border-secondary bg-transparent p-0"
              />
              {/* Not saved until Save, so it doesn't ask first. */}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove color ${i + 1}`}
                className="size-7 text-tertiary"
                onClick={() => setColors((list) => list.filter((_, at) => at !== i))}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </span>
          ))}
          {colors.length < 6 && (
            <Button type="button" variant="outline" onClick={() => setColors((list) => [...list, "#bcd3b5"])}>
              Add a color
            </Button>
          )}
        </div>
      </div>
      <TextArea label="Note" value={note} onChange={setNote} rows={2} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit">Save</Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function PictureForm({ onAdd, onCancel }: { onAdd: (picture: ThemePicture) => void; onCancel: () => void }) {
  const { uploadPicture } = usePlan();
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const address = link.trim();
  const linked = /^https?:\/\/\S+$/i.test(address);
  const ready = (file !== null || linked) && (address === "" || linked);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setError(null);
    let src: string | null = null;
    if (file) {
      setBusy(true);
      const uploaded = await uploadPicture(file);
      setBusy(false);
      if ("error" in uploaded) {
        setError(uploaded.error);
        return;
      }
      src = uploaded.url;
    }
    onAdd({ id: newId(), src, caption: caption.trim(), link: linked ? address : null });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl bg-secondary p-3">
      <label className="flex flex-col gap-1.5 text-sm font-medium text-secondary">
        Picture
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="text-sm font-normal text-secondary file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-primary file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-secondary"
        />
      </label>
      <Input label="Link" type="url" placeholder="https://" value={link} onChange={setLink} hint={address !== "" && !linked ? "Start it with https://" : undefined} />
      <Input label="Caption" value={caption} onChange={setCaption} />
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={!ready || busy}>
          {busy ? "Uploading…" : "Add"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
