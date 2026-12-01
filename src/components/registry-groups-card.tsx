"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { SECTION_SCROLL_MARGIN, SectionTitle } from "@/components/section-nav";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { getRegistryGroupChoices, setRegistryGroups } from "@/lib/actions/groups";
import { memberCountLabel, type GroupSummary } from "@/lib/groups";

type LoadAction = typeof getRegistryGroupChoices;
type SaveAction = (registryId: string, groupIds: string[]) => Promise<{ error: string | null }>;

/**
 * "Share with a group" on a list's Settings page, for its owner. People in
 * the chosen groups who have an account see the list on their Following
 * page, as approved followers do, even when it's private (src/lib/groups.ts).
 */
export function RegistryGroupsCard({
  registryId,
  loadAction = getRegistryGroupChoices,
  saveAction = setRegistryGroups,
  initial,
}: {
  registryId: string;
  /**
   * The owner's groups and the ones the list is shared with, already loaded.
   * The support team's copy of the page passes them, since loadAction only
   * answers the owner.
   */
  initial?: { groups: GroupSummary[]; sharedWith: string[] };
  /** Reads the owner's groups. Stories pass a stand-in. */
  loadAction?: LoadAction;
  /** Saves the choice. Stories pass a stand-in. */
  saveAction?: SaveAction;
}) {
  const [groups, setGroups] = useState<GroupSummary[] | null>(initial?.groups ?? null);
  const [chosen, setChosen] = useState<Set<string>>(new Set(initial?.sharedWith));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const preloaded = initial !== undefined;
  useEffect(() => {
    if (preloaded) return;
    let live = true;
    loadAction(registryId).then((result) => {
      if (!live) return;
      if (result.error !== null) {
        setError(result.error);
        setGroups([]);
        return;
      }
      setGroups(result.groups);
      setChosen(new Set(result.sharedWith));
    });
    return () => {
      live = false;
    };
  }, [registryId, loadAction, preloaded]);

  const toggle = (groupId: string, on: boolean) => {
    setSaved(false);
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(groupId);
      else next.delete(groupId);
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    setError("");
    const result = await saveAction(registryId, [...chosen]);
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    // A section of the registry's settings page, which links to it as #groups.
    <Card id="groups" className={SECTION_SCROLL_MARGIN}>
      <CardHeader>
        <SectionTitle sectionId="groups">Share with a group</SectionTitle>
        <CardDescription>Group members with an account see this list on their Following page.</CardDescription>
      </CardHeader>
      <CardContent>
        {groups === null ? (
          <p className="text-sm text-tertiary">Loading your groups…</p>
        ) : groups.length === 0 ? (
          <p className="text-sm text-tertiary">
            No groups yet. Make one on the{" "}
            <Link href="/dashboard/events" className="font-medium text-brand-tertiary hover:underline">
              Events tab
            </Link>
            .
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((group) => (
              <Checkbox
                key={group.id}
                isSelected={chosen.has(group.id)}
                onChange={(on) => toggle(group.id, on)}
                label={group.name}
                hint={memberCountLabel(group.memberCount)}
              />
            ))}
            <div>
              <Button type="button" onClick={save} disabled={saving}>
                {saving ? "Saving..." : saved ? "Saved!" : "Save groups"}
              </Button>
            </div>
          </div>
        )}
        {error && <p className="mt-2 text-sm text-error-primary">{error}</p>}
      </CardContent>
    </Card>
  );
}
