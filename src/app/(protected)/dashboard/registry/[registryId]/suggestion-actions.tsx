"use client";

import { useState } from "react";
import { Plus, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";

type SuggestionStatus = "pending" | "offering" | "added" | "accepted" | "declined";

interface SuggestionActionsProps {
  status: SuggestionStatus;
  onAdd: () => Promise<unknown>;
  onAcceptOffering: () => Promise<unknown>;
  onDecline: () => Promise<unknown>;
}

export function SuggestionActions({
  status,
  onAdd,
  onAcceptOffering,
  onDecline,
}: SuggestionActionsProps) {
  const [loading, setLoading] = useState(false);

  const run = (action: () => Promise<unknown>) => async () => {
    setLoading(true);
    const result = await answerFrom(action(), MAY_HAVE_SAVED);
    setLoading(false);
    const error = result && typeof result === "object" && "error" in result ? result.error : null;
    if (typeof error === "string" && error) toast.error(error);
  };

  if (status === "pending") {
    return (
      <div className="flex gap-2 shrink-0">
        <Button
          variant="destructive-outline"
          size="sm"
          onClick={run(onDecline)}
          disabled={loading}
        >
          Decline
        </Button>
        <Button
          size="sm"
          onClick={run(onAdd)}
          disabled={loading}
        >
          <span className="inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4 shrink-0" />
            Add to registry
          </span>
        </Button>
      </div>
    );
  }

  if (status === "offering") {
    return (
      <div className="flex gap-2 shrink-0">
        <Button
          variant="destructive-outline"
          size="sm"
          onClick={run(onDecline)}
          disabled={loading}
        >
          Decline
        </Button>
        <Button
          size="sm"
          onClick={run(onAcceptOffering)}
          disabled={loading}
        >
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-4 w-4 shrink-0" />
            Accept offering
          </span>
        </Button>
      </div>
    );
  }

  return null;
}
