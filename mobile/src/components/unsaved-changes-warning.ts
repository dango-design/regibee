// Asks before someone leaves a screen with changes they haven't saved, with
// the website's words (src/components/unsaved-changes-warning.tsx). Every
// edit screen uses this, so they all ask the same way.

import { usePreventRemove } from "expo-router";
import { useCallback, useState } from "react";
import { Alert } from "react-native";

/**
 * While `unsaved` is true, leaving the screen asks "Leave without saving?"
 * first. It catches every way out: the back button, the swipe-back gesture,
 * Android's back button, swiping a modal down, and a `router.back()` from the
 * screen's own Cancel or close button. "Keep editing" stays; "Leave" goes on.
 *
 * A screen that moves on after saving calls the returned `leave` first. The
 * save has just worked, but the screen hasn't drawn again yet, so `unsaved`
 * may still be true; `leave` lets the next move through without asking.
 */
export function useUnsavedChangesWarning(unsaved: boolean) {
  // Set once the person chose to leave, or the screen saved and moves on.
  const [leaving, setLeaving] = useState(false);
  const disablePrevention = usePreventRemove(unsaved && !leaving, ({ repeat }) => {
    Alert.alert("Leave without saving?", "Your changes will be lost.", [
      { text: "Keep editing", style: "cancel" },
      {
        text: "Leave",
        style: "destructive",
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });

  return useCallback(() => {
    setLeaving(true);
    disablePrevention();
  }, [disablePrevention]);
}
