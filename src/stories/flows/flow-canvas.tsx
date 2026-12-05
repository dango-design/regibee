// A canvas that draws one saved flow as a row of real stories, left to right.
// Click a screen to see the other ways out of it, below it. Follow one of
// them to make it the flow from there on. Drag a screen by its title bar to
// move it, or drag a story from the list on the left into the row to add it.
//
// Each screen is the story's picture from Story screenshots, as accepted on
// main (story-screenshots/baselines, read from GitHub, since the repository is
// public). A story with no picture, because it takes no snapshot, loads live
// in an iframe instead, one at a time: each iframe starts all of Storybook's
// preview, which is slow while Storybook runs locally. "Open story" shows any
// screen as the code is now.
//
// The layout and the flow you've changed are kept in this browser only.
// "Copy flow" gives the steps to paste into flows.ts.

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, Copy, ExternalLink, Mail, Minus, MousePointerClick, Plus, RotateCcw } from "lucide-react";
import type { FlowEdge, SavedFlow } from "./flow-edges";
import { edgeBetween, extendPath, type FlowGraph } from "./flow-graph";

const W = 240;
const HEADER_H = 40;
const THUMB_H = 180;
const H = HEADER_H + THUMB_H;
/** The width and height each story renders at, before it's scaled into its card. */
const FRAME_W = 1200;
const FRAME_H = FRAME_W * (THUMB_H / W);
const GAP_X = 180;
const PAD = 48;
const BRANCH_DROP = 150;

type Point = { x: number; y: number };
type Placed = Point & { id: string; role: "path" | "branch"; parent?: string };
type Saved = { path: string[]; positions: Record<string, Point> };

function load(key: string): Saved | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

function store(key: string, value: Saved | null) {
  try {
    if (value) window.localStorage.setItem(key, JSON.stringify(value));
    else window.localStorage.removeItem(key);
  } catch {
    // Storage can be blocked. The canvas still works for this visit.
  }
}

function KindIcon({ kind }: { kind?: FlowEdge["kind"] }) {
  const Icon = kind === "email" ? Mail : kind === "later" ? Clock : MousePointerClick;
  return <Icon aria-hidden className="size-3 shrink-0" />;
}

const PICTURES = "https://raw.githubusercontent.com/dango-design/regibee/main/story-screenshots/baselines";

// Live stories load one after another, so the first ones show sooner.
let queue: Promise<void> = Promise.resolve();

/**
 * Stops a live story from taking the keyboard focus. A story's play function
 * can focus a field inside its iframe, and that moves this page's focus into
 * the iframe. When the canvas then removes the iframe, such as on switching
 * flows, React tries to give focus back to that field. The field no longer has
 * a window, Storybook's test tools throw, and the canvas stops responding.
 * A live story is only a picture here, so nothing in it needs focus.
 */
function keepFocusOut(frame: HTMLIFrameElement) {
  const win = frame.contentWindow as (Window & typeof globalThis) | null;
  if (!win) return;
  win.HTMLElement.prototype.focus = () => {};
  win.SVGElement.prototype.focus = () => {};
  // The play function may have run before the iframe finished loading.
  if (document.activeElement === frame) frame.blur();
}

