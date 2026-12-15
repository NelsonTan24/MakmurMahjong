"use client";

import React, { useState } from "react";
import { Clock, LogIn, ShieldCheck, AlertCircle } from "lucide-react";
import { MakmurLogo } from "@/components/ui/MakmurLogo";
import { LiveClockWITA } from "@/components/ui/LiveClockWITA";
import { Button } from "@/components/ui/Button";

interface LoginClientProps {
  serverTimeMs: number;
  expiredSession: boolean;
  nextPath?: string;
}

export function LoginClient({
  serverTimeMs,
  expiredSession,
  nextPath,
}: LoginClientProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(
    expiredSession ? "Sesi Anda telah berakhir. Silakan masuk kembali." : null
  );
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as {
        error?: string;
        redirectTo?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Gagal masuk. Periksa kembali nama pengguna dan kata sandi.");
        return;
      }

      const target =
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : (data.redirectTo ?? "/dashboard");

      window.location.assign(target);
    } catch {
      setError("Tidak dapat terhubung ke server. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      {/* Top Bar */}
      <header className="border-b border-line-subtle bg-surface px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-ink">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-brand" aria-hidden="true" />
              <span className="text-sm font-bold text-ink">Makmur Mahjong Tarakan</span>
              <span className="text-ink-muted">•</span>
              <LiveClockWITA initialServerTimeMs={serverTimeMs} inline />
            </div>
          </div>
        </div>
      </header>

      {/* Main Centered Split Card */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-12">
        <div className="login-board-perspective w-full max-w-[920px]">
          <div className="grid overflow-hidden rounded-3xl border border-line-subtle bg-surface shadow-[var(--shadow-modal)] md:grid-cols-12">
            {/* Left Green Felt Mahjong Board */}
            <div className="login-board-tilt bg-sidebar felt-texture p-7 text-surface md:col-span-5 md:p-8 flex flex-col justify-between gap-5">
              <div>
                <MakmurLogo />
                <p className="mt-5 text-sm leading-relaxed text-surface/85">
                  Sistem manajemen penyewaan meja Mahjong internal yang terstruktur, anti pemesanan ganda, dan nyaman digunakan oleh Pemilik maupun Kasir.
                </p>

                <div className="mt-5 rounded-2xl border border-sidebar-border bg-sidebar-card p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  <div className="text-xs font-semibold text-surface/75">
                    Lokasi &amp; Jam Operasional
                  </div>
                  <div className="mt-1 text-sm font-bold text-surface">
                    Jl. J. Sudirman (Hotel Makmur), Tarakan
                  </div>
                  <div className="mt-1.5 space-y-0.5 text-xs text-surface/85">
                    <div>Senin–Jumat: 10.00–22.00 WITA</div>
                    <div>Sabtu–Minggu: 10.00–23.00 WITA</div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-cream-border/70 bg-cream p-4 text-ink shadow-[0_3px_0_#D9C68A]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold tracking-wide text-brand">
                    PROMO HAPPY HOUR
                  </span>
                  <span className="rounded-lg bg-brand px-2.5 py-1 text-xs font-bold text-surface">
                    Rp30.000/jam
                  </span>
                </div>
                <div className="mt-2 text-sm font-extrabold text-ink">
                  Senin – Jumat, 10.00 – 17.00 WITA
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  Tarif seragam semua meja Rp50.000/jam • Game Master siap bantu pemula.
                </p>
              </div>
            </div>

            {/* Right Login Form */}
            <div className="p-7 sm:p-10 md:col-span-7 flex flex-col justify-center">
              <h1 className="text-2xl font-extrabold tracking-tight text-ink">
                Masuk Sistem Internal
              </h1>
              <p className="mt-1 text-sm text-ink-secondary">
                Masukkan akun Pemilik, Manajer, Kasir, atau Game Master yang terdaftar pada sistem.
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-xl border border-rented-border bg-rented-bg px-3.5 py-3 text-xs font-semibold text-rented-text"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="mb-1.5 block text-xs font-bold text-ink"
                  >
                    Nama Pengguna
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    required
                    placeholder="Contoh: hendra atau budi"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-line-input bg-surface px-4 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1.5 block text-xs font-bold text-ink"
                  >
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      placeholder="Masukkan kata sandi Anda"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-line-input bg-surface pl-4 pr-24 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-bold text-brand hover:bg-avail-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      {showPassword ? "Sembunyikan" : "Tampilkan"}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  fullWidth
                  loading={loading}
                  className="mt-2"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Masuk Sistem
                </Button>
              </form>

              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-line-subtle bg-muted px-4 py-3 text-xs text-ink-secondary">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                <span>
                  Akses terbatas khusus karyawan &amp; pemilik aktif. Hubungi Pemilik jika akun belum terdaftar atau terkunci.
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
