// Shows its children as they are, but nothing inside can be tapped, when
// `on`. An event's screen uses it for a co-host who can only view
// (src/lib/event-host-roles.ts), like the website's ReadOnly
// (src/components/read-only.tsx). The server refuses their changes anyway.

import type { ReactNode } from "react";
import { View } from "react-native";

export function ReadOnlyView({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return <View pointerEvents="none">{children}</View>;
}
