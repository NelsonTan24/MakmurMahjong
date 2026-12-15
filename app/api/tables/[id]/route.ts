import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { tableManageSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("table:manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body: unknown = await req.json();
  const parsed = tableManageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data meja tidak valid." },
      { status: 400 }
    );
  }

  const existing = await prisma.mahjongTable.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Meja tidak ditemukan." }, { status: 404 });
  }

  const table = await prisma.mahjongTable.update({
    where: { id },
    data: {
      name: parsed.data.name,
      hourlyRate: parsed.data.hourlyRate,
      isActive: parsed.data.isActive ?? existing.isActive,
    },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "TABLE_UPDATED",
    entityType: "MahjongTable",
    entityId: table.id,
    summary: `Memperbarui ${table.name}`,
  });

  return NextResponse.json({ table });
}
