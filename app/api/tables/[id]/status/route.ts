import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { tableStatusSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("table:status");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body: unknown = await req.json();
  const parsed = tableStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Status meja tidak valid." },
      { status: 400 }
    );
  }

  const existing = await prisma.mahjongTable.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Meja tidak ditemukan." }, { status: 404 });
  }

  if (parsed.data.status === "MAINTENANCE" || parsed.data.isActive === false) {
    const now = new Date();
    const activeBooking = await prisma.reservation.findFirst({
      where: {
        tableId: id,
        status: { in: ["SCHEDULED", "ACTIVE"] },
        startTime: { lte: now },
        endTime: { gt: now },
      },
    });
    if (activeBooking) {
      return NextResponse.json(
        { error: "Tidak dapat mengubah status saat meja sedang disewa." },
        { status: 409 }
      );
    }
  }

  const nextIsActive =
    parsed.data.isActive ?? (parsed.data.status === "AVAILABLE" ? true : existing.isActive);
  const nextNote =
    parsed.data.status === "MAINTENANCE" || !nextIsActive
      ? parsed.data.maintenanceNote?.trim() ||
        (!nextIsActive ? "Dihentikan sementara" : null)
      : null;

  const updated = await prisma.mahjongTable.update({
    where: { id },
    data: {
      status: parsed.data.status,
      isActive: nextIsActive,
      maintenanceNote: nextNote,
    },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "TABLE_STATUS_CHANGED",
    entityType: "MahjongTable",
    entityId: updated.id,
    summary: !updated.isActive
      ? `${updated.name} dihentikan (${updated.maintenanceNote ?? "-"})`
      : updated.status === "MAINTENANCE"
        ? `${updated.name} ditandai Perawatan (${updated.maintenanceNote ?? "-"})`
        : `${updated.name} ditandai Aktif / Tersedia kembali`,
  });

  return NextResponse.json({ table: updated });
}
