import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("reservation:cancel");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.reservation.findUnique({
    where: { id },
    include: { transaction: true, table: true, customer: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Reservasi tidak ditemukan." }, { status: 404 });
  }
  if (existing.transaction?.status === "PAID") {
    return NextResponse.json(
      { error: "Transaksi sudah lunas." },
      { status: 400 }
    );
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.reservation.update({
      where: { id },
      data: {
        status: "NO_SHOW",
        cancelReason: "Pelanggan tidak hadir (No-show)",
        cancelledAt: now,
        cancelledById: auth.user.id,
      },
    });
    if (existing.transaction && existing.transaction.status === "UNPAID") {
      await tx.transaction.update({
        where: { id: existing.transaction.id },
        data: {
          status: "VOIDED",
          voidReason: "Pelanggan tidak hadir (No-show)",
          voidedAt: now,
          voidedById: auth.user.id,
        },
      });
    }
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "RESERVATION_NO_SHOW",
    entityType: "Reservation",
    entityId: existing.id,
    summary: `Menandai ${existing.code} (${existing.customer.fullName}) Tidak Hadir (No-show)`,
  });

  return NextResponse.json({ ok: true });
}
