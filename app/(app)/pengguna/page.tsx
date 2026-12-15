import { prisma } from "@/lib/db/prisma";
import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/AppShell";
import { PenggunaClient, type UserRow } from "@/components/features/PenggunaClient";

export const dynamic = "force-dynamic";

export default async function PenggunaPage() {
  const user = await requirePageAuth("user:manage");
  const now = new Date();

  const rows = await prisma.user.findMany({
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      fullName: true,
      username: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      _count: {
        select: {
          cashierTransactions: { where: { status: "PAID" } },
        },
      },
    },
  });

  const initialUsers: UserRow[] = rows.map((u) => ({
    id: u.id,
    code: u.code,
    fullName: u.fullName,
    username: u.username,
    role: u.role as UserRow["role"],
    isActive: u.isActive,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
    paidTransactionCount: u._count.cashierTransactions,
  }));

  return (
    <AppShell
      user={user}
      serverTimeMs={now.getTime()}
      title="Manajemen Pengguna"
      subtitle="Kelola akun Pemilik dan Karyawan (Kasir / Resepsionis)"
    >
      <PenggunaClient initialUsers={initialUsers} currentUserId={user.id} />
    </AppShell>
  );
}
