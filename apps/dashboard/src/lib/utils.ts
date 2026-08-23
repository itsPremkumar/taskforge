import { type ClassValue, clsx } from "clsx";
import type { RefCallback, MutableRefObject } from "react";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind class lists, collapsing conflicting utilities. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Compose refs (for forwarding multiple refs to a single element).
 */
export function composeRefs<T>(
  ...refs: Array<RefCallback<T> | MutableRefObject<T | null>>
): RefCallback<T> {
  return function (instance: T | null) {
    for (const ref of refs) {
      if (typeof ref === "function") {
        ref(instance);
      } else if (ref != null && typeof ref === "object") {
        ref.current = instance;
      }
    }
  };
}
