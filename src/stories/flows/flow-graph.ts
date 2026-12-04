// Builds the graph the flow canvas draws: every story in the story files it's
// given, and the edges each one lists with leadsTo (flow-edges.ts).

import { isExportStory, storyNameFromExport, toId } from "storybook/internal/csf";
import type { FlowEdge, FlowParameters } from "./flow-edges";

/** A story file, as `import * as stories from "./x.stories"` gives it. */
export type StoryModule = Record<string, unknown> & {
  default: { title?: string; parameters?: Partial<FlowParameters>; includeStories?: unknown; excludeStories?: unknown };
};

export interface FlowNode {
  id: string;
  /** The story file's title, such as "Components/ReserveItemDialog". */
  file: string;
  /** The story's name, such as "Buy". */
  name: string;
  email: boolean;
  next: FlowEdge[];
}

export interface FlowGraph {
  nodes: Map<string, FlowNode>;
  /** Edges into each story, by id. */
  into: Map<string, { from: string; edge: FlowEdge }[]>;
  /** Edges whose `to` matches no story. */
  broken: { from: string; edge: FlowEdge }[];
}

export function buildGraph(modules: StoryModule[]): FlowGraph {
  const nodes = new Map<string, FlowNode>();
  for (const mod of modules) {
    const meta = mod.default;
    const file = meta.title ?? "";
    for (const [key, value] of Object.entries(mod)) {
      if (key === "default" || !isExportStory(key, meta as Parameters<typeof isExportStory>[1])) continue;
      const story = (value ?? {}) as { name?: string; parameters?: Partial<FlowParameters> };
      const name = story.name ?? storyNameFromExport(key);
      const id = toId(file, name);
      nodes.set(id, {
        id,
        file,
        name,
        email: file.startsWith("Email Templates"),
        next: story.parameters?.flow?.next ?? meta.parameters?.flow?.next ?? [],
      });
    }
  }
  const into = new Map<string, { from: string; edge: FlowEdge }[]>();
  const broken: FlowGraph["broken"] = [];
  for (const node of nodes.values()) {
    for (const edge of node.next) {
      if (!nodes.has(edge.to)) {
        broken.push({ from: node.id, edge });
        continue;
      }
      into.set(edge.to, [...(into.get(edge.to) ?? []), { from: node.id, edge }]);
    }
  }
  return { nodes, into, broken };
}

/**
 * Follows a path on from `start`, taking each story's first way out that
 * isn't already on the path. A story lists its likeliest way out first.
 * Stops at a dead end, or after `limit` steps.
 */
export function extendPath(graph: FlowGraph, path: string[], start: string, limit = 12): string[] {
  const out = [...path, start];
  let current = start;
  for (let i = 0; i < limit; i++) {
    const pick = graph.nodes.get(current)?.next.find((e) => graph.nodes.has(e.to) && !out.includes(e.to));
    if (!pick) break;
    out.push(pick.to);
    current = pick.to;
  }
  return out;
}

/** The edge from one story to another, if there is one. */
export function edgeBetween(graph: FlowGraph, from: string, to: string): FlowEdge | undefined {
  return graph.nodes.get(from)?.next.find((e) => e.to === to);
}
