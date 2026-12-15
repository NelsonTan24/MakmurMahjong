"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { clsx } from "clsx";
import { formatTanggalInputWITA } from "@/lib/format";

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const MONTH_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const WEEKDAYS_ID = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function parseYMD(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function toYMD(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatDisplayDate(value: string): string | null {
  const parsed = parseYMD(value);
  if (!parsed) return null;
  return `${String(parsed.day).padStart(2, "0")} ${MONTH_SHORT_ID[parsed.month - 1]} ${parsed.year}`;
}

interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
  align?: "left" | "right";
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Pilih tanggal",
  ariaLabel,
  className,
  triggerClassName,
  align = "left",
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const todayStr = useMemo(() => formatTanggalInputWITA(new Date()), []);
  const initialRef = parseYMD(value) ?? parseYMD(todayStr) ?? { year: 2026, month: 12, day: 1 };

  const [viewYear, setViewYear] = useState(initialRef.year);
  const [viewMonth, setViewMonth] = useState(initialRef.month);

  useEffect(() => {
    if (!open) return;
    const ref = parseYMD(value) ?? parseYMD(todayStr);
    if (ref) {
      setViewYear(ref.year);
      setViewMonth(ref.month);
    }
  }, [open, value, todayStr]);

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

  const calendarCells = useMemo(() => {
    const firstDayJs = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
    const leadingEmpty = firstDayJs === 0 ? 6 : firstDayJs - 1; // Monday-first
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();

    const cells: Array<{ day: number | null; ymd: string | null }> = [];
    for (let i = 0; i < leadingEmpty; i++) {
      cells.push({ day: null, ymd: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, ymd: toYMD(viewYear, viewMonth, d) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const displayText = formatDisplayDate(value);

  return (
    <div ref={containerRef} className={clsx("relative", className)}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={clsx(
          "flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl border bg-surface px-3 text-left text-sm font-semibold transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20",
          open ? "border-brand ring-2 ring-brand/20" : "border-line-input",
          displayText ? "text-ink" : "text-ink-muted",
          triggerClassName
        )}
      >
        <span className="truncate">{displayText ?? placeholder}</span>
        <CalendarDays
          className={clsx(
            "h-4 w-4 shrink-0 transition-colors",
            open ? "text-brand" : "text-ink-secondary"
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={ariaLabel ?? "Pilih tanggal"}
          className={clsx(
            "absolute z-30 mt-1.5 w-[276px] rounded-2xl border border-line-subtle bg-surface p-3.5 shadow-[var(--shadow-floating)]",
            align === "right" ? "right-0" : "left-0"
          )}
        >
          {/* Header Month & Year */}
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Bulan sebelumnya"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-subtle bg-surface text-ink hover:bg-avail-bg hover:text-brand"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-extrabold text-ink">
              {MONTH_NAMES_ID[viewMonth - 1]} {viewYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Bulan berikutnya"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-subtle bg-surface text-ink hover:bg-avail-bg hover:text-brand"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-bold text-ink-muted">
            {WEEKDAYS_ID.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.ymd) {
                return <div key={`empty-${idx}`} className="h-8" />;
              }
              const isSelected = cell.ymd === value;
              const isToday = cell.ymd === todayStr;

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  onClick={() => {
                    onChange(cell.ymd!);
                    setOpen(false);
                  }}
                  className={clsx(
                    "flex h-8 w-full items-center justify-center rounded-lg tabular-nums transition-colors",
                    isSelected
                      ? "bg-brand font-extrabold text-surface shadow-[0_2px_0_var(--brand-primary-lip)]"
                      : isToday
                        ? "border border-brand bg-avail-bg/50 font-bold text-brand hover:bg-avail-bg"
                        : "font-semibold text-ink hover:bg-avail-bg"
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Quick Action Footer */}
          <div className="mt-3 flex items-center justify-between border-t border-line-subtle pt-2.5 text-xs">
            <button
              type="button"
              onClick={() => {
                onChange(todayStr);
                setOpen(false);
              }}
              className="font-bold text-brand hover:underline"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="font-semibold text-ink-secondary hover:text-ink"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
