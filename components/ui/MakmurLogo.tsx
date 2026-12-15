import React from "react";

interface MakmurLogoProps {
  compact?: boolean;
}

export function MakmurLogo({ compact = false }: MakmurLogoProps) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface shadow-[0_2px_6px_rgba(0,0,0,0.25)]">
        <svg
          width="30"
          height="30"
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <g transform="translate(11 13) rotate(-8 12 16)">
            <rect
              x="0"
              y="0"
              width="21"
              height="30"
              rx="4"
              fill="#FFFFFF"
              stroke="#14452F"
              strokeWidth="3"
            />
            <circle cx="10.5" cy="15" r="5.2" fill="#B91C1C" />
            <circle cx="10.5" cy="15" r="2.2" fill="#FFFFFF" />
          </g>
          <g transform="translate(27 15) rotate(8 12 16)">
            <rect
              x="0"
              y="0"
              width="21"
              height="30"
              rx="4"
              fill="#FFFFFF"
              stroke="#14452F"
              strokeWidth="3"
            />
            <circle
              cx="10.5"
              cy="15"
              r="6"
              fill="none"
              stroke="#14452F"
              strokeWidth="2.5"
            />
            <circle cx="10.5" cy="15" r="2.6" fill="#B91C1C" />
          </g>
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="text-[17px] font-extrabold tracking-wide text-surface">
            MAKMUR
          </div>
          <div className="text-[10px] font-bold tracking-[0.22em] text-cream">
            — MAHJONG —
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-surface/75">
            Hotel Makmur, Tarakan
          </div>
        </div>
      )}
    </div>
  );
}
