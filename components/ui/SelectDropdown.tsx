"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { clsx } from "clsx";

export interface SelectOption<T extends string | number = string | number> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
}

interface SelectDropdownProps<T extends string | number> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
}

export function SelectDropdown<T extends string | number>({
  value,
  options,
  onChange,
  placeholder = "-- Pilih --",
  ariaLabel,
  className,
  triggerClassName,
}: SelectDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={clsx("relative", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={clsx(
          "flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl border bg-surface px-3 text-left text-sm font-semibold transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20",
          open ? "border-brand ring-2 ring-brand/20" : "border-line-input",
          selected ? "text-ink" : "text-ink-muted",
          triggerClassName
        )}
      >
        <span className="truncate">
          {selected
            ? selected.hint
              ? `${selected.label} (${selected.hint})`
              : selected.label
            : placeholder}
        </span>
        <ChevronDown
          className={clsx(
            "h-4 w-4 shrink-0 text-ink-secondary transition-transform duration-150",
            open && "rotate-180 text-brand"
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute z-30 mt-1.5 max-h-60 w-full min-w-[180px] overflow-y-auto rounded-xl border border-line-subtle bg-surface py-1 shadow-[var(--shadow-floating)]"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={clsx(
                  "flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm transition-colors",
                  opt.disabled
                    ? "cursor-not-allowed opacity-45 text-ink-muted"
                    : "hover:bg-avail-bg",
                  isSelected
                    ? "bg-avail-bg/80 font-bold text-brand"
                    : "font-medium text-ink"
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <span>{opt.label}</span>
                  {opt.hint && (
                    <span className="text-xs font-medium text-ink-secondary">
                      ({opt.hint})
                    </span>
                  )}
                </span>
                {isSelected && (
                  <Check className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
