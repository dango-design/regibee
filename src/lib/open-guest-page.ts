import { notFound, redirect } from "next/navigation";
import { guestPathFromEditLink } from "@/lib/list-links";

/**
 * For someone signed in who can't open a list's edit, settings or checklist
 * page: the list's guest page when the address has its link code, or not
 * found. The middleware does the same for people who aren't signed in
 * (src/utils/supabase/middleware.ts).
 */
export async function openGuestPage(registryId: string, code: unknown): Promise<never> {
  const path = await guestPathFromEditLink(registryId, code);
  if (path) redirect(path);
  notFound();
}
