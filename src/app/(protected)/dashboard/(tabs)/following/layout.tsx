import { FriendsViews } from "@/components/gift-history/friends-views";

// The Friends tab has two views, What's new and Gifts. The switch between
// them stays on screen while either one loads.
export default function FriendsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FriendsViews />
      {children}
    </>
  );
}
