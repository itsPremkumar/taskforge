import {
  type SelectHTMLAttributes,
  type ReactNode,
  forwardRef,
} from "react";
import { cn } from "@/lib/utils";

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, hint, error, placeholder, id, children, ...props }, ref) => {
    const selId = id ?? `tf-select-${Math.random().toString(36).slice(2, 11)}`;
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={selId} className="block text-sm font-medium text-neutral-800 mb-1">
            {label}
          </label>
        )}
        <select
          id={selId}
          ref={ref}
          className={cn(
            "w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm",
            "focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "appearance-none",
            error && "border-error-500 focus:ring-error-400",
            className,
          )}
          aria-invalid={!!error}
          aria-describedby={hint ? `${selId}-hint` : error ? `${selId}-error` : undefined}
          {...props}
        >
          {placeholder && (
            <option value="" disabled hidden>
              {placeholder}
            </option>
          )}
          {children}
        </select>
        {hint && !error && (
          <p id={`${selId}-hint`} className="mt-1 text-sm text-neutral-500">
            {hint}
          </p>
        )}
        {error && (
          <p
            id={`${selId}-error`}
            className="mt-1 text-sm text-error-600"
            role="alert"
          >
            {error}
          </p>
        )}
      </div>
    );
  },
);
Select.displayName = "Select";
