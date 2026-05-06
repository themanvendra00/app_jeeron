import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageLoading({
  label = "Loading…",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm",
        className,
      )}
    >
      <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  );
}
