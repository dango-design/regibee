import { INSPIRATION_COLUMNS, toInspiration, type Inspiration, type InspirationRow } from "@/lib/inspiration";
import { createClient } from "@/utils/supabase/server";

// Saved → Inspiration, for the website's page and the phone app. It reads as
// the signed-in account, so the table's access rules return only its own rows.
export async function loadInspirations(userId: string): Promise<Inspiration[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inspirations")
    .select(INSPIRATION_COLUMNS)
    .eq("owner_id", userId)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw error;
  return ((data ?? []) as InspirationRow[]).map(toInspiration);
}
