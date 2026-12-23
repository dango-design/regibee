import { ViewSwitch } from "@/components/view-switch";
import { GIFTS_PATH } from "@/lib/gift-history";

// The views of the Friends tab: what's new with the people you follow, and
// the gifts between you and everyone, which only you can see.
const VIEWS = [
  { href: "/dashboard/following", label: "What's new" },
  { href: GIFTS_PATH, label: "Gifts" },
];

export function FriendsViews() {
  return <ViewSwitch label="Friends" views={VIEWS} />;
}
