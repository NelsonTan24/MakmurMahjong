import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { voidTransactionSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("transaction:void");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body: unknown = await req.json();
  const parsed = voidTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Alasan void wajib diisi." },
      { status: 400 }
    );
  }

  const existing = await prisma.transaction.findUnique({
    where: { id },
    include: { table: true, customer: true, cashEntry: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
  }
  if (existing.status === "VOIDED") {
    return NextResponse.json({ error: "Transaksi sudah di-void." }, { status: 400 });
  }

  const now = new Date();
  const voided = await prisma.$transaction(async (tx) => {
    const trx = await tx.transaction.update({
      where: { id: existing.id },
      data: {
        status: "VOIDED",
        voidReason: parsed.data.reason,
        voidedAt: now,
        voidedById: auth.user.id,
      },
    });

    if (existing.status === "PAID" && existing.totalAmount > 0) {
      await tx.cashEntry.create({
        data: {
          date: now,
          type: "KREDIT",
          category: "Koreksi / Refund",
          description: `Pembalikan (Void) ${existing.code} — ${existing.customer.fullName} (${parsed.data.reason})`,
          amount: existing.totalAmount,
          recordedById: auth.user.id,
          isSystem: true,
          reversalOfId: existing.cashEntry?.id ?? null,
        },
      });
    }

    return trx;
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "TRANSACTION_VOIDED",
    entityType: "Transaction",
    entityId: existing.id,
    summary: `Melakukan Void pada ${existing.code} (${existing.customer.fullName}). Alasan: ${parsed.data.reason}`,
  });

  return NextResponse.json({ transaction: voided });
}
