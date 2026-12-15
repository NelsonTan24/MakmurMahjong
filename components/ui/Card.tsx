import React from "react";
import { clsx } from "clsx";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  elevation?: "flat" | "raised" | "floating";
}

export function Card({ children, className, elevation = "raised" }: CardProps) {
  const shadowClass =
    elevation === "flat"
      ? "shadow-[var(--shadow-flat)]"
      : elevation === "floating"
        ? "shadow-[var(--shadow-floating)]"
        : "shadow-[var(--shadow-raised)]";

  return (
    <div
      className={clsx(
        "rounded-2xl border border-line-subtle bg-surface",
        shadowClass,
        className
      )}
    >
      {children}
    </div>
  );
}

export type BadgeTone = "green" | "red" | "amber" | "blue" | "neutral" | "brand";

interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  green: "bg-avail-badge text-avail-border border border-avail-border/40",
  red: "bg-rented-badge text-rented-text border border-rented-border/50",
  amber: "bg-maint-badge text-maint-text border border-maint-border/50",
  blue: "bg-info-bg text-info-heading border border-info-border",
  neutral: "bg-muted text-ink-secondary border border-line-subtle",
  brand: "bg-brand text-surface border border-brand-lip",
};

export function Badge({ children, tone = "neutral", className }: BadgeProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold leading-none whitespace-nowrap",
        TONE_CLASSES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
