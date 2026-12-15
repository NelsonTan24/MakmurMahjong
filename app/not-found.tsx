import Link from "next/link";
import { FileQuestion, ArrowLeft } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
      <div className="max-w-md rounded-2xl border border-line-subtle bg-surface p-8 shadow-[var(--shadow-floating)]">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-cream text-brand">
          <FileQuestion className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-extrabold text-ink">404 — Halaman Tidak Ditemukan</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Alamat yang Anda buka tidak tersedia di sistem Makmur Mahjong.
        </p>
        <Link
          href="/dashboard"
          className="tile-btn tile-btn-primary mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          Ke Dasbor Utama
        </Link>
      </div>
    </div>
  );
}
