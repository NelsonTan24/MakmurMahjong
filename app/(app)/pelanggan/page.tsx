import { prisma } from "@/lib/db/prisma";
import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/AppShell";
import { PelangganClient, type CustomerRow } from "@/components/features/PelangganClient";

export const dynamic = "force-dynamic";

export default async function PelangganPage() {
  const user = await requirePageAuth("customer:read");
  const now = new Date();

  const [total, rows] = await Promise.all([
    prisma.customer.count({ where: { isDeleted: false } }),
    prisma.customer.findMany({
      where: { isDeleted: false },
      orderBy: { createdAt: "asc" },
      take: 15,
      include: {
        _count: {
          select: {
            transactions: { where: { status: { not: "VOIDED" } } },
          },
        },
      },
    }),
  ]);

  const initialCustomers: CustomerRow[] = rows.map((c) => ({
    id: c.id,
    code: c.code,
    fullName: c.fullName,
    phone: c.phone,
    phoneNormalized: c.phoneNormalized,
    address: c.address,
    notes: c.notes,
    totalVisits: c._count.transactions,
  }));

  return (
    <AppShell
      user={user}
      serverTimeMs={now.getTime()}
      title="Data Pelanggan"
      subtitle="Simpan nama, nomor telepon, riwayat sewa, serta alamat (opsional)"
    >
      <PelangganClient
        initialCustomers={initialCustomers}
        initialTotal={total}
        userRole={user.role}
      />
    </AppShell>
  );
}
