"use client";

import React, { useCallback, useState } from "react";
import { Info, Plus, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatTanggalWITA } from "@/lib/format";
import { getRoleLabel } from "@/lib/auth/permissions";

export interface UserRow {
  id: string;
  code: string;
  fullName: string;
  username: string;
  role: "OWNER" | "MANAGER" | "CASHIER" | "GAME_MASTER";
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  paidTransactionCount: number;
}

export function PenggunaClient({
  initialUsers,
  currentUserId,
}: {
  initialUsers: UserRow[];
  currentUserId: string;
}) {
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserRow[]>(initialUsers);

  // Add User Modal
  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<UserRow["role"]>("CASHIER");
  const [password, setPassword] = useState("");
  const [addSubmitting, setAddSubmitting] = useState(false);

  // Toggle Confirmation Modal
  const [toggleTarget, setToggleTarget] = useState<UserRow | null>(null);
  const [toggleSubmitting, setToggleSubmitting] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetSubmitting, setResetSubmitting] = useState(false);

  const refreshUsers = useCallback(async () => {
    const res = await fetch("/api/users", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as { users: UserRow[] };
      setUsers(json.users);
    }
  }, []);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddSubmitting(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          username,
          role,
          password,
          mustChangePassword: true,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal membuat akun.", "error");
        return;
      }
      showToast(`Akun ${fullName} berhasil dibuat.`, "success");
      setAddOpen(false);
      setFullName("");
      setUsername("");
      setPassword("");
      await refreshUsers();
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    setToggleSubmitting(true);
    try {
      const res = await fetch(`/api/users/${toggleTarget.id}/toggle`, {
        method: "POST",
      });
      const json = (await res.json()) as { error?: string; isActive?: boolean };
      if (!res.ok) {
        showToast(json.error ?? "Gagal mengubah status akun.", "error");
        return;
      }
      showToast(
        json.isActive
          ? `Akun ${toggleTarget.fullName} diaktifkan kembali.`
          : `Akun ${toggleTarget.fullName} dinonaktifkan & sesi dicabut.`,
        "success"
      );
      setToggleTarget(null);
      await refreshUsers();
    } finally {
      setToggleSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetSubmitting(true);
    try {
      const res = await fetch(`/api/users/${resetTarget.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: resetPassword }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal mereset password.", "error");
        return;
      }
      showToast(
        `Password ${resetTarget.fullName} direset. Pengguna wajib mengganti password saat login berikutnya.`,
        "success"
      );
      setResetTarget(null);
      setResetPassword("");
    } finally {
      setResetSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Blue Info Banner matching Frame 09 */}
      <div className="rounded-2xl border border-info-border bg-info-bg p-5 text-info-text shadow-[var(--shadow-flat)]">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-info-heading" />
          <div className="space-y-2 text-xs leading-relaxed">
            <h2 className="text-sm font-extrabold text-info-heading">
              Kegunaan Menu &amp; Konsekuensi Menonaktifkan Akun Karyawan
            </h2>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                <strong>Akses Login Diblokir Otomatis:</strong> Karyawan yang dinonaktifkan (misalnya cuti panjang atau resign) langsung tidak dapat masuk ke sistem.
              </li>
              <li>
                <strong>Riwayat Transaksi Tetap Aman:</strong> Seluruh data reservasi, pembayaran, dan buku kas yang pernah dicatat tidak akan terhapus demi jejak audit.
              </li>
              <li>
                <strong>Bisa Diaktifkan Kembali:</strong> Owner dapat mengaktifkan kembali akun kapan saja melalui tombol <strong>Aktifkan</strong>.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Header + Add Account CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-ink">
          Daftar Akun Pengguna Sistem ({users.length} Akun)
        </h2>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Tambah Akun Baru
        </Button>
      </div>

      {/* Users Table */}
      <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line-subtle bg-muted text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                <th className="px-3 py-3">ID Akun</th>
                <th className="px-3 py-3">Nama Lengkap</th>
                <th className="px-3 py-3">Username</th>
                <th className="px-3 py-3">Role / Hak Akses</th>
                <th className="px-3 py-3">Aktivitas</th>
                <th className="px-3 py-3">Status Akun</th>
                <th className="px-3 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle">
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <tr key={u.id} className="hover:bg-muted/50">
                    <td className="px-3 py-4 font-bold text-ink">{u.code}</td>
                    <td className="px-3 py-4">
                      <div className="font-bold text-ink">{u.fullName}</div>
                      <div className="mt-0.5 text-[11px] text-ink-secondary">
                        Dibuat: {formatTanggalWITA(u.createdAt)}
                      </div>
                    </td>
                    <td className="px-3 py-4 font-semibold text-ink">
                      {u.username}
                    </td>
                    <td className="px-3 py-4 font-semibold text-ink">
                      {getRoleLabel(u.role)}
                    </td>
                    <td className="px-3 py-4 text-ink-secondary">
                      <div>{u.paidTransactionCount} transaksi</div>
                      <div className="text-[11px]">
                        Login:{" "}
                        {u.lastLoginAt
                          ? formatTanggalWITA(u.lastLoginAt)
                          : "Belum pernah"}
                      </div>
                    </td>
                    <td className="px-3 py-4">
                      {u.isActive ? (
                        <Badge tone="green">Aktif</Badge>
                      ) : (
                        <Badge tone="red">Nonaktif</Badge>
                      )}
                    </td>
                    <td className="px-3 py-4 text-right">
                      {isSelf ? (
                        <span className="font-bold text-ink-secondary">
                          Akun Anda
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setResetTarget(u);
                              setResetPassword("");
                            }}
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Reset PW
                          </Button>
                          {u.isActive ? (
                            <Button
                              size="sm"
                              variant="outline-red"
                              onClick={() => setToggleTarget(u)}
                            >
                              Nonaktifkan
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline-green"
                              onClick={() => setToggleTarget(u)}
                            >
                              Aktifkan
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Tambah Akun Baru */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Tambah Akun Pengguna Baru"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleAddUser(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Nama Lengkap <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              placeholder="Contoh: Rina Kartika"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Username <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="Contoh: rina"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Role / Hak Akses <span className="text-danger">*</span>
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRow["role"])}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            >
              <option value="CASHIER">Kasir / Resepsionis</option>
              <option value="GAME_MASTER">Game Master (Staf Lantai)</option>
              <option value="MANAGER">Manajer</option>
              <option value="OWNER">Owner / Pemilik</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Password Awal <span className="text-danger">*</span>
            </label>
            <input
              type="password"
              required
              minLength={6}
              placeholder="Minimal 6 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            />
            <p className="mt-1 text-[11px] text-ink-secondary">
              Karyawan akan diminta mengganti password saat login pertama.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={addSubmitting}>
              Simpan Akun
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Konfirmasi Aktif / Nonaktif */}
      <Modal
        open={toggleTarget !== null}
        onClose={() => setToggleTarget(null)}
        title={
          toggleTarget?.isActive
            ? `Nonaktifkan Akun ${toggleTarget.fullName}?`
            : `Aktifkan Kembali ${toggleTarget?.fullName ?? ""}?`
        }
        maxWidthClass="max-w-md"
      >
        {toggleTarget && (
          <div className="space-y-4 text-xs leading-relaxed text-ink-secondary">
            {toggleTarget.isActive ? (
              <p>
                Menonaktifkan akun <strong>{toggleTarget.fullName}</strong> (@
                {toggleTarget.username}) akan langsung memblokir akses login dan mencabut sesi yang sedang aktif. Riwayat transaksi tetap terjaga untuk audit.
              </p>
            ) : (
              <p>
                Akun <strong>{toggleTarget.fullName}</strong> akan dapat masuk kembali ke sistem menggunakan password yang terdaftar.
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setToggleTarget(null)}>
                Kembali
              </Button>
              <Button
                variant={toggleTarget.isActive ? "danger" : "primary"}
                loading={toggleSubmitting}
                onClick={() => void handleConfirmToggle()}
              >
                {toggleTarget.isActive ? "Ya, Nonaktifkan" : "Ya, Aktifkan"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Reset Password */}
      <Modal
        open={resetTarget !== null}
        onClose={() => setResetTarget(null)}
        title={`Reset Password — ${resetTarget?.fullName ?? ""}`}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Password Sementara Baru <span className="text-danger">*</span>
            </label>
            <input
              type="password"
              required
              minLength={6}
              placeholder="Minimal 6 karakter"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetTarget(null)}>
              Batal
            </Button>
            <Button type="submit" loading={resetSubmitting}>
              Reset Password
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
