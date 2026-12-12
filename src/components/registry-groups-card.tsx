"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { SECTION_SCROLL_MARGIN, SectionTitle } from "@/components/section-nav";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SaveNote, useSaveStatus } from "@/components/setting-row";
import { setRegistryGroups } from "@/lib/actions/groups";
import { memberCountLabel, type GroupSummary } from "@/lib/groups";

type SaveAction = (registryId: string, groupIds: string[]) => Promise<{ error: string | null }>;

/**
 * "Share with a group" on a list's Settings page, for its owner. People in
 * the chosen groups who have an account see the list on their Following
 * page, as approved followers do, even when it's private (src/lib/groups.ts).
 * Each box saves as soon as it's ticked.
 */
export function RegistryGroupsCard({
  registryId,
  initial,
  saveAction = setRegistryGroups,
}: {
  registryId: string;
  /** The owner's groups and the ones the list is shared with. */
  initial: { groups: GroupSummary[]; sharedWith: string[] };
  /** Saves the choice. Stories pass a stand-in. */
  saveAction?: SaveAction;
}) {
  const { groups } = initial;
  const [chosen, setChosen] = useState<Set<string>>(new Set(initial.sharedWith));
  const save = useSaveStatus();

  const toggle = async (groupId: string, on: boolean) => {
    const before = chosen;
    const next = new Set(chosen);
    if (on) next.add(groupId);
    else next.delete(groupId);
    setChosen(next);
    const ok = await save.run(() => saveAction(registryId, [...next]));
    if (!ok) setChosen(before);
  };

  return (
    // A section of the registry's settings page, which links to it as #groups.
    <Card id="groups" className={SECTION_SCROLL_MARGIN}>
      <CardHeader>
        <SectionTitle sectionId="groups">Share with a group</SectionTitle>
        <CardDescription>Group members with an account see this list on their Following page.</CardDescription>
      </CardHeader>
      <CardContent>
        {groups.length === 0 ? (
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
                isDisabled={save.saving}
                onChange={(on) => void toggle(group.id, on)}
                label={group.name}
                hint={memberCountLabel(group.memberCount)}
              />
            ))}
            <SaveNote status={save.status} error={save.error} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
