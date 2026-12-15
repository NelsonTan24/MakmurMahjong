import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { cashEntrySchema } from "@/lib/validators/schemas";
import { formatTanggalInputWITA, parseWITAToUtc } from "@/lib/format";
import { writeAuditLog } from "@/lib/audit";

function getPeriodRange(monthParam: string | null, fromParam: string | null, toParam: string | null) {
  if (fromParam && toParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam) && /^\d{4}-\d{2}-\d{2}$/.test(toParam)) {
    const start = parseWITAToUtc(fromParam, "00:00");
    const end = new Date(parseWITAToUtc(toParam, "00:00").getTime() + 24 * 60 * 60 * 1000);
    return { start, end, label: `${fromParam} s/d ${toParam}` };
  }

  const now = new Date();
  const todayStr = formatTanggalInputWITA(now);
  const currentMonth = todayStr.slice(0, 7); // YYYY-MM
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : currentMonth;
  const [yStr = "2026", mStr = "12"] = month.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;

  const start = parseWITAToUtc(`${month}-01`, "00:00");
  const end = parseWITAToUtc(nextMonth, "00:00");

  const monthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Makassar",
  }).format(new Date(Date.UTC(y, m - 1, 15)));

  return { start, end, label: monthLabel, month };
}

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth("cashbook:read");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const monthParam = searchParams.get("month");
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const typeParam = searchParams.get("type") ?? "ALL"; // ALL | DEBIT | KREDIT
  const categoryParam = searchParams.get("category") ?? "ALL";
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  const range = getPeriodRange(monthParam, fromParam, toParam);

  // Fetch ALL entries inside the period in ascending order to compute accurate running balance
  const periodEntries = await prisma.cashEntry.findMany({
    where: {
      date: { gte: range.start, lt: range.end },
    },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    include: {
      recordedBy: { select: { id: true, fullName: true } },
    },
  });

  let totalDebit = 0;
  let totalKredit = 0;
  let running = 0;

  const dailyTotals = new Map<string, { day: string; debit: number; kredit: number }>();

  const withRunning = periodEntries.map((entry) => {
    if (entry.type === "DEBIT") {
      totalDebit += entry.amount;
      running += entry.amount;
    } else {
      totalKredit += entry.amount;
      running -= entry.amount;
    }

    const dayKey = formatTanggalInputWITA(entry.date);
    const dayBucket = dailyTotals.get(dayKey) ?? { day: dayKey, debit: 0, kredit: 0 };
    if (entry.type === "DEBIT") dayBucket.debit += entry.amount;
    else dayBucket.kredit += entry.amount;
    dailyTotals.set(dayKey, dayBucket);

    return {
      ...entry,
      runningBalance: running,
    };
  });

  // Apply view filters AFTER computing true period totals & running balances
  const filteredDesc = [...withRunning]
    .reverse()
    .filter((entry) => {
      if (typeParam === "DEBIT" && entry.type !== "DEBIT") return false;
      if (typeParam === "KREDIT" && entry.type !== "KREDIT") return false;
      if (categoryParam !== "ALL" && entry.category !== categoryParam) return false;
      if (
        q &&
        !entry.description.toLowerCase().includes(q) &&
        !entry.category.toLowerCase().includes(q) &&
        !entry.recordedBy.fullName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

  const categories = Array.from(new Set(periodEntries.map((e) => e.category)));

  return NextResponse.json({
    periodLabel: range.label,
    summary: {
      totalDebit,
      totalKredit,
      netBalance: totalDebit - totalKredit,
      entryCount: periodEntries.length,
    },
    categories,
    dailyChart: Array.from(dailyTotals.values()),
    entries: filteredDesc,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("cashbook:write");
  if (!auth.ok) return auth.response;

  const body: unknown = await req.json();
  const parsed = cashEntrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data buku kas tidak valid." },
      { status: 400 }
    );
  }

  const now = new Date();
  const todayWita = formatTanggalInputWITA(now);
  const entryDate =
    parsed.data.date === todayWita
      ? now
      : parseWITAToUtc(parsed.data.date, "12:00");

  const entry = await prisma.cashEntry.create({
    data: {
      date: entryDate,
      type: parsed.data.type,
      category: parsed.data.category,
      description: parsed.data.description,
      amount: parsed.data.amount,
      notes: parsed.data.notes ?? null,
      recordedById: auth.user.id,
      isSystem: false,
    },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: parsed.data.type === "DEBIT" ? "CASH_DEBIT_ADDED" : "CASH_KREDIT_ADDED",
    entityType: "CashEntry",
    entityId: entry.id,
    summary: `Mencatat ${parsed.data.type} ${parsed.data.category}: ${parsed.data.description} (Rp${parsed.data.amount})`,
  });

  return NextResponse.json({ entry }, { status: 201 });
}
