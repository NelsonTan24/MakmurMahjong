import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { formatJamWITA, formatTanggalInputWITA, formatTanggalWITA, parseWITAToUtc } from "@/lib/format";

function csvCell(val: string | number): string {
  const s = String(val).replace(/"/g, '""');
  return `"${s}"`;
}

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth("cashbook:read");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const monthParam = searchParams.get("month") ?? formatTanggalInputWITA(new Date()).slice(0, 7);
  const [yStr = "2026", mStr = "12"] = monthParam.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;

  const start = parseWITAToUtc(`${monthParam}-01`, "00:00");
  const end = parseWITAToUtc(nextMonth, "00:00");

  const entries = await prisma.cashEntry.findMany({
    where: { date: { gte: start, lt: end } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    include: { recordedBy: { select: { fullName: true } } },
  });

  const header = [
    "Tanggal (WITA)",
    "Jam (WITA)",
    "Jenis",
    "Kategori",
    "Keterangan",
    "Pencatat",
    "Debit (Rp)",
    "Kredit (Rp)",
    "Saldo Berjalan (Rp)",
  ].map(csvCell).join(",");

  let running = 0;
  const rows = entries.map((e) => {
    const debit = e.type === "DEBIT" ? e.amount : 0;
    const kredit = e.type === "KREDIT" ? e.amount : 0;
    running += debit - kredit;
    return [
      formatTanggalWITA(e.date),
      `${formatJamWITA(e.date)} WITA`,
      e.type,
      e.category,
      e.description,
      e.recordedBy.fullName,
      debit,
      kredit,
      running,
    ]
      .map(csvCell)
      .join(",");
  });

  // UTF-8 BOM so Microsoft Excel Indonesia opens UTF-8 cleanly
  const csvContent = "\uFEFF" + [header, ...rows].join("\r\n");

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="buku-kas-makmur-mahjong-${monthParam}.csv"`,
    },
  });
}
