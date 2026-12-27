import { ViewSwitch } from "@/components/view-switch";

// The views of the Saved tab: things saved for yourself, on your lists,
// inspiration to come back to and gift ideas for other people, which only you
// can see, and the gifts you've given.
const VIEWS = [
  { href: "/dashboard/saved", label: "For me" },
  { href: "/dashboard/saved/inspiration", label: "Inspiration" },
  { href: "/dashboard/saved/ideas", label: "Gift ideas" },
  { href: "/dashboard/saved/given", label: "Given" },
];

export function SavedViews() {
  return <ViewSwitch label="Saved" views={VIEWS} />;
}
