import { type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import type { StepStatus } from "@/api/types";

export type StatusVariant =
  | "pending"
  | "running"
  | "succeeded"
  | "failed"
  | "skipped"
  | "canceled";

const statusVariant: Record<
  StatusVariant,
  { label: string; dotClass: string; textClass: string }
> = {
  pending: {
    label: "Pending",
    dotClass: "bg-neutral-400",
    textClass: "text-neutral-600",
  },
  running: {
    label: "Running",
    dotClass: "bg-info-500 animate-pulse",
    textClass: "text-info-700",
  },
  succeeded: {
    label: "Succeeded",
    dotClass: "bg-success-500",
    textClass: "text-success-700",
  },
  failed: {
    label: "Failed",
    dotClass: "bg-error-500",
    textClass: "text-error-700",
  },
  skipped: {
    label: "Skipped",
    dotClass: "bg-neutral-400",
    textClass: "text-neutral-600",
  },
  canceled: {
    label: "Canceled",
    dotClass: "bg-neutral-500",
    textClass: "text-neutral-600",
  },
};

export interface StatusIndicatorProps
  extends HTMLAttributes<HTMLSpanElement> {
  status: StatusVariant | (string & {});
  /** Override the visible label. */
  label?: string;
  /** Render just the dot with no text. */
  iconOnly?: boolean;
}

export function StatusIndicator({
  status,
  label,
  iconOnly = false,
  className,
  ...props
}: StatusIndicatorProps) {
  const v = (statusVariant as Record<string, (typeof statusVariant)[StatusVariant]>)[
    status as string
  ] ?? statusVariant.pending;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium",
        v.textClass,
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "h-2 w-2 shrink-0 rounded-full",
          v.dotClass,
          iconOnly && "sr-only",
        )}
        aria-hidden="true"
      />
      {iconOnly ? (
        <span className="sr-only">{v.label}</span>
      ) : (
        label ?? v.label
      )}
    </span>
  );
}

/** Map a StepStatus / RunTrace status onto the display variant. */
export function toStatusVariant(
  s: StepStatus | string | undefined,
): StatusVariant {
  switch (s) {
    case "running":
      return "running";
    case "succeeded":
      return "succeeded";
    case "failed":
      return "failed";
    case "skipped":
      return "skipped";
    case "cancelled":
      return "canceled";
    case "pending":
      return "pending";
    default:
      return "pending";
  }
}