/** The story's picture, or the story itself, loaded live, when it has none. */
function Thumbnail({ id, name }: { id: string; name: string }) {
  const [live, setLive] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  const done = useRef<() => void>(() => {});

  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    queue = queue.then(
      () =>
        new Promise<void>((resolve) => {
          if (cancelled) return resolve();
          done.current = resolve;
          setSrc(`iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
          // A story that never finishes loading doesn't hold up the rest.
          setTimeout(resolve, 15000);
        }),
    );
    return () => {
      cancelled = true;
      done.current();
    };
  }, [live, id]);

  if (!live) {
    return (
      // A plain img: the picture comes from GitHub, not from Storybook's own files.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`${PICTURES}/${id}.png`}
        alt=""
        loading="lazy"
        draggable={false}
        onError={() => setLive(true)}
        className="pointer-events-none h-full w-full object-cover object-top"
      />
    );
  }
  return (
    <>
      {src ? (
        <iframe
          title={name}
          src={src}
          tabIndex={-1}
          onLoad={(e) => {
            keepFocusOut(e.currentTarget);
            done.current();
          }}
          className="pointer-events-none origin-top-left border-0"
          style={{ width: FRAME_W, height: FRAME_H, transform: `scale(${W / FRAME_W})` }}
        />
      ) : (
        <p className="p-3 text-xs text-tertiary">Loading the story…</p>
      )}
      <span className="absolute right-1.5 bottom-1.5 rounded bg-primary px-1.5 py-0.5 text-[10px] text-tertiary shadow-xs">Live</span>
    </>
  );
}

/** Where an edge leaves one card and enters another, and its curve. */
function geometry(a: Point, b: Point) {
  let from: Point, to: Point, c1: Point, c2: Point;
  if (b.x >= a.x + W) {
    from = { x: a.x + W, y: a.y + H / 2 };
    to = { x: b.x, y: b.y + H / 2 };
    const dx = Math.max(40, (to.x - from.x) / 2);
    c1 = { x: from.x + dx, y: from.y };
    c2 = { x: to.x - dx, y: to.y };
  } else if (b.y >= a.y + H) {
    from = { x: a.x + W / 2, y: a.y + H };
    to = { x: b.x + W / 2, y: b.y };
    const dy = Math.max(40, (to.y - from.y) / 2);
    c1 = { x: from.x, y: from.y + dy };
    c2 = { x: to.x, y: to.y - dy };
  } else if (b.x + W <= a.x) {
    // Back to an earlier screen: loop under the row.
    from = { x: a.x + W / 2, y: a.y + H };
    to = { x: b.x + W / 2, y: b.y + H };
    const drop = 70;
    c1 = { x: from.x, y: from.y + drop };
    c2 = { x: to.x, y: to.y + drop };
  } else {
    from = { x: a.x + W / 2, y: a.y };
    to = { x: b.x + W / 2, y: b.y + H };
    c1 = { x: from.x, y: from.y - 40 };
    c2 = { x: to.x, y: to.y + 40 };
  }
  // The curve's midpoint, for the label.
  const mid = {
    x: (from.x + 3 * c1.x + 3 * c2.x + to.x) / 8,
    y: (from.y + 3 * c1.y + 3 * c2.y + to.y) / 8,
  };
  const d = `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`;
  return { d, mid };
}

export function FlowCanvas({ graph, flows }: { graph: FlowGraph; flows: SavedFlow[] }) {
  const [flowId, setFlowId] = useState(flows[0]?.id);
  const flow = flows.find((f) => f.id === flowId) ?? flows[0];
  const key = `regibee-flow:${flow.id}`;
  const [path, setPath] = useState<string[]>(flow.steps);
  const [positions, setPositions] = useState<Record<string, Point>>({});
  const [open, setOpen] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.8);
  const [copied, setCopied] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; start: Point; origin: Point; moved: boolean } | null>(null);
  const restored = useRef<string | null>(null);

  // Comes back to the flow as this browser left it.
  useEffect(() => {
    const saved = load(key);
    setPath(saved?.path.filter((id) => graph.nodes.has(id)) ?? flow.steps);
    setPositions(saved?.positions ?? {});
    setOpen([]);
    setSelected(null);
    restored.current = key;
  }, [key, flow.steps, graph]);

  useEffect(() => {
    if (restored.current !== key) return;
    const changed = Object.keys(positions).length > 0 || path.join() !== flow.steps.join();
    store(key, changed ? { path, positions } : null);
  }, [key, path, positions, flow.steps]);

  const placed = useMemo(() => {
    const out = new Map<string, Placed>();
    path.forEach((id, i) => {
      out.set(id, { id, role: "path", ...(positions[id] ?? { x: PAD + i * (W + GAP_X), y: PAD }) });
    });
    for (const parent of open) {
      const p = out.get(parent);
      if (!p) break;
      const targets = (graph.nodes.get(parent)?.next ?? []).filter((e) => graph.nodes.has(e.to) && !out.has(e.to));
      targets.forEach((e, k) => {
        const spread = (k - (targets.length - 1) / 2) * (W + 48);
        out.set(e.to, {
          id: e.to,
          role: "branch",
          parent,
          ...(positions[e.to] ?? { x: Math.max(PAD, p.x + spread), y: p.y + H + BRANCH_DROP }),
        });
      });
    }
    return out;
  }, [path, open, positions, graph]);

  const edges = useMemo(() => {
    const out: { key: string; from: Placed; to: Placed; edge: FlowEdge | null; main: boolean }[] = [];
    for (let i = 0; i < path.length - 1; i++) {
      const a = placed.get(path[i])!;
      const b = placed.get(path[i + 1])!;
      out.push({ key: `${a.id}>${b.id}`, from: a, to: b, edge: edgeBetween(graph, a.id, b.id) ?? null, main: true });
    }
    for (const parent of open) {
      const a = placed.get(parent);
      if (!a) continue;
      for (const edge of graph.nodes.get(parent)?.next ?? []) {
        const b = placed.get(edge.to);
        const onPath = path.indexOf(parent) >= 0 && path[path.indexOf(parent) + 1] === edge.to;
        if (b && !onPath) out.push({ key: `${a.id}>${b.id}`, from: a, to: b, edge, main: false });
      }
    }
    return out;
  }, [path, open, placed, graph]);

  const size = useMemo(() => {
    let w = 0;
    let h = 0;
    for (const p of placed.values()) {
      w = Math.max(w, p.x + W);
      h = Math.max(h, p.y + H);
    }
    return { w: w + PAD * 2, h: h + PAD * 3 };
  }, [placed]);

  const select = (id: string) => {
    const spot = placed.get(id);
    if (path.includes(id)) setOpen([id]);
    else if (spot?.role === "branch" && spot.parent) setOpen((o) => [...o.slice(0, o.indexOf(spot.parent!) + 1), id]);
    else setOpen([]);
    setSelected(id);
  };

  /** Makes the flow go from `from` to `to`, then on along the first way out of each screen. */
  const follow = (from: string, to: string) => {
    let base: string[];
    const i = path.indexOf(from);
    if (i >= 0) base = path.slice(0, i + 1);
    else if (open.includes(from)) {
      const root = path.indexOf(open[0]);
      base = [...path.slice(0, root + 1), ...open.slice(1, open.indexOf(from) + 1)];
    } else base = [...path, from];
    setPath(extendPath(graph, base, to));
    setOpen([to]);
    setSelected(to);
  };

  const onPointerDown = (e: React.PointerEvent, id: string) => {
    const spot = placed.get(id)!;
    drag.current = { id, start: { x: e.clientX, y: e.clientY }, origin: { x: spot.x, y: spot.y }, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.start.x) / zoom;
    const dy = (e.clientY - d.start.y) / zoom;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    setPositions((p) => ({ ...p, [d.id]: { x: Math.max(0, d.origin.x + dx), y: Math.max(0, d.origin.y + dy) } }));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) select(d.id);
  };

  // A story dropped from the list goes into the row where it lands.
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/x-story-id");
    if (!id || !graph.nodes.has(id) || !scroller.current) return;
    const box = scroller.current.getBoundingClientRect();
    const x = (e.clientX - box.left + scroller.current.scrollLeft) / zoom;
    const rest = path.filter((p) => p !== id);
    const index = rest.filter((p) => (placed.get(p)?.x ?? 0) + W / 2 < x).length;
    setPositions(({ [id]: _dropped, ...others }) => others);
    setPath([...rest.slice(0, index), id, ...rest.slice(index)]);
    setOpen([id]);
    setSelected(id);
  };

  const copyFlow = async () => {
    const text = JSON.stringify({ id: flow.id, title: flow.title, who: flow.who, steps: path }, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copied. Paste it into flows.ts.");
    } catch {
      setCopied("Couldn't copy here. Open the story in its own tab and try again.");
    }
  };

  const reset = () => {
    setPath(flow.steps);
    setPositions({});
    setOpen([]);
    setSelected(null);
    setCopied(null);
  };

  const node = selected ? graph.nodes.get(selected) : undefined;
  const files = useMemo(() => {
    const byFile = new Map<string, string[]>();
    for (const n of graph.nodes.values()) {
      if (n.next.length === 0 && !graph.into.has(n.id)) continue;
      byFile.set(n.file, [...(byFile.get(n.file) ?? []), n.id]);
    }
    return [...byFile.entries()];
  }, [graph]);

  return (
    <div className="flex h-screen flex-col bg-primary text-primary">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-secondary px-4 py-3">
        <div className="min-w-0">
          <h1 className="text-md font-semibold">{flow.title}</h1>
          <p className="text-xs text-tertiary">
            {flow.who}. Click a screen to see where else it leads. Drag a story from the list into the row to add it.
          </p>
        </div>
        {flows.length > 1 && (
          <div className="order-last flex basis-full flex-wrap gap-1" role="group" aria-label="Saved flows">
            {flows.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFlowId(f.id)}
                aria-pressed={f.id === flow.id}
                className="rounded-md border border-secondary px-2 py-1 text-xs aria-pressed:bg-active"
              >
                {f.title}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex items-center gap-2 text-xs">
          {copied && <span className="text-tertiary">{copied}</span>}
          <button type="button" onClick={copyFlow} className="inline-flex items-center gap-1 rounded-md border border-secondary px-2 py-1">
            <Copy aria-hidden className="size-3.5" /> Copy flow
          </button>
          <button type="button" onClick={reset} className="inline-flex items-center gap-1 rounded-md border border-secondary px-2 py-1">
            <RotateCcw aria-hidden className="size-3.5" /> Reset
          </button>
          <div className="flex items-center rounded-md border border-secondary">
            <button type="button" aria-label="Zoom out" className="px-1.5 py-1" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))}>
              <Minus aria-hidden className="size-3.5" />
            </button>
            <span className="w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Zoom in" className="px-1.5 py-1" onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(2)))}>
              <Plus aria-hidden className="size-3.5" />
            </button>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav aria-label="Stories with links" className="w-56 shrink-0 overflow-y-auto border-r border-secondary p-3 text-xs">
          {files.map(([file, ids]) => (
            <section key={file} className="mb-4">
              <h2 className="mb-1 font-semibold text-secondary">{file}</h2>
              <ul className="flex flex-col">
                {ids.map((id) => (
                  <li key={id}>
                    <button
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/x-story-id", id);
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => select(id)}
                      aria-current={selected === id}
                      className="w-full cursor-grab rounded px-1.5 py-1 text-left hover:bg-secondary aria-[current=true]:bg-active"
                    >
                      {path.includes(id) && <span className="mr-1 text-brand-secondary">●</span>}
                      {graph.nodes.get(id)!.name}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {graph.broken.length > 0 && (
            <section>
              <h2 className="mb-1 font-semibold text-error-primary">Links to no story</h2>
              <ul className="flex flex-col gap-1">
                {graph.broken.map(({ from, edge }) => (
                  <li key={`${from}>${edge.to}`}>
                    {graph.nodes.get(from)?.name}: <code>{edge.to}</code>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </nav>

        <div
          ref={scroller}
          className="relative min-w-0 flex-1 overflow-auto bg-secondary"
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setOpen([]);
              setSelected(null);
            }
          }}
        >
          <div style={{ width: size.w * zoom, height: size.h * zoom }}>
            <div className="relative origin-top-left" style={{ width: size.w, height: size.h, transform: `scale(${zoom})` }}>
              <svg className="pointer-events-none absolute inset-0" width={size.w} height={size.h} aria-hidden>
                <defs>
                  <marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
                  </marker>
                </defs>
                {edges.map(({ key, from, to, edge, main }) => (
                  <path
                    key={key}
                    d={geometry(from, to).d}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={main ? 2.5 : 1.5}
                    strokeDasharray={!edge ? "3 5" : edge.kind === "email" ? "6 4" : edge.kind === "later" ? "2 4" : undefined}
                    markerEnd="url(#flow-arrow)"
                    className={!edge ? "text-error-primary" : main ? "text-fg-brand-primary" : "text-quaternary"}
                  />
                ))}
              </svg>
              {edges.map(({ key, from, to, edge, main }) => {
                const { mid } = geometry(from, to);
                return (
                  <div
                    key={`label:${key}`}
                    className={`pointer-events-none absolute flex max-w-40 -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-tight shadow-xs ${
                      main ? "border-brand bg-primary font-medium text-brand-secondary" : "border-secondary bg-primary text-tertiary"
                    }`}
                    style={{ left: mid.x, top: mid.y }}
                  >
                    <KindIcon kind={edge?.kind} />
                    <span className="truncate">{edge ? edge.via : "No link between these"}</span>
                  </div>
                );
              })}
              {[...placed.values()].map((spot) => {
                const n = graph.nodes.get(spot.id)!;
                const isSelected = selected === spot.id;
                return (
                  <div
                    key={spot.id}
                    className={`absolute overflow-hidden rounded-xl border bg-primary shadow-sm ${
                      isSelected ? "border-brand ring-2 ring-brand" : spot.role === "branch" ? "border-dashed border-primary" : "border-secondary"
                    }`}
                    style={{ left: spot.x, top: spot.y, width: W, height: H }}
                  >
                    <div
                      className="flex cursor-grab touch-none items-center gap-1.5 border-b border-secondary px-2.5 text-xs active:cursor-grabbing"
                      style={{ height: HEADER_H }}
                      onPointerDown={(e) => onPointerDown(e, spot.id)}
                      onPointerMove={onPointerMove}
                      onPointerUp={onPointerUp}
                    >
                      {n.email && <Mail aria-hidden className="size-3.5 shrink-0 text-tertiary" />}
                      <span className="min-w-0 truncate">
                        <span className="text-tertiary">{n.email ? "Email" : n.file.split("/").pop()} · </span>
                        <span className="font-semibold">{n.name}</span>
                      </span>
                    </div>
                    <div className="relative overflow-hidden bg-white" style={{ height: THUMB_H }}>
                      <Thumbnail id={n.id} name={n.name} />
                      <button type="button" className="absolute inset-0" aria-label={`Select ${n.name}`} onClick={() => select(spot.id)} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {node && (
          <aside aria-label="Selected screen" className="w-80 shrink-0 overflow-y-auto border-l border-secondary p-4 text-sm">
            <p className="text-xs text-tertiary">{node.file}</p>
            <h2 className="text-lg font-semibold">{node.name}</h2>
            <p className="mt-1 text-xs text-tertiary">
              {path.includes(node.id) ? `Step ${path.indexOf(node.id) + 1} of this flow` : placed.has(node.id) ? "A branch off this flow" : "Not on this flow"}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <a
                href={`./?path=/story/${node.id}`}
                target="_top"
                className="inline-flex items-center gap-1 rounded-md border border-secondary px-2 py-1"
              >
                <ExternalLink aria-hidden className="size-3.5" /> Open story
              </a>
              {path.includes(node.id) ? (
                <button
                  type="button"
                  className="rounded-md border border-secondary px-2 py-1"
                  onClick={() => {
                    setPath(path.filter((id) => id !== node.id));
                    setOpen([]);
                  }}
                >
                  Take out of the flow
                </button>
              ) : (
                <button type="button" className="rounded-md border border-secondary px-2 py-1" onClick={() => setPath([...path, node.id])}>
                  Add to the end
                </button>
              )}
            </div>

            <h3 className="mt-5 mb-2 text-xs font-semibold text-secondary uppercase">Leads to</h3>
            {node.next.length === 0 ? (
              <p className="text-xs text-tertiary">No links yet. Add them with leadsTo in this story&apos;s parameters.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {node.next.map((edge) => {
                  const target = graph.nodes.get(edge.to);
                  const onFlow = path[path.indexOf(node.id) + 1] === edge.to && path.includes(node.id);
                  return (
                    <li key={edge.to} className="rounded-lg border border-secondary p-2">
                      <p className="flex items-center gap-1 text-xs text-tertiary">
                        <KindIcon kind={edge.kind} /> {edge.via}
                      </p>
                      <p className="font-medium">{target ? target.name : <code className="text-error-primary">{edge.to}</code>}</p>
                      {target && (
                        <div className="mt-1 flex gap-3 text-xs">
                          {onFlow ? (
                            <span className="text-brand-secondary">Next on this flow</span>
                          ) : (
                            <button type="button" className="font-medium text-brand-secondary hover:underline" onClick={() => follow(node.id, edge.to)}>
                              Follow this way
                            </button>
                          )}
                          <button type="button" className="text-tertiary hover:underline" onClick={() => select(edge.to)}>
                            Look at it
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <h3 className="mt-5 mb-2 text-xs font-semibold text-secondary uppercase">Comes from</h3>
            {(graph.into.get(node.id) ?? []).length === 0 ? (
              <p className="text-xs text-tertiary">No story links here.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {graph.into.get(node.id)!.map(({ from, edge }) => (
                  <li key={from}>
                    <button type="button" className="text-left text-xs hover:underline" onClick={() => select(from)}>
                      <span className="font-medium">{graph.nodes.get(from)?.name}</span>
                      <span className="text-tertiary"> · {edge.via}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
