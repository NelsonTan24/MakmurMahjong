import { prisma } from "@/lib/db/prisma";
import { withTableLock } from "@/lib/db/booking-lock";
import { generateNextCode, getSystemSettings, toTariffConfig } from "@/lib/db/helpers";
import { hitungTarif, validateOperatingHours } from "@/lib/tarif/hitungTarif";
import { formatJamWITA, formatTanggalWITA, parseWITAToUtc } from "@/lib/format";
import { writeAuditLog } from "@/lib/audit";

export class BookingError extends Error {
  status: number;
  conflict?: {
    reservationId: string;
    reservationCode: string;
    customerName: string;
    startJam: string;
    endJam: string;
    availableTableNames: string[];
  };

  constructor(
    message: string,
    status = 400,
    conflict?: BookingError["conflict"]
  ) {
    super(message);
    this.status = status;
    this.conflict = conflict;
  }
}

function assertHourlyDuration(durationMinutes: number) {
  if (!Number.isInteger(durationMinutes) || durationMinutes < 60 || durationMinutes % 60 !== 0) {
    throw new BookingError(
      "Durasi penyewaan harus menggunakan satuan jam penuh (minimal 1 jam / kelipatan 60 menit).",
      400
    );
  }
}

async function withSortedTableLocks<T>(tableIds: string[], fn: () => Promise<T>): Promise<T> {
  const sorted = Array.from(new Set(tableIds)).sort();
  const acquire = (idx: number): Promise<T> => {
    const tableId = sorted[idx];
    if (!tableId) return fn();
    return withTableLock(tableId, () => acquire(idx + 1));
  };
  return acquire(0);
}

export async function checkAvailabilityAndPrice(params: {
  tableId?: string;
  tableIds?: string[];
  date: string;
  startTime: string;
  durationMinutes: number;
  excludeReservationId?: string;
}) {
  assertHourlyDuration(params.durationMinutes);

  const selectedIds =
    params.tableIds && params.tableIds.length > 0
      ? Array.from(new Set(params.tableIds))
      : params.tableId
        ? [params.tableId]
        : [];

  if (selectedIds.length === 0) {
    throw new BookingError("Minimal satu meja wajib dipilih.", 400);
  }

  const settings = await getSystemSettings();
  const tariffConfig = toTariffConfig(settings);

  const selectedTables = await prisma.mahjongTable.findMany({
    where: { id: { in: selectedIds }, isActive: true },
    orderBy: { number: "asc" },
  });

  if (selectedTables.length !== selectedIds.length) {
    throw new BookingError("Sebagian meja tidak ditemukan atau tidak aktif.", 404);
  }

  const startUtc = parseWITAToUtc(params.date, params.startTime);
  const endUtc = new Date(startUtc.getTime() + params.durationMinutes * 60_000);

  const opHours = validateOperatingHours(startUtc, endUtc, tariffConfig);

  const tableTarifs = selectedTables.map((t) => ({
    tableId: t.id,
    tableName: t.name,
    tarif: hitungTarif(startUtc, endUtc, tariffConfig, t.hourlyRate),
  }));

  const firstTarif = tableTarifs[0]!.tarif;
  const combinedTotal = tableTarifs.reduce((sum, item) => sum + item.tarif.totalAmount, 0);
  const combinedTarif = {
    ...firstTarif,
    totalAmount: combinedTotal,
    formulaText:
      selectedTables.length > 1
        ? `${selectedTables.length} Meja × (${firstTarif.formulaText})`
        : firstTarif.formulaText,
  };

  const maintenanceTable = selectedTables.find((t) => t.status === "MAINTENANCE");
  if (maintenanceTable) {
    return {
      available: false,
      reason: `${maintenanceTable.name} sedang dalam perawatan (${maintenanceTable.maintenanceNote ?? "perbaikan"}).`,
      tarif: combinedTarif,
      tableCount: selectedTables.length,
      startUtc,
      endUtc,
      conflict: undefined,
      operatingHoursValid: opHours.valid,
      operatingHoursMessage: opHours.message,
      conflictingTableIds: [] as string[],
      activeTableIds: [] as string[],
      scheduledTableIds: [] as string[],
    };
  }

  // Find all overlapping reservations across ALL tables for real-time table status awareness
  const allOverlaps = await prisma.reservation.findMany({
    where: {
      id: params.excludeReservationId ? { not: params.excludeReservationId } : undefined,
      status: { notIn: ["CANCELLED", "NO_SHOW"] },
      startTime: { lt: endUtc },
      endTime: { gt: startUtc },
    },
    include: {
      customer: { select: { fullName: true } },
    },
  });

  const now = new Date();
  const conflictingTableIds = Array.from(new Set(allOverlaps.map((r) => r.tableId)));
  const activeTableIds = Array.from(
    new Set(
      allOverlaps
        .filter((r) => r.status === "ACTIVE" || (r.startTime <= now && r.endTime > now))
        .map((r) => r.tableId)
    )
  );
  const scheduledTableIds = Array.from(
    new Set(
      allOverlaps
        .filter((r) => r.status === "SCHEDULED" && r.startTime > now)
        .map((r) => r.tableId)
    )
  );

  const selectedSet = new Set(selectedIds);
  const conflictOnSelected = allOverlaps.find((r) => selectedSet.has(r.tableId));

  if (conflictOnSelected) {
    const conflictTable = selectedTables.find((t) => t.id === conflictOnSelected.tableId);
    const allActiveTables = await prisma.mahjongTable.findMany({
      where: { isActive: true, status: "AVAILABLE" },
      orderBy: { number: "asc" },
    });
    const busySet = new Set(conflictingTableIds);
    const availableTableNames = allActiveTables
      .filter((t) => !busySet.has(t.id))
      .map((t) => t.name);

    const statusLabel =
      conflictOnSelected.status === "ACTIVE" ||
      (conflictOnSelected.startTime <= now && conflictOnSelected.endTime > now)
        ? "sedang digunakan"
        : "sudah dipesan";

    return {
      available: false,
      reason: `${conflictTable?.name ?? "Meja"} ${statusLabel} oleh ${conflictOnSelected.customer.fullName} pada pukul ${formatJamWITA(conflictOnSelected.startTime)} – ${formatJamWITA(conflictOnSelected.endTime)} WITA.`,
      tarif: combinedTarif,
      tableCount: selectedTables.length,
      startUtc,
      endUtc,
      operatingHoursValid: opHours.valid,
      operatingHoursMessage: opHours.message,
      conflictingTableIds,
      activeTableIds,
      scheduledTableIds,
      conflict: {
        reservationId: conflictOnSelected.id,
        reservationCode: conflictOnSelected.code,
        customerName: conflictOnSelected.customer.fullName,
        startJam: formatJamWITA(conflictOnSelected.startTime),
        endJam: formatJamWITA(conflictOnSelected.endTime),
        availableTableNames,
      },
    };
  }

  return {
    available: opHours.valid,
    reason: opHours.valid ? undefined : opHours.message,
    tarif: combinedTarif,
    tableCount: selectedTables.length,
    startUtc,
    endUtc,
    operatingHoursValid: opHours.valid,
    operatingHoursMessage: opHours.message,
    conflictingTableIds,
    activeTableIds,
    scheduledTableIds,
    conflict: undefined,
  };
}

