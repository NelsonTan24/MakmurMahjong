"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
      <div className="max-w-md rounded-2xl border border-line-subtle bg-surface p-8 shadow-[var(--shadow-floating)]">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rented-badge text-danger">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-extrabold text-ink">Terjadi Gangguan Sistem</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Maaf, terjadi kesalahan saat memproses halaman ini. Data transaksi Anda tetap aman.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button onClick={reset}>
            <RotateCcw className="h-4 w-4" />
            Muat Ulang
          </Button>
          <Link
            href="/dashboard"
            className="tile-btn tile-btn-outline inline-flex min-h-[44px] items-center rounded-xl border border-line-input px-4 py-2 text-sm font-semibold text-ink"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
