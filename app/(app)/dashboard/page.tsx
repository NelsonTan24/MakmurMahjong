import { prisma } from "@/lib/db/prisma";
import { requirePageAuth } from "@/lib/auth/session";
import { getSystemSettings, syncReservationStatuses, toTariffConfig } from "@/lib/db/helpers";
import { isHappyHourNow } from "@/lib/tarif/hitungTarif";
import { formatTanggalInputWITA, parseWITAToUtc } from "@/lib/format";
import { AppShell } from "@/components/layout/AppShell";
import { DashboardClient, type DashboardPayload } from "@/components/features/DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requirePageAuth("dashboard:read");
  const now = new Date();
  await syncReservationStatuses(now);

  const todayWitaStr = formatTanggalInputWITA(now);
  const startOfDayUtc = parseWITAToUtc(todayWitaStr, "00:00");
  const endOfDayUtc = new Date(startOfDayUtc.getTime() + 24 * 3600_000);

  const [settings, tables, todayPaidAgg] = await Promise.all([
    getSystemSettings(),
    prisma.mahjongTable.findMany({
      orderBy: { number: "asc" },
      include: {
        reservations: {
          where: {
            status: { in: ["ACTIVE", "SCHEDULED"] },
            endTime: { gt: now },
          },
          orderBy: { startTime: "asc" },
          include: {
            customer: { select: { fullName: true } },
            transaction: { select: { id: true, code: true, status: true } },
          },
        },
      },
    }),
    prisma.transaction.aggregate({
      where: {
        status: "PAID",
        paidAt: { gte: startOfDayUtc, lt: endOfDayUtc },
      },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
  ]);

  const happyHourActive = isHappyHourNow(now, toTariffConfig(settings));

  const formattedTables: DashboardPayload["tables"] = tables.map((t) => {
    const activeRes = t.reservations.find(
      (r) =>
        r.startTime <= now &&
        r.endTime > now &&
        r.status !== "CANCELLED" &&
        r.status !== "NO_SHOW"
    );
    const nextRes = t.reservations.find(
      (r) => r.startTime > now && r.status === "SCHEDULED"
    );
    const computedStatus: "AVAILABLE" | "RESERVED" | "RENTED" | "MAINTENANCE" | "STOPPED" =
      !t.isActive
        ? "STOPPED"
        : t.status === "MAINTENANCE"
          ? "MAINTENANCE"
          : activeRes
            ? "RENTED"
            : nextRes
              ? "RESERVED"
              : "AVAILABLE";

    return {
      id: t.id,
      number: t.number,
      name: t.name,
      hourlyRate: t.hourlyRate,
      isActive: t.isActive,
      dbStatus: t.status as "AVAILABLE" | "MAINTENANCE",
      computedStatus,
      maintenanceNote: t.maintenanceNote,
      activeReservation: activeRes
        ? {
            id: activeRes.id,
            code: activeRes.code,
            customerName: activeRes.customer.fullName,
            startTime: activeRes.startTime.toISOString(),
            endTime: activeRes.endTime.toISOString(),
            durationMinutes: activeRes.durationMinutes,
            notes: activeRes.notes,
            transactionId: activeRes.transaction?.id ?? null,
            transactionCode: activeRes.transaction?.code ?? null,
            transactionStatus: activeRes.transaction?.status ?? null,
          }
        : null,
      nextReservation: nextRes
        ? {
            id: nextRes.id,
            code: nextRes.code,
            customerName: nextRes.customer.fullName,
            startTime: nextRes.startTime.toISOString(),
            endTime: nextRes.endTime.toISOString(),
            notes: nextRes.notes,
          }
        : null,
    };
  });

  const availableTables = formattedTables.filter((t) => t.computedStatus === "AVAILABLE");
  const reservedTables = formattedTables.filter((t) => t.computedStatus === "RESERVED");
  const rentedTables = formattedTables.filter((t) => t.computedStatus === "RENTED");
  const maintenanceTables = formattedTables.filter((t) => t.computedStatus === "MAINTENANCE");

  const initialData: DashboardPayload = {
    serverTimeMs: now.getTime(),
    happyHourActive,
    settings: {
      regularRate: settings.regularRate,
      happyHourRate: settings.happyHourRate,
      happyHourStart: settings.happyHourStart,
      happyHourEnd: settings.happyHourEnd,
    },
    stats: {
      totalTables: formattedTables.filter((t) => t.isActive).length,
      availableCount: availableTables.length,
      availableNames: availableTables.map((t) => t.name),
      reservedCount: reservedTables.length,
      reservedNames: reservedTables.map((t) => t.name),
      rentedCount: rentedTables.length,
      rentedNames: rentedTables.map((t) => t.name),
      maintenanceCount: maintenanceTables.length,
      maintenanceNames: maintenanceTables.map(
        (t) => `${t.name}${t.maintenanceNote ? ` (${t.maintenanceNote})` : ""}`
      ),
      todayIncome: todayPaidAgg._sum.totalAmount ?? 0,
      todayPaidCount: todayPaidAgg._count._all,
    },
    tables: formattedTables,
  };

  return (
    <AppShell
      user={user}
      serverTimeMs={now.getTime()}
      title="Dasbor & Ketersediaan Meja"
      subtitle="Pantau kondisi seluruh meja Mahjong secara langsung dari basis data"
    >
      <DashboardClient initialData={initialData} userRole={user.role} />
    </AppShell>
  );
}
