// The round avatar at the top right of Home. It opens the Account screen,
// which has no tab. A red dot on it means follow requests are waiting, as the
// dot on the website's account menu does.

import { router } from "expo-router";
import { Pressable, View } from "react-native";

import { ProfileAvatar } from "@/components/profile-avatar";
import { haptic } from "@/components/ui";
import { useSession } from "@/lib/auth";
import { useMyProfile } from "@/lib/people-data";
import { useTheme } from "@/lib/theme";

const SIZE = 32;
const DOT = 10;

export function AccountButton({ followRequests }: { followRequests: number }) {
  const theme = useTheme();
  const { session, demo } = useSession();
  // One small read of the account's own profile row. Without a photo, the
  // avatar shows the name's initials.
  const profile = useMyProfile();
  const name = demo ? "Remi & Max" : (profile.data?.fullName ?? session?.user.email ?? "You");
  const label =
    followRequests > 0
      ? `Account, ${followRequests} follow ${followRequests === 1 ? "request" : "requests"}`
      : "Account";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      // With the slop, the target is 44 points square.
      hitSlop={(44 - SIZE) / 2}
      onPress={() => {
        haptic();
        router.push("/account");
      }}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      <ProfileAvatar name={name} photoUrl={demo ? null : profile.data?.photoUrl} size={SIZE} />
      {followRequests > 0 ? (
        <View
          style={{
            position: "absolute",
            top: -1,
            right: -1,
            width: DOT,
            height: DOT,
            borderRadius: DOT / 2,
            backgroundColor: theme.danger,
            // A ring in the page's color keeps the dot apart from the photo.
            borderWidth: 2,
            borderColor: theme.background,
          }}
        />
      ) : null}
    </Pressable>
  );
}
