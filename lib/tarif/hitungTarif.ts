import { formatRupiah, getWITADateParts } from "@/lib/format";

export interface TariffConfig {
  regularRate: number;
  happyHourRate: number;
  happyHourStart: string; // "10:00"
  happyHourEnd: string;   // "17:00"
  happyHourDays: string;  // "1,2,3,4,5" (1=Mon..7=Sun)
  weekdayOpen: string;    // "10:00"
  weekdayClose: string;   // "22:00"
  weekendOpen: string;    // "10:00"
  weekendClose: string;   // "23:00"
}

export const DEFAULT_TARIFF_CONFIG: TariffConfig = {
  regularRate: 50000,
  happyHourRate: 30000,
  happyHourStart: "10:00",
  happyHourEnd: "17:00",
  happyHourDays: "1,2,3,4,5",
  weekdayOpen: "10:00",
  weekdayClose: "22:00",
  weekendOpen: "10:00",
  weekendClose: "23:00",
};

export interface TariffBreakdown {
  totalMinutes: number;
  happyHourMinutes: number;
  regularMinutes: number;
  happyHourRate: number;
  regularRate: number;
  happyHourAmount: number;
  regularAmount: number;
  totalAmount: number;
  tariffLabel: "Happy Hour" | "Reguler" | "Campuran";
  badgeText: string;
  formulaText: string;
}

function toMinutesOfDay(hhmm: string): number {
  const [hStr = "0", mStr = "0"] = hhmm.split(":");
  return Number(hStr) * 60 + Number(mStr);
}

function parseHappyHourDays(daysStr: string): Set<number> {
  return new Set(
    daysStr
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 7)
  );
}

export function isHappyHourMinute(date: Date, config: TariffConfig): boolean {
  const parts = getWITADateParts(date);
  const hhDays = parseHappyHourDays(config.happyHourDays);
  if (!hhDays.has(parts.isoWeekday)) {
    return false;
  }
  const minuteOfDay = parts.hour * 60 + parts.minute;
  const startMin = toMinutesOfDay(config.happyHourStart);
  const endMin = toMinutesOfDay(config.happyHourEnd);
  return minuteOfDay >= startMin && minuteOfDay < endMin;
}

export function isHappyHourNow(now: Date, config: TariffConfig = DEFAULT_TARIFF_CONFIG): boolean {
  return isHappyHourMinute(now, config);
}

/**
 * Pure server/client tariff calculator using exact minute-by-minute WITA segments
 * and integer Rupiah arithmetic (no floating point drift).
 */
export function hitungTarif(
  startUtc: Date,
  endUtc: Date,
  config: TariffConfig = DEFAULT_TARIFF_CONFIG,
  tableRegularRate?: number
): TariffBreakdown {
  const regularRate = tableRegularRate ?? config.regularRate;
  const happyHourRate = config.happyHourRate;

  const totalMinutes = Math.max(
    0,
    Math.round((endUtc.getTime() - startUtc.getTime()) / 60000)
  );

  let happyHourMinutes = 0;
  let regularMinutes = 0;

  for (let i = 0; i < totalMinutes; i++) {
    const tick = new Date(startUtc.getTime() + i * 60000);
    if (isHappyHourMinute(tick, config)) {
      happyHourMinutes += 1;
    } else {
      regularMinutes += 1;
    }
  }

  const happyHourAmount = Math.round((happyHourMinutes * happyHourRate) / 60);
  const regularAmount = Math.round((regularMinutes * regularRate) / 60);
  const totalAmount = happyHourAmount + regularAmount;

  let tariffLabel: "Happy Hour" | "Reguler" | "Campuran" = "Reguler";
  let badgeText = `Reguler ${formatRupiah(regularRate)}/jam`;
  let formulaText = "";

  const formatHours = (mins: number) => {
    const hrs = mins / 60;
    return Number.isInteger(hrs) ? `${hrs} Jam` : `${hrs.toFixed(1).replace(".", ",")} Jam`;
  };

  if (happyHourMinutes > 0 && regularMinutes > 0) {
    tariffLabel = "Campuran";
    badgeText = `Campuran (HH + Reguler)`;
    formulaText = `${formatHours(happyHourMinutes)} × ${formatRupiah(happyHourRate)} + ${formatHours(regularMinutes)} × ${formatRupiah(regularRate)}`;
  } else if (happyHourMinutes > 0) {
    tariffLabel = "Happy Hour";
    badgeText = `Happy Hour ${formatRupiah(happyHourRate)}/jam`;
    formulaText = `${formatHours(happyHourMinutes)} × ${formatRupiah(happyHourRate)}`;
  } else {
    tariffLabel = "Reguler";
    badgeText = `Reguler ${formatRupiah(regularRate)}/jam`;
    formulaText = `${formatHours(regularMinutes)} × ${formatRupiah(regularRate)}`;
  }

  return {
    totalMinutes,
    happyHourMinutes,
    regularMinutes,
    happyHourRate,
    regularRate,
    happyHourAmount,
    regularAmount,
    totalAmount,
    tariffLabel,
    badgeText,
    formulaText,
  };
}

export interface OperatingHoursResult {
  valid: boolean;
  message?: string;
}

export function validateOperatingHours(
  startUtc: Date,
  endUtc: Date,
  config: TariffConfig = DEFAULT_TARIFF_CONFIG
): OperatingHoursResult {
  if (endUtc <= startUtc) {
    return { valid: false, message: "Jam selesai harus lebih besar dari jam mulai." };
  }

  const startParts = getWITADateParts(startUtc);
  // Check endUtc minus 1ms so closing exactly at 22:00 or 23:00 is valid on the same day
  const endInclusive = new Date(endUtc.getTime() - 1000);
  const endParts = getWITADateParts(endInclusive);

  if (
    startParts.year !== endParts.year ||
    startParts.month !== endParts.month ||
    startParts.day !== endParts.day
  ) {
    return {
      valid: false,
      message: "Pemesanan tidak dapat melewati tengah malam (jam operasional maks. 22.00 / 23.00 WITA).",
    };
  }

  const isWeekend = startParts.isoWeekday === 6 || startParts.isoWeekday === 7;
  const openStr = isWeekend ? config.weekendOpen : config.weekdayOpen;
  const closeStr = isWeekend ? config.weekendClose : config.weekdayClose;

  const openMin = toMinutesOfDay(openStr);
  const closeMin = toMinutesOfDay(closeStr);
  const startMin = startParts.hour * 60 + startParts.minute;
  const endMin = Math.round((endUtc.getTime() - startUtc.getTime()) / 60000) + startMin;

  if (startMin < openMin || endMin > closeMin) {
    const dayGroup = isWeekend ? "Sabtu–Minggu" : "Senin–Jumat";
    return {
      valid: false,
      message: `Di luar jam operasional ${dayGroup} (${openStr.replace(":", ".")}–${closeStr.replace(":", ".")} WITA).`,
    };
  }

  return { valid: true };
}
