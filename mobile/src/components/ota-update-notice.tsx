// The banner at the top of Home once an over-the-air update has downloaded.
// See src/lib/ota-update.ts. When Google Play's banner shows, this one waits:
// a new build from Play comes with the newest update anyway.

import * as Updates from "expo-updates";
import { useState } from "react";
import { View } from "react-native";

import { Notice } from "@/components/notice";
import { useSession } from "@/lib/auth";
import { getsUpdates, restartIntoUpdate } from "@/lib/ota-update";
import { usePlayUpdateBanner } from "@/lib/play-update";
import { spacing } from "@/lib/theme";

export function OtaUpdateNotice() {
  if (!getsUpdates) return null;
  return <Banner />;
}

function Banner() {
  const { isUpdatePending } = Updates.useUpdates();
  const { demo } = useSession();
  const play = usePlayUpdateBanner();
  const [restarting, setRestarting] = useState(false);
  if (!isUpdatePending || demo || play) return null;
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Notice
        icon="update"
        tone="tint"
        title="A new version of Regibee is ready"
        action={{
          title: "Restart",
          icon: "refresh",
          loading: restarting,
          onPress: () => {
            setRestarting(true);
            restartIntoUpdate().catch(() => setRestarting(false));
          },
        }}
      />
    </View>
  );
}
