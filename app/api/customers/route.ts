import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { generateNextCode } from "@/lib/db/helpers";
import { normalizePhone } from "@/lib/format";
import { customerSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth("customer:read");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1"));
  const pageSize = 15;

  const where = {
    isDeleted: false,
    OR: q
      ? [
          { fullName: { contains: q } },
          { phone: { contains: q } },
          { code: { contains: q } },
        ]
      : undefined,
  };

  const [totalItems, rows] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany({
      where,
      orderBy: { createdAt: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        _count: {
          select: {
            transactions: {
              where: { status: { not: "VOIDED" } },
            },
          },
        },
      },
    }),
  ]);

  const customers = rows.map((c) => ({
    id: c.id,
    code: c.code,
    fullName: c.fullName,
    phone: c.phone,
    phoneNormalized: c.phoneNormalized,
    address: c.address,
    notes: c.notes,
    totalVisits: c._count.transactions,
    createdAt: c.createdAt,
  }));

  return NextResponse.json({
    customers,
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("customer:write");
  if (!auth.ok) return auth.response;

  const body: unknown = await req.json();
  const parsed = customerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pelanggan tidak valid." },
      { status: 400 }
    );
  }

  const norm = normalizePhone(parsed.data.phone);
  const duplicate = await prisma.customer.findUnique({
    where: { phoneNormalized: norm.normalized },
  });

  if (duplicate) {
    return NextResponse.json(
      {
        error: `Nomor telepon sudah terdaftar atas nama ${duplicate.fullName} (${duplicate.code}).`,
      },
      { status: 409 }
    );
  }

  const code = await generateNextCode("customer");
  const customer = await prisma.customer.create({
    data: {
      code,
      fullName: parsed.data.fullName,
      phone: norm.display,
      phoneNormalized: norm.normalized,
      address: parsed.data.address || null,
      notes: parsed.data.notes || null,
    },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "CUSTOMER_CREATED",
    entityType: "Customer",
    entityId: customer.id,
    summary: `Menambah pelanggan ${customer.code} (${customer.fullName}, ${customer.phone})`,
  });

  return NextResponse.json({ customer }, { status: 201 });
}
