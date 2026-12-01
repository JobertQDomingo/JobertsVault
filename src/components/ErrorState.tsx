import { CircleAlert, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "./EmptyState";
import { Button } from "./ui/button";

/** Data that failed to load: an inline message and Retry (UI_FLOWS §9). Rust logged the details. */
export function ErrorState({
  onRetry,
  pending = false,
  more,
  className,
}: {
  onRetry: () => void;
  /** While the retry runs. */
  pending?: boolean;
  /** A second action after Retry: the check-in's way out (CHK-10). */
  more?: ReactNode;
  className?: string;
}) {
  const retry = (
    <Button onClick={onRetry} disabled={pending}>
      <RotateCw />
      Retry
    </Button>
  );
  return (
    <EmptyState
      icon={CircleAlert}
      className={className}
      message="This couldn't be loaded. The details are in the error log."
      action={
        more ? (
          <div className="flex gap-2">
            {retry}
            {more}
          </div>
        ) : (
          retry
        )
      }
    />
  );
}
