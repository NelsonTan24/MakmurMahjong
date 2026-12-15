import React from "react";
import { Loader2 } from "lucide-react";
import { clsx } from "clsx";

export type ButtonVariant =
  | "primary"
  | "danger"
  | "outline"
  | "outline-green"
  | "outline-red"
  | "outline-amber"
  | "ghost"
  | "subtle";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "tile-btn tile-btn-primary font-semibold",
  danger: "tile-btn tile-btn-danger font-semibold",
  outline:
    "tile-btn tile-btn-outline border border-line-input text-ink font-semibold hover:bg-muted",
  "outline-green":
    "tile-btn tile-btn-outline border border-avail-border text-avail-border font-semibold hover:bg-avail-bg",
  "outline-red":
    "tile-btn tile-btn-outline border border-rented-border text-danger font-semibold hover:bg-rented-bg",
  "outline-amber":
    "tile-btn tile-btn-outline border border-maint-border text-maint-text font-semibold hover:bg-maint-bg",
  ghost:
    "text-ink-secondary hover:bg-muted hover:text-ink font-medium transition-colors",
  subtle:
    "bg-muted border border-line-subtle text-ink-secondary font-semibold hover:bg-line-subtle/60 transition-colors",
};

const SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "min-h-[36px] px-3 py-1.5 text-xs rounded-lg gap-1.5",
  md: "min-h-[44px] px-4 py-2.5 text-sm rounded-xl gap-2",
  lg: "min-h-[48px] px-5 py-3 text-base rounded-xl gap-2",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  fullWidth = false,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={clsx(
        "inline-flex items-center justify-center whitespace-nowrap select-none transition-transform duration-75 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-55 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && "w-full",
        className
      )}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
