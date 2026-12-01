"use client";

import { useParams } from "next/navigation";
import { RegistrySettingsView } from "@/components/registry-settings-view";

// The support team's page for a list's settings shows the same view, read only.
export default function RegistrySettingsPage() {
  const params = useParams();
  return <RegistrySettingsView registryId={params.registryId as string} />;
}
