import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface QueryErrorCardProps {
  message: string;
  onRetry: () => void;
  /** Optional heading above the message. */
  title?: string;
}

/** Inline error state (useQuery `.error`) with a Retry action (`.refetch`). */
export function QueryErrorCard({ message, title, onRetry }: QueryErrorCardProps) {
  return (
    <div className="flex w-full flex-col items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
      <div className="flex flex-col gap-0.5">
        {title && <p className="text-sm font-medium">{title}</p>}
        <p className="text-sm text-destructive">{message}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw /> Retry
      </Button>
    </div>
  );
}
