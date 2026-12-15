import { prisma } from "@/lib/db/prisma";
import { requirePageAuth } from "@/lib/auth/session";
import { syncReservationStatuses } from "@/lib/db/helpers";
import { AppShell } from "@/components/layout/AppShell";
import { PemesananClient, type ReservationItem } from "@/components/features/PemesananClient";

export const dynamic = "force-dynamic";

export default async function PemesananPage({
  searchParams,
}: {
  searchParams: Promise<{ tableId?: string }>;
}) {
  const user = await requirePageAuth("reservation:read");
  const now = new Date();
  await syncReservationStatuses(now);

  const [reservations, pendingCancelRequests, tables, customers, sp] = await Promise.all([
    prisma.reservation.findMany({
      where: { status: { not: "CANCELLED" } },
      orderBy: { startTime: "desc" },
      include: {
        table: { select: { id: true, number: true, name: true, status: true } },
        customer: { select: { id: true, code: true, fullName: true, phone: true } },
        transaction: { select: { id: true, code: true, status: true, totalAmount: true } },
      },
    }),
    prisma.reservation.findMany({
      where: {
        cancelRequestStatus: "PENDING",
        status: { not: "CANCELLED" },
      },
      orderBy: { cancelRequestedAt: "asc" },
      include: {
        table: { select: { id: true, number: true, name: true, status: true } },
        customer: { select: { id: true, code: true, fullName: true, phone: true } },
        transaction: { select: { id: true, code: true, status: true, totalAmount: true } },
      },
    }),
    prisma.mahjongTable.findMany({
      where: { isActive: true },
      orderBy: { number: "asc" },
      select: { id: true, number: true, name: true, status: true, hourlyRate: true },
    }),
    prisma.customer.findMany({
      where: { isDeleted: false },
      orderBy: { fullName: "asc" },
      select: { id: true, code: true, fullName: true, phone: true },
    }),
    searchParams,
  ]);

  const mapItem = (r: (typeof reservations)[number]): ReservationItem => ({
    id: r.id,
    code: r.code,
    tableId: r.tableId,
    customerId: r.customerId,
    startTime: r.startTime.toISOString(),
    endTime: r.endTime.toISOString(),
    durationMinutes: r.durationMinutes,
    status: r.status as ReservationItem["status"],
    tariffLabel: r.tariffLabel,
    estimatedTotal: r.estimatedTotal,
    notes: r.notes,
    cancelReason: r.cancelReason,
    cancelRequestStatus: r.cancelRequestStatus as ReservationItem["cancelRequestStatus"],
    cancelRequestedAt: r.cancelRequestedAt ? r.cancelRequestedAt.toISOString() : null,
    cancelDecisionNote: r.cancelDecisionNote,
    table: r.table,
    customer: r.customer,
    transaction: r.transaction,
  });

  return (
    <AppShell
      user={user}
      serverTimeMs={now.getTime()}
      title="Pemesanan & Penjadwalan"
      subtitle="Catat reservasi meja dengan validasi anti pemesanan ganda otomatis"
    >
      <PemesananClient
        initialReservations={reservations.map(mapItem)}
        initialPendingCancelRequests={pendingCancelRequests.map(mapItem)}
        initialTables={tables}
        initialCustomers={customers}
        initialServerTimeMs={now.getTime()}
        userRole={user.role}
        preselectedTableId={sp.tableId}
      />
    </AppShell>
  );
}
