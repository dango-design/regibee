// Where a story leads: the stories a person can reach from it, and the
// button, link or event that takes them there. A story lists them in its
// parameters, so the flow canvas (flow-canvas.tsx) can draw a flow and show
// the other ways out of each screen.
//
//   export const Reserve: Story = {
//     parameters: leadsTo(
//       { to: "components-reserveitemdialog--buy", via: "Reserve and buy" },
//       { to: "email-templates--buyer-item-reserved", via: "Reserve and buy", kind: "email" },
//     ),
//   };
//
// `to` is the other story's id: the part after "/story/" in its Storybook
// address. The canvas lists any id that matches no story.
//
// List the likeliest way out first. When someone follows a branch on the
// canvas, it carries the flow on along each story's first way out.

/** What takes someone along an edge. */
export type FlowEdgeKind =
  /** A button or link the person presses. The default. */
  | "click"
  /** An email the step sends, or a link in an email. */
  | "email"
  /** Time passing, or a job that runs later. */
  | "later";

export interface FlowEdge {
  /** The story this leads to, by id. */
  to: string;
  /** The button, link or event, in the page's own words. */
  via: string;
  kind?: FlowEdgeKind;
}

export interface FlowParameters {
  flow: { next: FlowEdge[] };
}

/** Story parameters that say where a story leads. Spread them next to any other parameters. */
export function leadsTo(...next: FlowEdge[]): FlowParameters {
  return { flow: { next } };
}

/** A saved flow: a path through the stories, the main one a canvas shows. */
export interface SavedFlow {
  id: string;
  title: string;
  /** Who is going through it, such as "A guest with no account". */
  who: string;
  /** Story ids in order. Each should lead to the next. */
  steps: string[];
}
