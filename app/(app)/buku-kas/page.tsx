import { prisma } from "@/lib/db/prisma";
import { requirePageAuth } from "@/lib/auth/session";
import { formatTanggalInputWITA, parseWITAToUtc } from "@/lib/format";
import { AppShell } from "@/components/layout/AppShell";
import { BukuKasClient, type CashbookPayload } from "@/components/features/BukuKasClient";

export const dynamic = "force-dynamic";

export default async function BukuKasPage() {
  const user = await requirePageAuth("cashbook:read");
  const now = new Date();
  const todayStr = formatTanggalInputWITA(now);
  const currentMonth = todayStr.slice(0, 7);
  const [yStr = "2026", mStr = "12"] = currentMonth.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;

  const start = parseWITAToUtc(`${currentMonth}-01`, "00:00");
  const end = parseWITAToUtc(nextMonth, "00:00");

  const entries = await prisma.cashEntry.findMany({
    where: { date: { gte: start, lt: end } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    include: { recordedBy: { select: { id: true, fullName: true } } },
  });

  let totalDebit = 0;
  let totalKredit = 0;
  let running = 0;
  const dailyMap = new Map<string, { day: string; debit: number; kredit: number }>();

  const withRunning = entries.map((e) => {
    if (e.type === "DEBIT") {
      totalDebit += e.amount;
      running += e.amount;
    } else {
      totalKredit += e.amount;
      running -= e.amount;
    }
    const dayKey = formatTanggalInputWITA(e.date);
    const bucket = dailyMap.get(dayKey) ?? { day: dayKey, debit: 0, kredit: 0 };
    if (e.type === "DEBIT") bucket.debit += e.amount;
    else bucket.kredit += e.amount;
    dailyMap.set(dayKey, bucket);

    return {
      id: e.id,
      date: e.date.toISOString(),
      type: e.type as "DEBIT" | "KREDIT",
      category: e.category,
      description: e.description,
      amount: e.amount,
      runningBalance: running,
      isSystem: e.isSystem,
      notes: e.notes,
      recordedBy: e.recordedBy,
    };
  });

  const monthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Makassar",
  }).format(now);

  const initialData: CashbookPayload = {
    periodLabel: monthLabel,
    summary: {
      totalDebit,
      totalKredit,
      netBalance: totalDebit - totalKredit,
      entryCount: entries.length,
    },
    categories: Array.from(new Set(entries.map((e) => e.category))),
    dailyChart: Array.from(dailyMap.values()),
    entries: [...withRunning].reverse(),
  };

  return (
    <AppShell
      user={user}
      serverTimeMs={now.getTime()}
      title="Buku Kas (Debit / Kredit)"
      subtitle="Pantau arus kas pemasukan dan pengeluaran operasional secara sistematis"
    >
      <BukuKasClient
        initialData={initialData}
        initialMonth={currentMonth}
        todayStr={todayStr}
      />
    </AppShell>
  );
}
