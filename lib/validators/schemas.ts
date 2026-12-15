import { z } from "zod";

const hourlyDurationMinutesSchema = z.coerce
  .number()
  .int()
  .min(60, "Durasi penyewaan minimal 1 jam.")
  .max(720, "Durasi penyewaan maksimal 12 jam.")
  .refine((val) => val % 60 === 0, {
    message: "Durasi penyewaan harus kelipatan 1 jam (60 menit).",
  });

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi."),
  password: z.string().min(1, "Password wajib diisi."),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Password saat ini wajib diisi."),
    newPassword: z.string().min(6, "Password baru minimal 6 karakter."),
    confirmPassword: z.string().min(1, "Konfirmasi password wajib diisi."),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Konfirmasi password tidak cocok.",
    path: ["confirmPassword"],
  });

export const tableStatusSchema = z
  .object({
    status: z.enum(["AVAILABLE", "MAINTENANCE"]),
    isActive: z.boolean().optional(),
    maintenanceNote: z.string().trim().max(250, "Catatan maksimal 250 karakter.").optional(),
  })
  .refine(
    (d) =>
      d.status !== "MAINTENANCE" ||
      d.isActive === false ||
      (d.maintenanceNote && d.maintenanceNote.length >= 3),
    {
      message: "Catatan perawatan wajib diisi (minimal 3 karakter).",
      path: ["maintenanceNote"],
    }
  );

export const tableManageSchema = z.object({
  name: z.string().trim().min(2, "Nama meja wajib diisi."),
  hourlyRate: z.coerce.number().int().min(10000, "Tarif minimal Rp10.000/jam."),
  isActive: z.boolean().optional(),
});

export const createReservationSchema = z
  .object({
    customerId: z.string().min(1, "Pelanggan wajib dipilih."),
    tableId: z.string().min(1).optional(),
    tableIds: z.array(z.string().min(1)).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid."),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, "Format jam mulai tidak valid."),
    durationMinutes: hourlyDurationMinutesSchema,
    notes: z
      .string()
      .trim()
      .max(300, "Catatan reservasi maksimal 300 karakter.")
      .optional()
      .nullable(),
  })
  .refine(
    (d) => (d.tableIds && d.tableIds.length > 0) || Boolean(d.tableId),
    {
      message: "Minimal satu meja wajib dipilih.",
      path: ["tableIds"],
    }
  )
  .transform((d) => {
    const rawIds = d.tableIds && d.tableIds.length > 0 ? d.tableIds : d.tableId ? [d.tableId] : [];
    const uniqueTableIds = Array.from(new Set(rawIds));
    return {
      customerId: d.customerId,
      tableIds: uniqueTableIds,
      date: d.date,
      startTime: d.startTime,
      durationMinutes: d.durationMinutes,
      notes: d.notes && d.notes.length > 0 ? d.notes : null,
    };
  });

export const updateReservationSchema = z.object({
  tableId: z.string().min(1, "Meja wajib dipilih."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid."),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Format jam mulai tidak valid."),
  durationMinutes: hourlyDurationMinutesSchema,
  notes: z
    .string()
    .trim()
    .max(300, "Catatan reservasi maksimal 300 karakter.")
    .optional()
    .nullable(),
});

export const cancelReservationSchema = z.object({
  reason: z.string().trim().min(3, "Alasan pembatalan wajib diisi (minimal 3 karakter)."),
});

export const reviewCancelRequestSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT"]),
    note: z.string().trim().max(250).optional(),
  })
  .refine(
    (d) => d.decision !== "REJECT" || (d.note !== undefined && d.note.length >= 3),
    {
      message: "Alasan penolakan wajib diisi minimal 3 karakter.",
      path: ["note"],
    }
  );

export const payTransactionSchema = z.object({
  paymentMethod: z.enum([
    "CASH",
    "TRANSFER_BCA",
    "TRANSFER_MANDIRI",
    "TRANSFER_BRI",
    "TRANSFER_BNI",
    "QRIS",
  ]),
  cashReceived: z.coerce.number().int().min(0).optional(),
  paymentRef: z.string().trim().max(100).optional(),
  addonTotal: z.coerce.number().int().min(0).optional().default(0),
  addonNote: z.string().trim().max(120).optional(),
  discountAmount: z.coerce.number().int().min(0).optional().default(0),
  discountReason: z.string().trim().max(150).optional(),
  endSessionNow: z.boolean().optional().default(false),
});

export const voidTransactionSchema = z.object({
  reason: z.string().trim().min(3, "Alasan pembatalan transaksi wajib diisi."),
});

export const cashEntrySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid."),
  type: z.enum(["DEBIT", "KREDIT"]),
  category: z.string().trim().min(2, "Kategori wajib dipilih."),
  amount: z.coerce.number().int().min(1000, "Nominal minimal Rp1.000."),
  description: z.string().trim().min(3, "Keterangan wajib diisi (minimal 3 karakter)."),
  notes: z.string().trim().max(250).optional(),
});

export const customerSchema = z.object({
  fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter."),
  phone: z.string().trim().min(9, "Nomor telepon minimal 9 digit."),
  address: z.string().trim().max(200).optional().nullable(),
  notes: z.string().trim().max(250).optional().nullable(),
});

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2, "Nama lengkap wajib diisi."),
  username: z
    .string()
    .trim()
    .min(3, "Username minimal 3 karakter.")
    .regex(/^[a-z0-9_]+$/i, "Username hanya boleh huruf, angka, dan garis bawah."),
  role: z.enum(["OWNER", "MANAGER", "CASHIER", "GAME_MASTER"]),
  password: z.string().min(6, "Password awal minimal 6 karakter."),
  mustChangePassword: z.boolean().optional().default(true),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2, "Nama lengkap wajib diisi."),
  role: z.enum(["OWNER", "MANAGER", "CASHIER", "GAME_MASTER"]),
});

export const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, "Password baru minimal 6 karakter."),
});
