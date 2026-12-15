import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma";
import { DEFAULT_TARIFF_CONFIG, type TariffConfig } from "@/lib/tarif/hitungTarif";

type SettingRecord = Awaited<ReturnType<typeof prisma.setting.findUnique>> & {};

const SETTINGS_CACHE_TTL_MS = 60_000;
let cachedSettings: { value: NonNullable<SettingRecord>; expiresAt: number } | null = null;

export async function getSystemSettings() {
  const now = Date.now();
  if (cachedSettings && cachedSettings.expiresAt > now) {
    return cachedSettings.value;
  }

  const existing = await prisma.setting.findUnique({ where: { id: "default" } });
  const record =
    existing ??
    (await prisma.setting.create({
      data: {
        id: "default",
        ...DEFAULT_TARIFF_CONFIG,
      },
    }));

  cachedSettings = {
    value: record,
    expiresAt: now + SETTINGS_CACHE_TTL_MS,
  };
  return record;
}

export function invalidateSettingsCache(): void {
  cachedSettings = null;
}

export function toTariffConfig(s: {
  regularRate: number;
  happyHourRate: number;
  happyHourStart: string;
  happyHourEnd: string;
  happyHourDays: string;
  weekdayOpen: string;
  weekdayClose: string;
  weekendOpen: string;
  weekendClose: string;
}): TariffConfig {
  return {
    regularRate: s.regularRate,
    happyHourRate: s.happyHourRate,
    happyHourStart: s.happyHourStart,
    happyHourEnd: s.happyHourEnd,
    happyHourDays: s.happyHourDays,
    weekdayOpen: s.weekdayOpen,
    weekdayClose: s.weekdayClose,
    weekendOpen: s.weekendOpen,
    weekendClose: s.weekendClose,
  };
}

const SYNC_THROTTLE_MS = 10_000;
let lastSyncMs = 0;

/**
 * Synchronize SCHEDULED -> ACTIVE -> COMPLETED reservation statuses based on current UTC time.
 * Runs both updates in parallel and throttles repeated calls within 10s unless forced.
 */
export async function syncReservationStatuses(
  now: Date = new Date(),
  force = false
): Promise<void> {
  const nowMs = now.getTime();
  if (!force && nowMs - lastSyncMs < SYNC_THROTTLE_MS) {
    return;
  }
  lastSyncMs = nowMs;

  await Promise.all([
    prisma.reservation.updateMany({
      where: {
        status: "SCHEDULED",
        startTime: { lte: now },
        endTime: { gt: now },
      },
      data: { status: "ACTIVE" },
    }),
    prisma.reservation.updateMany({
      where: {
        status: { in: ["SCHEDULED", "ACTIVE"] },
        endTime: { lte: now },
      },
      data: { status: "COMPLETED" },
    }),
  ]);
}

function extractNumericSuffix(code: string, prefix: string): number {
  if (!code.startsWith(prefix)) return 0;
  const n = Number(code.slice(prefix.length));
  return Number.isFinite(n) ? n : 0;
}

export async function generateNextCode(
  model: "reservation" | "transaction" | "customer" | "user",
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<string> {
  if (model === "reservation") {
    const rows = await db.reservation.findMany({ select: { code: true } });
    const max = rows.reduce((m, r) => Math.max(m, extractNumericSuffix(r.code, "RES-")), 100);
    return `RES-${max + 1}`;
  }
  if (model === "transaction") {
    const rows = await db.transaction.findMany({ select: { code: true } });
    const max = rows.reduce((m, r) => Math.max(m, extractNumericSuffix(r.code, "TRX-")), 199);
    return `TRX-${max + 1}`;
  }
  if (model === "customer") {
    const rows = await db.customer.findMany({ select: { code: true } });
    const max = rows.reduce((m, r) => Math.max(m, extractNumericSuffix(r.code, "CUST-")), 0);
    return `CUST-${String(max + 1).padStart(3, "0")}`;
  }
  const rows = await db.user.findMany({ select: { code: true } });
  const max = rows.reduce((m, r) => Math.max(m, extractNumericSuffix(r.code, "USR-")), 0);
  return `USR-${String(max + 1).padStart(2, "0")}`;
}
