import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { MakmurLogo } from "@/components/ui/MakmurLogo";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function ForbiddenPage() {
  const user = await getCurrentUser();
  const backHref = user ? "/dashboard" : "/";
  const backLabel = user ? "Kembali ke Dasbor" : "Kembali ke Halaman Masuk";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
      <div className="mb-6 rounded-2xl bg-sidebar px-6 py-4 shadow-[var(--shadow-raised)]">
        <MakmurLogo />
      </div>
      <div className="max-w-md rounded-2xl border border-line-subtle bg-surface p-8 shadow-[var(--shadow-floating)]">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rented-badge text-danger">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-extrabold text-ink">403 — Akses Ditolak</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Menu atau halaman ini khusus untuk peran tertentu (misalnya Pemilik). Hubungi Bapak Hendra jika Anda membutuhkan akses tambahan.
        </p>
        <Link
          href={backHref}
          className="tile-btn tile-btn-primary mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </Link>
      </div>
    </div>
  );
}
