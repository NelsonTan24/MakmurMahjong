import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { normalizePhone } from "@/lib/format";
import { customerSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("customer:write");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing || existing.isDeleted) {
    return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404 });
  }

  const body: unknown = await req.json();
  const parsed = customerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pelanggan tidak valid." },
      { status: 400 }
    );
  }

  const norm = normalizePhone(parsed.data.phone);
  const conflict = await prisma.customer.findFirst({
    where: {
      phoneNormalized: norm.normalized,
      id: { not: id },
    },
  });
  if (conflict) {
    return NextResponse.json(
      { error: `Nomor sudah dipakai oleh ${conflict.fullName}.` },
      { status: 409 }
    );
  }

  const updated = await prisma.customer.update({
    where: { id },
    data: {
      fullName: parsed.data.fullName,
      phone: norm.display,
      phoneNormalized: norm.normalized,
      address: parsed.data.address || null,
      notes: parsed.data.notes || null,
    },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "CUSTOMER_UPDATED",
    entityType: "Customer",
    entityId: updated.id,
    summary: `Memperbarui data pelanggan ${updated.code} (${updated.fullName})`,
  });

  return NextResponse.json({ customer: updated });
}
