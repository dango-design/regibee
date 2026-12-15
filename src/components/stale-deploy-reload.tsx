"use client";

import { useEffect } from "react";
import { isStaleDeployError, reloadForNewDeploy } from "@/lib/stale-deploy";

/**
 * Reloads the page when a server action fails because the site was deployed
 * after the page loaded and nothing caught the error. Components that use
 * `answerFrom` (src/lib/action-answer.ts) say to reload instead, which keeps
 * what was typed on screen. `global-error.tsx` covers errors while drawing.
 */
export function StaleDeployReload() {
  useEffect(() => {
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isStaleDeployError(event.reason)) reloadForNewDeploy();
    };
    const onError = (event: ErrorEvent) => {
      if (isStaleDeployError(event.error)) reloadForNewDeploy();
    };
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener("error", onError);
    return () => {
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener("error", onError);
    };
  }, []);
  return null;
}
