"use client";

import { useSearchParams } from "next/navigation";
import { DesignerSkeleton, FormPageSkeleton } from "@/components/page-skeletons";

export default function Loading() {
  // Next.js gives a loading screen no search params of its own, so this reads
  // them in the browser. "Edit design" opens the designer, not the form.
  if (useSearchParams().get("design") === "1") return <DesignerSkeleton />;
  return <FormPageSkeleton title="Edit event" message="Loading your event" wide />;
}
