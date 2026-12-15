import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth, revokeUserSessions } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("user:manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  }

  if (target.id === auth.user.id) {
    return NextResponse.json(
      { error: "Anda tidak dapat menonaktifkan akun Anda sendiri." },
      { status: 400 }
    );
  }

  const nextActive = !target.isActive;
  if (!nextActive && target.role === "OWNER") {
    const activeOwnerCount = await prisma.user.count({
      where: { role: "OWNER", isActive: true },
    });
    if (activeOwnerCount <= 1) {
      return NextResponse.json(
        { error: "Minimal harus ada 1 akun Owner aktif pada sistem." },
        { status: 400 }
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id },
    data: { isActive: nextActive },
  });

  if (!nextActive) {
    await revokeUserSessions(updated.id);
  }

  await writeAuditLog({
    userId: auth.user.id,
    action: nextActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
    entityType: "User",
    entityId: updated.id,
    summary: nextActive
      ? `Mengaktifkan kembali akun ${updated.code} (${updated.fullName})`
      : `Menonaktifkan akun ${updated.code} (${updated.fullName}) dan mencabut sesi aktif`,
  });

  return NextResponse.json({ isActive: updated.isActive });
}
