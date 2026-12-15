import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { can, type RoleType } from "@/lib/auth/permissions";

export const CANCEL_WINDOW_HOURS = 24;
export const CANCEL_WINDOW_MS = CANCEL_WINDOW_HOURS * 60 * 60 * 1000;

export function getHoursUntilStart(startTime: Date, now: Date = new Date()): number {
  return (startTime.getTime() - now.getTime()) / (60 * 60 * 1000);
}

export function isWithin24Hours(startTime: Date, now: Date = new Date()): boolean {
  return startTime.getTime() - now.getTime() < CANCEL_WINDOW_MS;
}

export class CancellationError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = "CANCELLATION_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * Pembatalan reservasi langsung oleh Pemilik, Manajer, atau Kasir.
 */
export async function directCancelReservation(params: {
  reservationId: string;
  actorUserId: string;
  actorRole: RoleType;
  reason: string;
  now?: Date;
}) {
  if (!can(params.actorRole, "reservation:cancel")) {
    throw new CancellationError(
      "Anda tidak memiliki hak akses untuk membatalkan pemesanan meja.",
      403,
      "FORBIDDEN"
    );
  }

  const now = params.now ?? new Date();
  const existing = await prisma.reservation.findUnique({
    where: { id: params.reservationId },
    include: {
      table: { select: { name: true } },
      customer: { select: { fullName: true } },
      transaction: true,
    },
  });

  if (!existing) {
    throw new CancellationError("Reservasi tidak ditemukan.", 404, "NOT_FOUND");
  }
  if (existing.status === "CANCELLED") {
    throw new CancellationError("Reservasi sudah dibatalkan.", 400, "ALREADY_CANCELLED");
  }
  if (existing.status === "COMPLETED") {
    throw new CancellationError(
      "Reservasi yang sudah selesai tidak dapat dibatalkan.",
      400,
      "ALREADY_COMPLETED"
    );
  }
  if (existing.transaction?.status === "PAID") {
    throw new CancellationError(
      "Transaksi sudah lunas. Gunakan fitur pembatalan transaksi (Void) oleh Pemilik/Manajer pada halaman Transaksi.",
      400,
      "ALREADY_PAID"
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.reservation.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        cancelReason: params.reason,
        cancelledAt: now,
        cancelledById: params.actorUserId,
        ...(existing.cancelRequestStatus === "PENDING"
          ? {
              cancelRequestStatus: "APPROVED" as const,
              cancelDecisionAt: now,
              cancelDecisionById: params.actorUserId,
              cancelDecisionNote: "Disetujui dan dibatalkan oleh staf",
            }
          : {}),
      },
    });

    if (existing.transaction && existing.transaction.status === "UNPAID") {
      await tx.transaction.update({
        where: { id: existing.transaction.id },
        data: {
          status: "VOIDED",
          voidReason: `Reservasi dibatalkan: ${params.reason}`,
          voidedAt: now,
          voidedById: params.actorUserId,
        },
      });
    }

    return res;
  });

  await writeAuditLog({
    userId: params.actorUserId,
    action: "RESERVATION_CANCELLED",
    entityType: "Reservation",
    entityId: existing.id,
    summary: `Membatalkan ${existing.code} (${existing.table.name}, ${existing.customer.fullName}). Alasan: ${params.reason}`,
  });

  return updated;
}

/**
 * Peninjauan pengajuan pembatalan pelanggan (Setujui atau Tolak) oleh Pemilik, Manajer, atau Kasir.
 */
export async function reviewCancelRequest(params: {
  reservationId: string;
  actorUserId: string;
  actorRole: RoleType;
  decision: "APPROVE" | "REJECT";
  note?: string;
  now?: Date;
}) {
  if (!can(params.actorRole, "reservation:cancel")) {
    throw new CancellationError(
      "Anda tidak memiliki hak akses untuk memproses pembatalan pemesanan meja.",
      403,
      "FORBIDDEN"
    );
  }

  const now = params.now ?? new Date();
  const existing = await prisma.reservation.findUnique({
    where: { id: params.reservationId },
    include: {
      table: { select: { name: true } },
      customer: { select: { fullName: true } },
      transaction: true,
    },
  });

  if (!existing) {
    throw new CancellationError("Reservasi tidak ditemukan.", 404, "NOT_FOUND");
  }
  if (existing.cancelRequestStatus !== "PENDING") {
    throw new CancellationError(
      "Tidak ada pengajuan pembatalan yang menunggu persetujuan pada reservasi ini.",
      400,
      "NOT_PENDING"
    );
  }
  if (existing.status === "CANCELLED") {
    throw new CancellationError("Reservasi sudah dibatalkan.", 400, "ALREADY_CANCELLED");
  }

  if (params.decision === "REJECT") {
    const rejectNote = params.note?.trim() || "Pengajuan pembatalan ditolak oleh staf.";
    const updated = await prisma.reservation.update({
      where: { id: existing.id },
      data: {
        cancelRequestStatus: "REJECTED",
        cancelDecisionAt: now,
        cancelDecisionById: params.actorUserId,
        cancelDecisionNote: rejectNote,
      },
    });

    await writeAuditLog({
      userId: params.actorUserId,
      action: "RESERVATION_CANCEL_REJECTED",
      entityType: "Reservation",
      entityId: existing.id,
      summary: `Menolak pengajuan pembatalan ${existing.code} (${existing.customer.fullName}). Catatan: ${rejectNote}`,
    });

    return updated;
  }

  // APPROVE
  if (existing.transaction?.status === "PAID") {
    throw new CancellationError(
      "Transaksi sudah lunas. Gunakan pembatalan transaksi (Void) oleh Pemilik/Manajer sebelum membatalkan.",
      400,
      "ALREADY_PAID"
    );
  }

  const finalReason = existing.cancelReason || "Pengajuan pembatalan pelanggan disetujui";
  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.reservation.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        cancelRequestStatus: "APPROVED",
        cancelledAt: now,
        cancelledById: params.actorUserId,
        cancelDecisionAt: now,
        cancelDecisionById: params.actorUserId,
        cancelDecisionNote: params.note?.trim() || null,
      },
    });

    if (existing.transaction && existing.transaction.status === "UNPAID") {
      await tx.transaction.update({
        where: { id: existing.transaction.id },
        data: {
          status: "VOIDED",
          voidReason: `Pengajuan pembatalan disetujui: ${finalReason}`,
          voidedAt: now,
          voidedById: params.actorUserId,
        },
      });
    }

    return res;
  });

  await writeAuditLog({
    userId: params.actorUserId,
    action: "RESERVATION_CANCEL_APPROVED",
    entityType: "Reservation",
    entityId: existing.id,
    summary: `Menyetujui pengajuan pembatalan ${existing.code} (${existing.table.name}, ${existing.customer.fullName})`,
  });

  return updated;
}
