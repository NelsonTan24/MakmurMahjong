import { prisma } from "@/lib/db/prisma";
import { can, type RoleType } from "@/lib/auth/permissions";
import { writeAuditLog } from "@/lib/audit";
import { formatDurasi } from "@/lib/format";

export class TransactionError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: "Tunai",
  TRANSFER_BCA: "Transfer BCA",
  TRANSFER_MANDIRI: "Transfer Mandiri",
  TRANSFER_BRI: "Transfer BRI",
  TRANSFER_BNI: "Transfer BNI",
  QRIS: "QRIS",
};

export async function payTransactionAtomic(params: {
  transactionId: string;
  actorUserId: string;
  actorRole: RoleType;
  paymentMethod: "CASH" | "TRANSFER_BCA" | "TRANSFER_MANDIRI" | "TRANSFER_BRI" | "TRANSFER_BNI" | "QRIS";
  cashReceived?: number;
  paymentRef?: string;
  addonTotal?: number;
  addonNote?: string;
  discountAmount?: number;
  discountReason?: string;
  endSessionNow?: boolean;
}) {
  const existing = await prisma.transaction.findUnique({
    where: { id: params.transactionId },
    include: {
      table: true,
      customer: true,
      reservation: true,
      cashEntry: true,
    },
  });

  if (!existing) {
    throw new TransactionError("Transaksi tidak ditemukan.", 404);
  }
  if (existing.status === "PAID") {
    throw new TransactionError("Transaksi ini sudah lunas dan tidak dapat dibayar ulang.", 409);
  }
  if (existing.status === "VOIDED") {
    throw new TransactionError("Transaksi ini sudah dibatalkan (void).", 400);
  }

  const addonTotal = Math.max(0, params.addonTotal ?? 0);
  const discountAmount = Math.max(0, params.discountAmount ?? 0);

  if (discountAmount > 0) {
    if (!can(params.actorRole, "transaction:discount")) {
      throw new TransactionError(
        "Diskon / penyesuaian hanya dapat diberikan oleh Owner atau Manajer.",
        403
      );
    }
    if (!params.discountReason || params.discountReason.trim().length < 3) {
      throw new TransactionError("Alasan diskon wajib diisi minimal 3 karakter.", 400);
    }
  }

  const finalTotal = Math.max(0, existing.subtotal + addonTotal - discountAmount);

  let cashReceived: number | null = null;
  let changeAmount: number | null = null;

  if (params.paymentMethod === "CASH") {
    if (params.cashReceived === undefined || params.cashReceived < finalTotal) {
      throw new TransactionError(
        "Uang diterima harus lebih besar atau sama dengan total bayar.",
        400
      );
    }
    cashReceived = params.cashReceived;
    changeAmount = params.cashReceived - finalTotal;
  }

  const now = new Date();
  const methodLabel = PAYMENT_METHOD_LABELS[params.paymentMethod] ?? params.paymentMethod;

  const updated = await prisma.$transaction(async (tx) => {
    // Re-check inside transaction for idempotency against double-click races
    const fresh = await tx.transaction.findUnique({
      where: { id: existing.id },
      select: { status: true },
    });
    if (!fresh || fresh.status !== "UNPAID") {
      throw new TransactionError("Transaksi sudah diproses sebelumnya.", 409);
    }

    const paidTrx = await tx.transaction.update({
      where: { id: existing.id },
      data: {
        status: "PAID",
        cashierId: params.actorUserId,
        paymentMethod: params.paymentMethod,
        paymentRef: params.paymentRef || null,
        addonTotal,
        addonNote: params.addonNote || null,
        discountAmount,
        discountReason: discountAmount > 0 ? (params.discountReason ?? null) : null,
        totalAmount: finalTotal,
        cashReceived,
        changeAmount,
        paidAt: now,
      },
      include: {
        table: true,
        customer: true,
        cashier: { select: { id: true, fullName: true } },
      },
    });

    if (existing.reservationId && params.endSessionNow) {
      await tx.reservation.update({
        where: { id: existing.reservationId },
        data: {
          status: "COMPLETED",
          endTime: existing.reservation && existing.reservation.endTime > now ? now : undefined,
        },
      });
    }

    // Idempotent CashEntry creation (1 Debit entry per transaction via unique transactionId)
    await tx.cashEntry.upsert({
      where: { transactionId: paidTrx.id },
      update: {},
      create: {
        date: now,
        type: "DEBIT",
        category: "Sewa Meja",
        description: `Sewa ${paidTrx.table.name} — ${paidTrx.customer.fullName} (${formatDurasi(paidTrx.durationMinutes)} ${existing.reservation?.tariffLabel ?? ""}) • Ref: ${paidTrx.code} • ${methodLabel}`,
        amount: finalTotal,
        transactionId: paidTrx.id,
        recordedById: params.actorUserId,
        isSystem: true,
      },
    });

    return paidTrx;
  });

  await writeAuditLog({
    userId: params.actorUserId,
    action: "TRANSACTION_PAID",
    entityType: "Transaction",
    entityId: updated.id,
    summary: `Melunasi ${updated.code} (${updated.table.name}, ${updated.customer.fullName}) sebesar Rp${finalTotal} via ${methodLabel}`,
  });

  return updated;
}
