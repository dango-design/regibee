import { SavedViews } from "@/components/saved-views";

// The switch between the Saved tab's views (SavedViews) stays on screen while
// one of them loads.
export default function SavedLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SavedViews />
      {children}
    </>
  );
}
