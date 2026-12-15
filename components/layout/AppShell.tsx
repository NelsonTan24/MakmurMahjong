"use client";

import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  CalendarDays,
  ReceiptText,
  Wallet,
  Users,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  KeyRound,
} from "lucide-react";
import { clsx } from "clsx";
import { MakmurLogo } from "@/components/ui/MakmurLogo";
import { LiveClockWITA } from "@/components/ui/LiveClockWITA";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import {
  can,
  getInitials,
  getRoleLabel,
  type Permission,
  type RoleType,
} from "@/lib/auth/permissions";

export interface ShellUser {
  id: string;
  code: string;
  fullName: string;
  username: string;
  role: RoleType;
  mustChangePassword: boolean;
}

interface NavItem {
  href: string;
  label: string;
  permission: Permission;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dasbor & Meja", permission: "dashboard:read", icon: LayoutGrid },
  { href: "/pemesanan", label: "Pemesanan & Jadwal", permission: "reservation:read", icon: CalendarDays },
  { href: "/transaksi", label: "Transaksi & Bayar", permission: "transaction:read", icon: ReceiptText },
  { href: "/buku-kas", label: "Buku Kas (Debit/Kredit)", permission: "cashbook:read", icon: Wallet },
  { href: "/pelanggan", label: "Data Pelanggan", permission: "customer:read", icon: Users },
  { href: "/pengguna", label: "Manajemen Pengguna", permission: "user:manage", icon: ShieldCheck },
];

interface AppShellProps {
  user: ShellUser;
  serverTimeMs: number;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AppShell({
  user,
  serverTimeMs,
  title,
  subtitle,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);

  const [pwModalOpen, setPwModalOpen] = useState(user.mustChangePassword);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSubmitting, setPwSubmitting] = useState(false);

  const [idleWarningOpen, setIdleWarningOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const idleWarningRef = useRef(false);

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => can(user.role, item.permission)),
    [user.role]
  );

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch {
      setLoggingOut(false);
    }
  }, [loggingOut, router]);

  // 30-minute idle timeout with 28-minute warning (throttled activity listener)
  useEffect(() => {
    let warnTimer: ReturnType<typeof setTimeout>;
    let logoutTimer: ReturnType<typeof setTimeout>;
    let lastResetAt = 0;

    const scheduleTimers = () => {
      clearTimeout(warnTimer);
      clearTimeout(logoutTimer);
      if (idleWarningRef.current) {
        idleWarningRef.current = false;
        setIdleWarningOpen(false);
      }
      warnTimer = setTimeout(() => {
        idleWarningRef.current = true;
        setIdleWarningOpen(true);
      }, 28 * 60 * 1000);
      logoutTimer = setTimeout(() => {
        void handleLogout();
      }, 30 * 60 * 1000);
    };

    const resetTimers = () => {
      const now = Date.now();
      if (now - lastResetAt < 5_000 && !idleWarningRef.current) return;
      lastResetAt = now;
      scheduleTimers();
    };

    const events = ["mousedown", "keydown", "touchstart", "scroll"] as const;
    events.forEach((ev) => window.addEventListener(ev, resetTimers, { passive: true }));
    scheduleTimers();

    return () => {
      clearTimeout(warnTimer);
      clearTimeout(logoutTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimers));
    };
  }, [handleLogout]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSubmitting(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error ?? "Gagal mengubah kata sandi.", "error");
        return;
      }
      showToast("Kata sandi berhasil diperbarui.", "success");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwModalOpen(false);
      router.refresh();
    } finally {
      setPwSubmitting(false);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-sidebar felt-texture px-4 py-5 text-surface">
      <div>
        <div className="mb-7 px-1">
          <MakmurLogo />
        </div>

        <nav aria-label="Menu Utama" className="flex flex-col gap-1.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={clsx(
                  "flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream",
                  active
                    ? "bg-cream text-brand shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_3px_0_#D9C68A]"
                    : "text-surface/90 hover:bg-sidebar-card hover:text-surface"
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-6 space-y-3 border-t border-sidebar-border/60 pt-4">
        <button
          type="button"
          onClick={() => setPwModalOpen(true)}
          title="Klik untuk ganti kata sandi"
          className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-sidebar-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cream text-xs font-extrabold text-brand">
            {getInitials(user.fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-surface">
              {user.fullName}
            </div>
            <div className="truncate text-xs text-surface/75">
              {getRoleLabel(user.role)}
            </div>
          </div>
          <KeyRound className="h-4 w-4 shrink-0 text-surface/65" aria-hidden="true" />
        </button>

        <Button
          variant="danger"
          fullWidth
          loading={loggingOut}
          onClick={() => void handleLogout()}
          aria-label="Keluar dari sistem"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Keluar
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-[252px] lg:shrink-0">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/50 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[264px] max-w-[85vw] h-full shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Tutup menu"
              className="absolute right-3 top-4 rounded-lg bg-sidebar-card p-2 text-surface"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line-subtle bg-surface/95 backdrop-blur-sm px-4 py-3.5 sm:px-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Buka menu navigasi"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line-input bg-surface text-ink lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-[22px]">
                  {title}
                </h1>
                <p className="text-xs font-medium text-ink-secondary sm:text-sm">
                  {subtitle}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="hidden sm:block pl-1">
                <LiveClockWITA initialServerTimeMs={serverTimeMs} />
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 sm:px-7 sm:py-6">{children}</main>
      </div>

      {/* Change Password Modal */}
      <Modal
        open={pwModalOpen}
        onClose={() => {
          if (!user.mustChangePassword) setPwModalOpen(false);
        }}
        title={user.mustChangePassword ? "Wajib Ganti Kata Sandi Awal" : "Ganti Kata Sandi Akun"}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-4">
          {user.mustChangePassword && (
            <div className="rounded-xl border border-maint-border bg-maint-bg p-3 text-xs text-maint-text">
              Untuk keamanan, silakan ganti kata sandi sementara Anda sebelum melanjutkan.
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Kata Sandi Saat Ini <span className="text-danger">*</span>
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Kata Sandi Baru <span className="text-danger">*</span>
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Konfirmasi Kata Sandi Baru <span className="text-danger">*</span>
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            {!user.mustChangePassword && (
              <Button variant="outline" onClick={() => setPwModalOpen(false)}>
                Batal
              </Button>
            )}
            <Button type="submit" loading={pwSubmitting}>
              Simpan Kata Sandi
            </Button>
          </div>
        </form>
      </Modal>

      {/* Idle Timeout Warning Modal */}
      <Modal
        open={idleWarningOpen}
        onClose={() => setIdleWarningOpen(false)}
        title="Sesi Hampir Berakhir"
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm text-ink-secondary">
          Anda tidak aktif selama hampir 30 menit. Demi keamanan sistem kasir, sesi akan otomatis keluar dalam 2 menit.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => void handleLogout()}>
            Keluar Sekarang
          </Button>
          <Button onClick={() => setIdleWarningOpen(false)}>
            Tetap Masuk
          </Button>
        </div>
      </Modal>
    </div>
  );
}
