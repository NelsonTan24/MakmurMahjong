import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { withTableLock } from "@/lib/db/booking-lock";
import { getSystemSettings, toTariffConfig } from "@/lib/db/helpers";
import { hitungTarif, validateOperatingHours } from "@/lib/tarif/hitungTarif";
import { updateReservationSchema } from "@/lib/validators/schemas";
import { formatJamWITA, parseWITAToUtc } from "@/lib/format";
import { writeAuditLog } from "@/lib/audit";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("reservation:write");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body: unknown = await req.json();
  const parsed = updateReservationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data perubahan jadwal tidak valid." },
      { status: 400 }
    );
  }

  const existing = await prisma.reservation.findUnique({
    where: { id },
    include: { transaction: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Reservasi tidak ditemukan." }, { status: 404 });
  }
  if (existing.status === "CANCELLED" || existing.status === "NO_SHOW") {
    return NextResponse.json(
      { error: "Reservasi yang sudah dibatalkan tidak dapat diubah." },
      { status: 400 }
    );
  }
  const nowCheck = new Date();
  if (
    existing.status === "ACTIVE" ||
    (existing.startTime <= nowCheck && existing.endTime > nowCheck)
  ) {
    return NextResponse.json(
      {
        error:
          "Reservasi yang sedang berlangsung tidak dapat diubah atau ditambah durasi penyewaannya.",
      },
      { status: 400 }
    );
  }
  if (existing.status === "COMPLETED") {
    return NextResponse.json(
      { error: "Reservasi yang sudah selesai tidak dapat diubah." },
      { status: 400 }
    );
  }
  if (existing.transaction?.status === "PAID") {
    return NextResponse.json(
      { error: "Transaksi reservasi ini sudah lunas dan tidak dapat diubah." },
      { status: 400 }
    );
  }

  return withTableLock(parsed.data.tableId, async () => {
    const settings = await getSystemSettings();
    const tariffConfig = toTariffConfig(settings);
    const startUtc = parseWITAToUtc(parsed.data.date, parsed.data.startTime);
    const endUtc = new Date(startUtc.getTime() + parsed.data.durationMinutes * 60_000);

    const opHours = validateOperatingHours(startUtc, endUtc, tariffConfig);
    if (!opHours.valid) {
      return NextResponse.json(
        { error: opHours.message ?? "Di luar jam operasional." },
        { status: 400 }
      );
    }

    const table = await prisma.mahjongTable.findUnique({
      where: { id: parsed.data.tableId },
    });
    if (!table || !table.isActive || table.status === "MAINTENANCE") {
      return NextResponse.json(
        { error: "Meja tujuan tidak tersedia atau sedang perawatan." },
        { status: 409 }
      );
    }

    const overlap = await prisma.reservation.findFirst({
      where: {
        id: { not: existing.id },
        tableId: table.id,
        status: { notIn: ["CANCELLED", "NO_SHOW"] },
        startTime: { lt: endUtc },
        endTime: { gt: startUtc },
      },
      include: { customer: { select: { fullName: true } } },
    });

    if (overlap) {
      return NextResponse.json(
        {
          error: `Jadwal bentrok dengan ${overlap.customer.fullName} (${formatJamWITA(overlap.startTime)}–${formatJamWITA(overlap.endTime)} WITA).`,
        },
        { status: 409 }
      );
    }

    const tarif = hitungTarif(startUtc, endUtc, tariffConfig, table.hourlyRate);
    const now = new Date();
    const nextStatus =
      startUtc <= now && endUtc > now
        ? "ACTIVE"
        : startUtc > now
          ? "SCHEDULED"
          : "COMPLETED";

    const normalizedNotes =
      parsed.data.notes !== undefined
        ? parsed.data.notes?.trim() || null
        : existing.notes;

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.reservation.update({
        where: { id: existing.id },
        data: {
          tableId: table.id,
          startTime: startUtc,
          endTime: endUtc,
          durationMinutes: parsed.data.durationMinutes,
          status: nextStatus,
          tariffLabel: tarif.tariffLabel,
          happyHourMinutes: tarif.happyHourMinutes,
          regularMinutes: tarif.regularMinutes,
          happyHourRate: tarif.happyHourRate,
          regularRate: tarif.regularRate,
          estimatedTotal: tarif.totalAmount,
          notes: normalizedNotes,
        },
        include: { table: true, customer: true },
      });

      if (existing.transaction && existing.transaction.status === "UNPAID") {
        const hoursText = `${parsed.data.durationMinutes / 60} Jam`;
        const shortTag =
          tarif.tariffLabel === "Happy Hour"
            ? "HH"
            : tarif.tariffLabel === "Reguler"
              ? "Reg"
              : "Campuran";
        const nextTotal = Math.max(
          0,
          tarif.totalAmount +
            existing.transaction.addonTotal -
            existing.transaction.discountAmount
        );
        await tx.transaction.update({
          where: { id: existing.transaction.id },
          data: {
            tableId: table.id,
            durationMinutes: parsed.data.durationMinutes,
            tariffLabel: `${hoursText} (${shortTag})`,
            tariffDetail: tarif.badgeText,
            subtotal: tarif.totalAmount,
            totalAmount: nextTotal,
          },
        });
      }

      return res;
    });

    await writeAuditLog({
      userId: auth.user.id,
      action: "RESERVATION_UPDATED",
      entityType: "Reservation",
      entityId: updated.id,
      summary: `Mengubah jadwal ${updated.code} ke ${updated.table.name} (${formatJamWITA(startUtc)}–${formatJamWITA(endUtc)} WITA)`,
    });

    return NextResponse.json({ reservation: updated });
  });
}
