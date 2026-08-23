import {
  type ButtonHTMLAttributes,
  type ComponentType,
  type RefAttributes,
  type SVGProps,
  forwardRef,
} from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "destructive"
  | "success";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leadingIcon?: ComponentType<SVGProps<SVGSVGElement> & RefAttributes<SVGSVGElement>>;
  trailingIcon?: ComponentType<SVGProps<SVGSVGElement> & RefAttributes<SVGSVGElement>>;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-primary-600 text-white hover:bg-primary-700 focus-visible:ring-2 focus-visible:ring-primary-400",
  secondary:
    "bg-neutral-100 text-neutral-900 hover:bg-neutral-200 focus-visible:ring-2 focus-visible:ring-neutral-400",
  outline:
    "border border-neutral-300 text-neutral-800 hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-neutral-400",
  ghost:
    "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-neutral-400",
  destructive:
    "bg-error-500 text-white hover:bg-error-600 focus-visible:ring-2 focus-visible:ring-error-400",
  success:
    "bg-success-500 text-white hover:bg-success-600 focus-visible:ring-2 focus-visible:ring-success-400",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 py-2 text-sm",
  lg: "h-12 px-5 text-base",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      leadingIcon: Leading,
      trailingIcon: Trailing,
      children,
      ...props
    },
    ref,
  ) => (
    <button
      className={cn(
        "inline-flex items-center justify-center rounded-md font-medium transition-colors",
        "disabled:pointer-events-none disabled:opacity-50",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
        variantClasses[variant],
        sizeClasses[size],
        "gap-2",
        className,
      )}
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading}
      {...props}
    >
      {loading ? (
        <svg
          className="animate-spin -ml-1 mr-2 h-4 w-4"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.175 5.824 3 7.938l3-2.647z"
          />
        </svg>
      ) : Leading ? (
        <Leading className="h-4 w-4" aria-hidden="true" />
      ) : null}
      {children}
      {loading ? null : Trailing ? (
        <Trailing className="h-4 w-4" aria-hidden="true" />
      ) : null}
    </button>
  ),
);
Button.displayName = "Button";
