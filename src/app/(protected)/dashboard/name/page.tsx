import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NameStep } from "@/components/name-step";
import { safeAppPath } from "@/lib/in-app";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSessionUser } from "@/lib/viewer";

export const metadata: Metadata = { title: "Your name" };

// Asks a new account for its name when Google or Apple didn't send one
// (/auth/callback sends it here). Then goes on to `next`.
export default async function NamePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next: nextParam } = await searchParams;
  const next = nextParam ? safeAppPath(nextParam) : "/dashboard";
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.is_anonymous) redirect("/signup");

  const { data } = await supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  if (data?.full_name?.trim()) redirect(next);

  return <NameStep next={next} />;
}
