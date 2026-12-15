import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { getSystemSettings } from "@/lib/db/helpers";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth("transaction:read");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const statusParam = searchParams.get("status") ?? "ALL"; // ALL | UNPAID | PAID
  const q = (searchParams.get("q") ?? "").trim();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1"));
  const pageSize = 15;

  const baseWhere = {
    status: { not: "VOIDED" as const },
    OR: q
      ? [
          { code: { contains: q } },
          { customer: { fullName: { contains: q } } },
          { table: { name: { contains: q } } },
        ]
      : undefined,
  };

  const filteredWhere =
    statusParam === "UNPAID" || statusParam === "PAID"
      ? { ...baseWhere, status: statusParam as "UNPAID" | "PAID" }
      : baseWhere;

  const [allCount, unpaidCount, paidCount, rows, settings] = await Promise.all([
    prisma.transaction.count({ where: baseWhere }),
    prisma.transaction.count({ where: { ...baseWhere, status: "UNPAID" } }),
    prisma.transaction.count({ where: { ...baseWhere, status: "PAID" } }),
    prisma.transaction.findMany({
      where: filteredWhere,
      orderBy: [{ status: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        table: { select: { id: true, name: true, number: true } },
        customer: { select: { id: true, code: true, fullName: true, phone: true } },
        cashier: { select: { id: true, fullName: true } },
        reservation: {
          select: { id: true, code: true, startTime: true, endTime: true, tariffLabel: true },
        },
      },
    }),
    getSystemSettings(),
  ]);

  const totalFiltered =
    statusParam === "UNPAID"
      ? unpaidCount
      : statusParam === "PAID"
        ? paidCount
        : allCount;

  return NextResponse.json({
    counts: {
      all: allCount,
      unpaid: unpaidCount,
      paid: paidCount,
    },
    pagination: {
      page,
      pageSize,
      totalItems: totalFiltered,
      totalPages: Math.max(1, Math.ceil(totalFiltered / pageSize)),
    },
    businessInfo: {
      name: settings.businessName,
      address: settings.businessAddress,
      footer: settings.receiptFooter,
    },
    transactions: rows,
  });
}
