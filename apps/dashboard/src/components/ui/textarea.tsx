import {
  type TextareaHTMLAttributes,
  type ReactNode,
  forwardRef,
} from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  leadingIcon?: ReactNode;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, hint, error, leadingIcon, id, ...props }, ref) => {
    const taId = id ?? `tf-ta-${Math.random().toString(36).slice(2, 11)}`;
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={taId} className="block text-sm font-medium text-neutral-800 mb-1">
            {label}
          </label>
        )}
        <div className="relative">
          {leadingIcon && (
            <span className="absolute left-3 top-3 text-neutral-400 pointer-events-none">
              {leadingIcon}
            </span>
          )}
          <textarea
            id={taId}
            ref={ref}
            className={cn(
              "w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm",
              "placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent",
              "disabled:cursor-not-allowed disabled:opacity-50 resize-y",
              leadingIcon && "pl-10",
              error && "border-error-500 focus:ring-error-400",
              className,
            )}
            rows={5}
            aria-invalid={!!error}
            aria-describedby={hint ? `${taId}-hint` : error ? `${taId}-error` : undefined}
            {...props}
          />
        </div>
        {hint && !error && (
          <p id={`${taId}-hint`} className="mt-1 text-sm text-neutral-500">
            {hint}
          </p>
        )}
        {error && (
          <p
            id={`${taId}-error`}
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
Textarea.displayName = "Textarea";
