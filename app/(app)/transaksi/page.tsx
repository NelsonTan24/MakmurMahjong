import { prisma } from "@/lib/db/prisma";
import { requirePageAuth } from "@/lib/auth/session";
import { getSystemSettings } from "@/lib/db/helpers";
import { AppShell } from "@/components/layout/AppShell";
import { TransaksiClient, type TransactionRow } from "@/components/features/TransaksiClient";

export const dynamic = "force-dynamic";

export default async function TransaksiPage({
  searchParams,
}: {
  searchParams: Promise<{ select?: string }>;
}) {
  const user = await requirePageAuth("transaction:read");
  const now = new Date();
  const sp = await searchParams;

  const [rows, allCount, unpaidCount, paidCount, settings] = await Promise.all([
    prisma.transaction.findMany({
      where: { status: { not: "VOIDED" } },
      orderBy: [{ status: "desc" }, { createdAt: "desc" }],
      take: 15,
      include: {
        table: { select: { id: true, name: true, number: true } },
        customer: { select: { id: true, code: true, fullName: true, phone: true } },
        cashier: { select: { id: true, fullName: true } },
        reservation: {
          select: {
            id: true,
            code: true,
            startTime: true,
            endTime: true,
            tariffLabel: true,
          },
        },
      },
    }),
    prisma.transaction.count({ where: { status: { not: "VOIDED" } } }),
    prisma.transaction.count({ where: { status: "UNPAID" } }),
    prisma.transaction.count({ where: { status: "PAID" } }),
    getSystemSettings(),
  ]);

  const serialized: TransactionRow[] = rows.map((r) => ({
    id: r.id,
    code: r.code,
    durationMinutes: r.durationMinutes,
    tariffLabel: r.tariffLabel,
    tariffDetail: r.tariffDetail,
    subtotal: r.subtotal,
    addonTotal: r.addonTotal,
    addonNote: r.addonNote,
    discountAmount: r.discountAmount,
    discountReason: r.discountReason,
    totalAmount: r.totalAmount,
    status: r.status as TransactionRow["status"],
    paymentMethod: r.paymentMethod,
    paymentRef: r.paymentRef,
    cashReceived: r.cashReceived,
    changeAmount: r.changeAmount,
    paidAt: r.paidAt ? r.paidAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    table: r.table,
    customer: r.customer,
    cashier: r.cashier,
    reservation: r.reservation
      ? {
          id: r.reservation.id,
          code: r.reservation.code,
          startTime: r.reservation.startTime.toISOString(),
          endTime: r.reservation.endTime.toISOString(),
          tariffLabel: r.reservation.tariffLabel,
        }
      : null,
  }));

  return (
    <AppShell
      user={user}
      serverTimeMs={now.getTime()}
      title="Transaksi & Pembayaran"
      subtitle="Proses pembayaran manual (Tunai / Transfer) dan cetak struk pelanggan"
    >
      <TransaksiClient
        initialTransactions={serialized}
        initialCounts={{ all: allCount, unpaid: unpaidCount, paid: paidCount }}
        initialBusinessInfo={{
          name: settings.businessName,
          address: settings.businessAddress,
          footer: settings.receiptFooter,
        }}
        userRole={user.role}
        preselectedId={sp.select}
      />
    </AppShell>
  );
}
