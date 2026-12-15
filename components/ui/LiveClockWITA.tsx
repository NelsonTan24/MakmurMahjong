"use client";

import React, { useEffect, useState } from "react";
import { formatHariTanggalWITA, formatJamWITA } from "@/lib/format";

interface LiveClockWITAProps {
  initialServerTimeMs?: number;
  inline?: boolean;
}

export function LiveClockWITA({ initialServerTimeMs, inline = false }: LiveClockWITAProps) {
  const [offsetMs] = useState<number>(() =>
    initialServerTimeMs ? initialServerTimeMs - Date.now() : 0
  );
  const [now, setNow] = useState<Date>(() =>
    new Date(Date.now() + offsetMs)
  );

  useEffect(() => {
    const id = setInterval(() => {
      const next = new Date(Date.now() + offsetMs);
      setNow((prev) =>
        Math.floor(prev.getTime() / 60_000) === Math.floor(next.getTime() / 60_000)
          ? prev
          : next
      );
    }, 15_000);
    return () => clearInterval(id);
  }, [offsetMs]);

  const jam = formatJamWITA(now);
  const hariTanggal = formatHariTanggalWITA(now);

  if (inline) {
    return (
      <span className="text-sm font-semibold text-ink tabular-nums">
        {jam} WITA <span className="mx-1.5 text-ink-muted">•</span> {hariTanggal}
      </span>
    );
  }

  return (
    <div className="text-right leading-tight">
      <div className="text-sm font-extrabold text-ink tabular-nums">
        {jam} WITA
      </div>
      <div className="text-xs font-medium text-ink-secondary whitespace-nowrap">
        {hariTanggal}
      </div>
    </div>
  );
}
