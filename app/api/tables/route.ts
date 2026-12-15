import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { tableManageSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  const auth = await requireApiAuth("dashboard:read");
  if (!auth.ok) return auth.response;

  const tables = await prisma.mahjongTable.findMany({
    orderBy: { number: "asc" },
  });
  return NextResponse.json({ tables });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("table:manage");
  if (!auth.ok) return auth.response;

  const body: unknown = await req.json();
  const parsed = tableManageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data meja tidak valid." },
      { status: 400 }
    );
  }

  const maxRow = await prisma.mahjongTable.findFirst({
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const nextNumber = (maxRow?.number ?? 0) + 1;

  const table = await prisma.mahjongTable.create({
    data: {
      number: nextNumber,
      name: parsed.data.name,
      hourlyRate: parsed.data.hourlyRate,
      status: "AVAILABLE",
      isActive: true,
    },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "TABLE_CREATED",
    entityType: "MahjongTable",
    entityId: table.id,
    summary: `Menambah ${table.name} (${table.hourlyRate}/jam)`,
  });

  return NextResponse.json({ table }, { status: 201 });
}
