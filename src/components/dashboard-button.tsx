import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/** On the home page, for someone already signed in, in place of the sign-up button. */
export function DashboardButton({ className }: { className?: string }) {
  return (
    <Button size="lg" className={className} asChild>
      <Link href="/dashboard">
        <span className="inline-flex items-center gap-1.5">
          Go to your dashboard
          <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
        </span>
      </Link>
    </Button>
  );
}