export async function createMultiTableReservationsAtomic(params: {
  customerId: string;
  tableIds: string[];
  date: string;
  startTime: string;
  durationMinutes: number;
  notes?: string | null;
  actorUserId: string;
  allowPastForTest?: boolean;
}) {
  assertHourlyDuration(params.durationMinutes);
  const uniqueTableIds = Array.from(new Set(params.tableIds));
  if (uniqueTableIds.length === 0) {
    throw new BookingError("Minimal satu meja wajib dipilih.", 400);
  }

  return withSortedTableLocks(uniqueTableIds, async () => {
    const settings = await getSystemSettings();
    const tariffConfig = toTariffConfig(settings);

    const startUtc = parseWITAToUtc(params.date, params.startTime);
    const endUtc = new Date(startUtc.getTime() + params.durationMinutes * 60_000);
    const now = new Date();

    if (!params.allowPastForTest && endUtc <= now) {
      throw new BookingError("Waktu pemesanan tidak boleh di masa lalu.", 400);
    }

    const opHours = validateOperatingHours(startUtc, endUtc, tariffConfig);
    if (!opHours.valid) {
      throw new BookingError(opHours.message ?? "Di luar jam operasional.", 400);
    }

    const customer = await prisma.customer.findUnique({
      where: { id: params.customerId },
    });
    if (!customer || customer.isDeleted) {
      throw new BookingError("Pelanggan tidak ditemukan.", 404);
    }

    const normalizedNotes = params.notes?.trim() ? params.notes.trim() : null;

    const createdItems = await prisma.$transaction(
      async (tx) => {
        const tables = await tx.mahjongTable.findMany({
          where: { id: { in: uniqueTableIds }, isActive: true },
          orderBy: { number: "asc" },
        });

        if (tables.length !== uniqueTableIds.length) {
          throw new BookingError("Sebagian meja tidak ditemukan atau tidak aktif.", 404);
        }

        const maint = tables.find((t) => t.status === "MAINTENANCE");
        if (maint) {
          throw new BookingError(
            `${maint.name} sedang dalam status Perawatan dan tidak dapat dipesan.`,
            409
          );
        }

        const overlap = await tx.reservation.findFirst({
          where: {
            tableId: { in: uniqueTableIds },
            status: { notIn: ["CANCELLED", "NO_SHOW"] },
            startTime: { lt: endUtc },
            endTime: { gt: startUtc },
          },
          include: {
            customer: { select: { fullName: true } },
            table: { select: { name: true } },
          },
        });

        if (overlap) {
          throw new BookingError(
            `Jadwal bentrok! ${overlap.table.name} sudah dipesan oleh ${overlap.customer.fullName} pada ${formatJamWITA(overlap.startTime)}–${formatJamWITA(overlap.endTime)} WITA.`,
            409,
            {
              reservationId: overlap.id,
              reservationCode: overlap.code,
              customerName: overlap.customer.fullName,
              startJam: formatJamWITA(overlap.startTime),
              endJam: formatJamWITA(overlap.endTime),
              availableTableNames: [],
            }
          );
        }

        const initialStatus = startUtc <= now && endUtc > now ? "ACTIVE" : "SCHEDULED";
        const hoursText = `${params.durationMinutes / 60} Jam`;

        const results: Array<{
          reservation: Awaited<ReturnType<typeof tx.reservation.create>>;
          transaction: Awaited<ReturnType<typeof tx.transaction.create>>;
          tableName: string;
        }> = [];

        for (const table of tables) {
          const tarif = hitungTarif(startUtc, endUtc, tariffConfig, table.hourlyRate);
          const resCode = await generateNextCode("reservation", tx);
          const trxCode = await generateNextCode("transaction", tx);

          const reservation = await tx.reservation.create({
            data: {
              code: resCode,
              tableId: table.id,
              customerId: customer.id,
              createdById: params.actorUserId,
              startTime: startUtc,
              endTime: endUtc,
              durationMinutes: params.durationMinutes,
              status: initialStatus,
              tariffLabel: tarif.tariffLabel,
              happyHourMinutes: tarif.happyHourMinutes,
              regularMinutes: tarif.regularMinutes,
              happyHourRate: tarif.happyHourRate,
              regularRate: tarif.regularRate,
              estimatedTotal: tarif.totalAmount,
              notes: normalizedNotes,
            },
            include: {
              table: true,
              customer: true,
            },
          });

          const shortTag =
            tarif.tariffLabel === "Happy Hour"
              ? "HH"
              : tarif.tariffLabel === "Reguler"
                ? "Reg"
                : "Campuran";

          const transaction = await tx.transaction.create({
            data: {
              code: trxCode,
              reservationId: reservation.id,
              tableId: table.id,
              customerId: customer.id,
              cashierId: params.actorUserId,
              durationMinutes: params.durationMinutes,
              tariffLabel: `${hoursText} (${shortTag})`,
              tariffDetail: tarif.badgeText,
              subtotal: tarif.totalAmount,
              totalAmount: tarif.totalAmount,
              status: "UNPAID",
            },
          });

          results.push({ reservation, transaction, tableName: table.name });
        }

        return results;
      },
      { timeout: 15000 }
    );

    for (const item of createdItems) {
      await writeAuditLog({
        userId: params.actorUserId,
        action: "RESERVATION_CREATED",
        entityType: "Reservation",
        entityId: item.reservation.id,
        summary: `Membuat ${item.reservation.code} (${item.tableName}, ${customer.fullName}, ${formatTanggalWITA(startUtc)} ${formatJamWITA(startUtc)}–${formatJamWITA(endUtc)} WITA)`,
      });
    }

    return {
      reservation: createdItems[0]!.reservation,
      transaction: createdItems[0]!.transaction,
      reservations: createdItems.map((i) => i.reservation),
      transactions: createdItems.map((i) => i.transaction),
    };
  });
}

export async function createReservationAtomic(params: {
  customerId: string;
  tableId: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  notes?: string | null;
  actorUserId: string;
  allowPastForTest?: boolean;
}) {
  const result = await createMultiTableReservationsAtomic({
    customerId: params.customerId,
    tableIds: [params.tableId],
    date: params.date,
    startTime: params.startTime,
    durationMinutes: params.durationMinutes,
    notes: params.notes,
    actorUserId: params.actorUserId,
    allowPastForTest: params.allowPastForTest,
  });
  return {
    reservation: result.reservation,
    transaction: result.transaction,
  };
}
