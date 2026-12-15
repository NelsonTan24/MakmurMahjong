"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  UserPlus,
  CalendarDays,
  Clock,
  Table as TableIcon,
  GanttChart,
  Edit3,
  Search,
  BellRing,
  Check,
  X,
  Eye,
  FileText,
} from "lucide-react";
import { clsx } from "clsx";
import { can, type RoleType } from "@/lib/auth/permissions";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import { DatePicker } from "@/components/ui/DatePicker";
import { EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import {
  formatDurasi,
  formatDurasiCountdown,
  formatHariTanggalWITA,
  formatJamWITA,
  formatRupiah,
  formatTanggalInputWITA,
  formatTanggalWITA,
} from "@/lib/format";

export interface ReservationItem {
  id: string;
  code: string;
  tableId: string;
  customerId: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  tariffLabel: string;
  estimatedTotal: number;
  notes: string | null;
  cancelReason: string | null;
  cancelRequestStatus: "NONE" | "PENDING" | "APPROVED" | "REJECTED";
  cancelRequestedAt: string | null;
  cancelDecisionNote: string | null;
  table: { id: string; number: number; name: string; status: string };
  customer: { id: string; code: string; fullName: string; phone: string };
  transaction: { id: string; code: string; status: string; totalAmount: number } | null;
}

export interface TableOption {
  id: string;
  number: number;
  name: string;
  status: string;
  hourlyRate: number;
}

export interface CustomerOption {
  id: string;
  code: string;
  fullName: string;
  phone: string;
}

interface AvailabilityResponse {
  available: boolean;
  reason?: string;
  tableCount?: number;
  operatingHoursValid: boolean;
  operatingHoursMessage?: string;
  conflictingTableIds: string[];
  activeTableIds?: string[];
  scheduledTableIds?: string[];
  conflict?: {
    reservationId: string;
    reservationCode: string;
    customerName: string;
    startJam: string;
    endJam: string;
    availableTableNames: string[];
  };
  tarif: {
    totalAmount: number;
    tariffLabel: string;
    badgeText: string;
    formulaText: string;
  };
}

const DURATION_OPTIONS = [
  { minutes: 60, label: "1 Jam" },
  { minutes: 120, label: "2 Jam" },
  { minutes: 180, label: "3 Jam" },
  { minutes: 240, label: "4 Jam" },
  { minutes: 300, label: "5 Jam" },
  { minutes: 360, label: "6 Jam" },
];

export function PemesananClient({
  initialReservations,
  initialPendingCancelRequests,
  initialTables,
  initialCustomers,
  initialServerTimeMs,
  userRole,
  preselectedTableId,
}: {
  initialReservations: ReservationItem[];
  initialPendingCancelRequests: ReservationItem[];
  initialTables: TableOption[];
  initialCustomers: CustomerOption[];
  initialServerTimeMs: number;
  userRole: RoleType;
  preselectedTableId?: string;
}) {
  const { showToast } = useToast();
  const [reservations, setReservations] = useState<ReservationItem[]>(initialReservations);
  const [pendingRequests, setPendingRequests] = useState<ReservationItem[]>(
    initialPendingCancelRequests
  );
  const [tables, setTables] = useState<TableOption[]>(initialTables);
  const [customers, setCustomers] = useState<CustomerOption[]>(initialCustomers);
  const [nowMs, setNowMs] = useState<number>(initialServerTimeMs);
  const canCancel = can(userRole, "reservation:cancel");

  // Filters
  const todayWita = formatTanggalInputWITA(new Date(initialServerTimeMs));
  const [filterDate, setFilterDate] = useState<string>("");
  const [filterTableId, setFilterTableId] = useState<string>("ALL");
  const [showCancelledOnly, setShowCancelledOnly] = useState(false);
  const [viewMode, setViewMode] = useState<"TABLE" | "TIMELINE">("TABLE");

  // Form State (supports 1 or more tables for one customer)
  const [customerId, setCustomerId] = useState<string>("");
  const [customerSearch, setCustomerSearch] = useState<string>("");
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>(
    preselectedTableId ? [preselectedTableId] : []
  );
  const [date, setDate] = useState<string>(todayWita);
  const [startTime, setStartTime] = useState<string>(
    formatJamWITA(new Date(initialServerTimeMs + 15 * 60_000))
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(0);
  const [notes, setNotes] = useState<string>("");

  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Detail Modal
  const [detailTarget, setDetailTarget] = useState<ReservationItem | null>(null);

  // Cancel Modal
  const [cancelTarget, setCancelTarget] = useState<ReservationItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Reject Cancel Request Modal
  const [rejectTarget, setRejectTarget] = useState<ReservationItem | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // Quick Add Customer Modal
  const [addCustOpen, setAddCustOpen] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustAddr, setNewCustAddr] = useState("");
  const [addCustSubmitting, setAddCustSubmitting] = useState(false);

  // Edit Reservation Modal (upcoming SCHEDULED reservations only)
  const [editTarget, setEditTarget] = useState<ReservationItem | null>(null);
  const [editTableId, setEditTableId] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editStartTime, setEditStartTime] = useState("");
  const [editDuration, setEditDuration] = useState(120);
  const [editNotes, setEditNotes] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);

  const isInitialFilterMount = useRef(true);
  const listAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs((p) => p + 15_000), 15_000);
    return () => clearInterval(id);
  }, []);

  const refreshReservations = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;

    const params = new URLSearchParams();
    if (filterDate) params.set("date", filterDate);
    if (filterTableId !== "ALL") params.set("tableId", filterTableId);
    if (showCancelledOnly) params.set("includeCancelled", "1");

    try {
      const res = await fetch(`/api/reservations?${params.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.ok) {
        const json = (await res.json()) as {
          serverTimeMs: number;
          reservations: ReservationItem[];
          pendingCancelRequests?: ReservationItem[];
          tables: TableOption[];
          customers: CustomerOption[];
        };
        setReservations(json.reservations);
        if (json.pendingCancelRequests) {
          setPendingRequests(json.pendingCancelRequests);
        }
        setTables(json.tables);
        setCustomers(json.customers);
        setNowMs(json.serverTimeMs);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        // ignore transient errors
      }
    }
  }, [filterDate, filterTableId, showCancelledOnly]);

  useEffect(() => {
    if (isInitialFilterMount.current) {
      isInitialFilterMount.current = false;
      return;
    }
    void refreshReservations();
  }, [refreshReservations]);

  // Real-time conflict & tariff check from database whenever date/time/duration/tables change
  useEffect(() => {
    const fallbackTableIds = tables
      .filter((t) => t.status !== "MAINTENANCE")
      .map((t) => t.id);
    const targetTableIds =
      selectedTableIds.length > 0 ? selectedTableIds : fallbackTableIds;

    if (!date || !startTime || targetTableIds.length === 0) {
      setAvailability(null);
      setChecking(false);
      return;
    }

    const effectiveDuration = durationMinutes >= 60 ? durationMinutes : 60;
    const controller = new AbortController();
    setChecking(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/reservations/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            tableIds: targetTableIds,
            date,
            startTime,
            durationMinutes: effectiveDuration,
          }),
        });
        if (!controller.signal.aborted && res.ok) {
          const json = (await res.json()) as AvailabilityResponse;
          setAvailability(json);
          if (selectedTableIds.length > 0 && json.conflictingTableIds.length > 0) {
            const busySet = new Set(json.conflictingTableIds);
            if (selectedTableIds.some((id) => busySet.has(id))) {
              setSelectedTableIds((prev) => prev.filter((id) => !busySet.has(id)));
            }
          }
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          // ignore transient errors
        }
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }, 180);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [tables, selectedTableIds, date, startTime, durationMinutes]);

  const computeEndTimeText = (start: string, mins: number) => {
    const [hStr = "0", mStr = "0"] = start.split(":");
    const total = Number(hStr) * 60 + Number(mStr) + mins;
    const hh = String(Math.floor(total / 60) % 24).padStart(2, "0");
    const mm = String(total % 60).padStart(2, "0");
    return `${hh}:${mm}`;
  };

  const toggleTableSelection = (id: string) => {
    setSelectedTableIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectedTables = tables.filter((t) => selectedTableIds.includes(t.id));
  const selectedCustomer = customers.find((c) => c.id === customerId);
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const conflictingSet = new Set(availability?.conflictingTableIds ?? []);
  const activeTableSet = new Set(availability?.activeTableIds ?? []);
  const scheduledTableSet = new Set(availability?.scheduledTableIds ?? []);

  const isFormReady =
    Boolean(customerId) &&
    selectedTableIds.length > 0 &&
    Boolean(date) &&
    Boolean(startTime) &&
    durationMinutes >= 60;
  const canSubmit = isFormReady && availability?.available === true && !checking;

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          tableIds: selectedTableIds,
          date,
          startTime,
          durationMinutes,
          notes: notes.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        reservation?: { code: string };
        reservations?: Array<{ code: string }>;
      };
      if (!res.ok) {
        showToast(json.error ?? "Gagal menyimpan pemesanan.", "error");
        return;
      }
      const createdCount = json.reservations?.length ?? 1;
      const codes = json.reservations?.map((r) => r.code).join(", ") ?? json.reservation?.code ?? "";
      showToast(
        createdCount > 1
          ? `${createdCount} pemesanan meja (${codes}) berhasil dicatat!`
          : `Pemesanan ${codes} berhasil dicatat!`,
        "success"
      );
      setCustomerId("");
      setCustomerSearch("");
      setSelectedTableIds([]);
      setDurationMinutes(0);
      setNotes("");
      setAvailability(null);
      await refreshReservations();
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelSubmitting(true);
    try {
      const res = await fetch(`/api/reservations/${cancelTarget.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal membatalkan reservasi.", "error");
        return;
      }
      showToast(`Reservasi ${cancelTarget.code} dibatalkan dan meja kembali tersedia.`, "success");
      setCancelTarget(null);
      setCancelReason("");
      await refreshReservations();
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleApproveCancelRequest = async (item: ReservationItem) => {
    setReviewingId(item.id);
    try {
      const res = await fetch(`/api/reservations/${item.id}/cancel-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "APPROVE" }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal menyetujui pembatalan.", "error");
        return;
      }
      showToast(`Pengajuan batal ${item.code} disetujui & meja kembali tersedia.`, "success");
      await refreshReservations();
    } finally {
      setReviewingId(null);
    }
  };

  const handleRejectCancelRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setReviewingId(rejectTarget.id);
    try {
      const res = await fetch(`/api/reservations/${rejectTarget.id}/cancel-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "REJECT", note: rejectNote }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal menolak pengajuan pembatalan.", "error");
        return;
      }
      showToast(`Pengajuan pembatalan ${rejectTarget.code} ditolak.`, "success");
      setRejectTarget(null);
      setRejectNote("");
      await refreshReservations();
    } finally {
      setReviewingId(null);
    }
  };

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddCustSubmitting(true);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: newCustName,
          phone: newCustPhone,
          address: newCustAddr || null,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        customer?: CustomerOption;
      };
      if (!res.ok || !json.customer) {
        showToast(json.error ?? "Gagal menyimpan pelanggan baru.", "error");
        return;
      }
      setCustomers((prev) => [...prev, json.customer!]);
      setCustomerId(json.customer.id);
      setCustomerSearch(`${json.customer.fullName} — ${json.customer.phone}`);
      setAddCustOpen(false);
      setNewCustName("");
      setNewCustPhone("");
      setNewCustAddr("");
      showToast(`Pelanggan ${json.customer.fullName} ditambahkan.`, "success");
    } finally {
      setAddCustSubmitting(false);
    }
  };

  const openEditModal = (r: ReservationItem) => {
    setEditTarget(r);
    setEditTableId(r.tableId);
    setEditDate(formatTanggalInputWITA(r.startTime));
    setEditStartTime(formatJamWITA(r.startTime));
    setEditDuration(Math.max(60, Math.round(r.durationMinutes / 60) * 60));
    setEditNotes(r.notes ?? "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditSubmitting(true);
    try {
      const res = await fetch(`/api/reservations/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableId: editTableId,
          date: editDate,
          startTime: editStartTime,
          durationMinutes: editDuration,
          notes: editNotes.trim() || null,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal memperbarui jadwal.", "error");
        return;
      }
      showToast(`Jadwal ${editTarget.code} berhasil diperbarui.`, "success");
      setEditTarget(null);
      await refreshReservations();
    } finally {
      setEditSubmitting(false);
    }
  };

  const timelineDate = filterDate || todayWita;
  const timelineHours = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left Form Card */}
      <section className="xl:col-span-5">
        <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
          <h2 className="text-lg font-extrabold text-ink">Buat Pemesanan Baru</h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Kolom bertanda (<span className="text-danger font-bold">*</span>) wajib diisi. Satu pelanggan dapat memesan lebih dari satu meja sekaligus.
          </p>

          <form onSubmit={(e) => void handleSubmitBooking(e)} className="mt-5 space-y-4">
            {/* Searchable Customer Combobox + Quick Add */}
            <div className="relative">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-ink">
                  Pilih Pelanggan <span className="text-danger">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setAddCustOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  + Pelanggan Baru
                </button>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  placeholder="-- Cari atau pilih pelanggan terdaftar --"
                  value={
                    customerDropdownOpen
                      ? customerSearch
                      : selectedCustomer
                        ? `${selectedCustomer.fullName} — ${selectedCustomer.phone}`
                        : customerSearch
                  }
                  onFocus={() => {
                    setCustomerDropdownOpen(true);
                    setCustomerSearch("");
                  }}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value);
                    setCustomerDropdownOpen(true);
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface pl-10 pr-4 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>

              {customerDropdownOpen && (
                <div className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-line-subtle bg-surface shadow-[var(--shadow-floating)]">
                  {filteredCustomers.length === 0 ? (
                    <div className="p-3 text-xs text-ink-secondary">
                      Pelanggan tidak ditemukan. Klik &ldquo;+ Pelanggan Baru&rdquo;.
                    </div>
                  ) : (
                    filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setCustomerId(c.id);
                          setCustomerSearch(`${c.fullName} — ${c.phone}`);
                          setCustomerDropdownOpen(false);
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm hover:bg-avail-bg"
                      >
                        <span className="font-semibold text-ink">{c.fullName}</span>
                        <span className="text-xs text-ink-secondary">{c.phone}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Tanggal, Jam Mulai & Durasi (Satuan Jam) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink">
                  Tanggal Sewa <span className="text-danger">*</span>
                </label>
                <DatePicker
                  ariaLabel="Tanggal Sewa"
                  value={date}
                  onChange={setDate}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink">
                  Jam Mulai (WITA) <span className="text-danger">*</span>
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className={clsx(
                    "w-full min-h-[44px] rounded-xl border px-3 text-sm font-semibold focus:outline-none focus:ring-2",
                    availability && !availability.available
                      ? "border-rented-border bg-rented-bg text-danger"
                      : selectedTableIds.length > 0 &&
                          durationMinutes >= 60 &&
                          availability?.available
                        ? "border-avail-border bg-avail-bg text-ink"
                        : "border-line-input bg-surface text-ink"
                  )}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink">
                  Durasi (Jam) <span className="text-danger">*</span>
                </label>
                <SelectDropdown
                  ariaLabel="Durasi (Jam)"
                  value={durationMinutes}
                  placeholder="-- Pilih jam --"
                  onChange={setDurationMinutes}
                  options={DURATION_OPTIONS.map((opt) => ({
                    value: opt.minutes,
                    label: opt.label,
                    hint: startTime
                      ? `s/d ${computeEndTimeText(startTime, opt.minutes)}`
                      : undefined,
                  }))}
                />
              </div>
            </div>

            {/* Multi-Table Selection (1 Customer -> M Reservations) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-ink">
                  Pilih Meja ({selectedTableIds.length} dipilih){" "}
                  <span className="text-danger">*</span>
                </label>
                {selectedTableIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedTableIds([])}
                    className="text-[11px] font-bold text-ink-secondary hover:text-danger"
                  >
                    Hapus pilihan
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {tables.map((t) => {
                  const isMaint = t.status === "MAINTENANCE";
                  const isSelected = selectedTableIds.includes(t.id);
                  const isBusy = conflictingSet.has(t.id);
                  const isActive = activeTableSet.has(t.id);
                  const isScheduled = scheduledTableSet.has(t.id);

                  const isDisabled = isMaint || isBusy;

                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => {
                        if (isDisabled) return;
                        toggleTableSelection(t.id);
                      }}
                      className={clsx(
                        "flex flex-col items-start rounded-xl border px-3 py-2 text-left text-xs transition-all",
                        isMaint
                          ? "cursor-not-allowed border-maint-border/60 bg-maint-bg/60 text-maint-text opacity-75"
                          : isBusy
                            ? "cursor-not-allowed border-rented-border/60 bg-rented-bg/60 text-rented-text opacity-75"
                            : isSelected
                              ? "border-brand bg-brand text-surface shadow-[0_2px_0_var(--brand-primary-lip)]"
                              : "border-line-input bg-surface text-ink hover:border-brand hover:bg-avail-bg/50"
                      )}
                    >
                      <span className="font-extrabold">{t.name}</span>
                      <span
                        className={clsx(
                          "mt-0.5 text-[10px] font-semibold",
                          isSelected && !isBusy ? "text-surface/85" : "text-ink-secondary"
                        )}
                      >
                        {isMaint
                          ? "Perawatan"
                          : isActive
                            ? "Sedang digunakan"
                            : isScheduled || isBusy
                              ? "Dipesan"
                              : "Tersedia"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Kolom Catatan Reservasi */}
            <div>
              <label
                htmlFor="reservation-notes"
                className="mb-1.5 block text-xs font-bold text-ink"
              >
                Catatan Reservasi (Opsional)
              </label>
              <textarea
                id="reservation-notes"
                rows={2}
                maxLength={300}
                placeholder="Contoh: Minta meja dekat jendela / rombongan 2 meja / butuh bantuan Game Master"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-line-input bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            {/* Dynamic Validation & Tariff Box */}
            {selectedTableIds.length === 0 || durationMinutes < 60 || !availability ? (
              <div className="rounded-2xl border border-line-subtle bg-muted p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-ink">
                    Estimasi Total Biaya
                  </span>
                  <span className="text-lg font-extrabold text-ink">Rp0</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  Pilih satu atau lebih meja, jam mulai, dan durasi (kelipatan 1 jam) untuk menghitung tarif otomatis.
                </p>
              </div>
            ) : (
              <>
                {availability.available ? (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-avail-border bg-avail-bg p-4 text-xs">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-avail-border" />
                    <div>
                      <div className="font-extrabold text-avail-border">
                        JADWAL TERSEDIA &amp; AMAN
                      </div>
                      <p className="mt-0.5 text-ink">
                        <strong>{selectedTables.map((t) => t.name).join(", ")}</strong> tersedia pada pukul{" "}
                        <strong>
                          {startTime} – {computeEndTimeText(startTime, durationMinutes)} WITA
                        </strong>
                        .
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-rented-border bg-rented-bg p-4 text-xs">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                    <div>
                      <div className="font-extrabold text-danger">
                        {availability.conflict
                          ? "JADWAL BENTROK TERDETEKSI!"
                          : "JADWAL TIDAK DAPAT DIPROSES"}
                      </div>
                      <p className="mt-0.5 leading-relaxed text-rented-text">
                        {availability.reason}
                        {availability.conflict &&
                          availability.conflict.availableTableNames.length > 0 && (
                            <>
                              {" "}
                              Silakan pilih meja lain (
                              <strong>
                                {availability.conflict.availableTableNames.join(", ")} tersedia
                              </strong>
                              ) atau ubah jam mulai.
                            </>
                          )}
                      </p>
                    </div>
                  </div>
                )}

                {/* Tariff Calculation Box */}
                <div className="rounded-2xl border border-avail-border/60 bg-avail-bg/60 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink-secondary">
                      Tarif Diterapkan
                    </span>
                    <span className="rounded-full border border-cream-border/60 bg-cream px-2.5 py-0.5 font-extrabold text-brand">
                      {availability.tarif.badgeText}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink-secondary">
                      Perhitungan Otomatis
                    </span>
                    <span className="font-bold text-ink">
                      {availability.tarif.formulaText}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-avail-border/30 pt-2">
                    <span className="text-sm font-extrabold text-brand">
                      Estimasi Total Biaya
                    </span>
                    <span className="text-xl font-extrabold text-brand tabular-nums">
                      {formatRupiah(availability.tarif.totalAmount)}
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* Submit Button */}
            {!isFormReady ? (
              <Button variant="subtle" fullWidth disabled>
                Lengkapi Data Pemesanan
              </Button>
            ) : availability && !availability.available ? (
              <Button variant="outline-red" fullWidth disabled>
                Tidak Dapat Disimpan (Jadwal Bentrok)
              </Button>
            ) : (
              <Button
                type="submit"
                fullWidth
                disabled={!canSubmit}
                loading={submitting}
              >
                {selectedTableIds.length > 1
                  ? `Konfirmasi & Simpan ${selectedTableIds.length} Meja`
                  : "Konfirmasi & Simpan Pemesanan"}
              </Button>
            )}
          </form>
        </div>
      </section>

      {/* Right Schedule Table / Timeline Card */}
      <section className="xl:col-span-7 space-y-5">
        {/* Pending Customer Cancellation Requests Panel */}
        {pendingRequests.length > 0 && canCancel && (
          <div className="rounded-2xl border border-maint-border bg-maint-bg/70 p-5 shadow-[var(--shadow-raised)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-maint-text">
                <BellRing className="h-4 w-4" />
                Permintaan Pembatalan Pelanggan ({pendingRequests.length})
              </div>
              <span className="text-[11px] font-semibold text-ink-secondary">
                Dapat diproses oleh Pemilik maupun Kasir
              </span>
            </div>

            <div className="space-y-2.5">
              {pendingRequests.map((reqItem) => (
                <div
                  key={reqItem.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-subtle bg-surface p-3.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 font-extrabold text-ink">
                      <span>
                        {reqItem.code} • {reqItem.table.name} — {reqItem.customer.fullName}
                      </span>
                    </div>
                    <div className="text-ink-secondary">
                      Jadwal: {formatTanggalWITA(reqItem.startTime)}{" "}
                      {formatJamWITA(reqItem.startTime)}–{formatJamWITA(reqItem.endTime)} WITA •{" "}
                      Alasan: <strong className="text-ink">{reqItem.cancelReason}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reviewingId === reqItem.id}
                      onClick={() => {
                        setRejectTarget(reqItem);
                        setRejectNote("");
                      }}
                    >
                      <X className="h-3.5 w-3.5" />
                      Tolak
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={reviewingId === reqItem.id}
                      loading={reviewingId === reqItem.id}
                      onClick={() => void handleApproveCancelRequest(reqItem)}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Setujui Batal
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-extrabold text-ink">Jadwal Reservasi</h2>
              <div className="inline-flex rounded-xl border border-line-input bg-muted p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setShowCancelledOnly(false)}
                  className={clsx(
                    "rounded-lg px-2.5 py-1 font-bold",
                    !showCancelledOnly ? "bg-surface text-brand shadow-sm" : "text-ink-secondary"
                  )}
                >
                  Aktif
                </button>
                <button
                  type="button"
                  onClick={() => setShowCancelledOnly(true)}
                  className={clsx(
                    "rounded-lg px-2.5 py-1 font-bold",
                    showCancelledOnly ? "bg-surface text-danger shadow-sm" : "text-ink-secondary"
                  )}
                >
                  Dibatalkan
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-line-input bg-muted p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("TABLE")}
                  className={clsx(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold",
                    viewMode === "TABLE"
                      ? "bg-surface text-brand shadow-sm"
                      : "text-ink-secondary"
                  )}
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  Tabel
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("TIMELINE")}
                  className={clsx(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold",
                    viewMode === "TIMELINE"
                      ? "bg-surface text-brand shadow-sm"
                      : "text-ink-secondary"
                  )}
                >
                  <GanttChart className="h-3.5 w-3.5" />
                  Linimasa
                </button>
              </div>

              <DatePicker
                ariaLabel="Filter tanggal reservasi"
                value={filterDate}
                onChange={setFilterDate}
                placeholder="Semua Tanggal"
                triggerClassName="min-h-[38px] text-xs min-w-[145px]"
              />
              {filterDate && (
                <button
                  type="button"
                  onClick={() => setFilterDate("")}
                  className="text-xs font-bold text-brand hover:underline"
                >
                  Semua
                </button>
              )}

              <SelectDropdown
                ariaLabel="Filter meja"
                value={filterTableId}
                onChange={setFilterTableId}
                triggerClassName="min-h-[38px] text-xs"
                options={[
                  { value: "ALL", label: "Semua Meja" },
                  ...tables.map((t) => ({ value: t.id, label: t.name })),
                ]}
              />
            </div>
          </div>

          {viewMode === "TABLE" ? (
            reservations.length === 0 ? (
              <div className="mt-5">
                <EmptyState
                  icon={<CalendarDays className="h-6 w-6" />}
                  title="Belum ada jadwal reservasi"
                  description="Gunakan formulir di sebelah kiri untuk mencatat pemesanan meja baru."
                />
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line-subtle bg-muted text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                      <th className="px-3 py-3">Kode &amp; Meja</th>
                      <th className="px-3 py-3">Pelanggan</th>
                      <th className="px-3 py-3">Jadwal (WITA)</th>
                      <th className="px-3 py-3">Tarif &amp; Total</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-3 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {reservations.map((r) => {
                      const isConflictingRow =
                        availability?.conflict?.reservationId === r.id;
                      const startMs = new Date(r.startTime).getTime();
                      const endMs = new Date(r.endTime).getTime();
                      const isRunning = nowMs >= startMs && nowMs < endMs;
                      const isUpcoming = nowMs < startMs;
                      const remMin = isRunning
                        ? Math.max(0, Math.ceil((endMs - nowMs) / 60_000))
                        : isUpcoming
                          ? Math.max(0, Math.ceil((startMs - nowMs) / 60_000))
                          : 0;

                      return (
                        <tr
                          key={r.id}
                          className={clsx(
                            "transition-colors",
                            isConflictingRow
                              ? "bg-rented-bg"
                              : "hover:bg-muted/60"
                          )}
                        >
                          <td className="px-3 py-3.5 align-top">
                            <div className="font-extrabold text-ink">{r.code}</div>
                            <div
                              className={clsx(
                                "mt-0.5 font-semibold",
                                isConflictingRow ? "text-danger" : "text-ink-secondary"
                              )}
                            >
                              {r.table.name}
                              {isConflictingRow && " (Bentrok)"}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 align-top">
                            <div className="font-bold text-ink">
                              {r.customer.fullName}
                            </div>
                            <div className="mt-0.5 text-ink-secondary">
                              {r.customer.phone}
                            </div>
                            {r.notes && (
                              <div
                                className="mt-1 inline-flex max-w-[170px] items-center gap-1 truncate rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary"
                                title={r.notes}
                              >
                                <FileText className="h-3 w-3 shrink-0" />
                                <span className="truncate">{r.notes}</span>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3.5 align-top whitespace-nowrap">
                            <div className="font-bold text-ink">
                              {formatJamWITA(r.startTime)} – {formatJamWITA(r.endTime)}
                            </div>
                            <div className="mt-0.5 text-ink-secondary">
                              {formatTanggalWITA(r.startTime)} •{" "}
                              {formatDurasi(r.durationMinutes)}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 align-top">
                            <div className="font-extrabold text-ink">
                              {formatRupiah(r.estimatedTotal)}
                            </div>
                            <div
                              className={clsx(
                                "mt-0.5 font-bold",
                                r.tariffLabel === "Happy Hour"
                                  ? "text-maint-text"
                                  : "text-ink-secondary"
                              )}
                            >
                              {r.tariffLabel}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 align-top">
                            {r.status === "CANCELLED" ? (
                              <div>
                                <Badge tone="red">Dibatalkan</Badge>
                                {r.cancelReason && (
                                  <div
                                    className="mt-1 text-[11px] text-ink-secondary max-w-[150px] truncate"
                                    title={r.cancelReason}
                                  >
                                    {r.cancelReason}
                                  </div>
                                )}
                              </div>
                            ) : isRunning ? (
                              <div>
                                <Badge tone="red">
                                  <Clock className="h-3 w-3" />
                                  Sisa {formatDurasiCountdown(remMin)}
                                </Badge>
                                <div className="mt-1 text-[11px] text-ink-secondary">
                                  Sedang digunakan
                                </div>
                              </div>
                            ) : isUpcoming ? (
                              <div className="space-y-1">
                                <Badge tone="blue">
                                  <Clock className="h-3 w-3" />
                                  {formatDurasiCountdown(remMin)} lagi
                                </Badge>
                                {r.cancelRequestStatus === "PENDING" ? (
                                  <Badge tone="amber">Pengajuan Batal</Badge>
                                ) : (
                                  <div className="text-[11px] text-ink-secondary">
                                    Dipesan
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div>
                                <Badge tone="neutral">Selesai</Badge>
                                <div className="mt-1 text-[11px] font-semibold text-ink-secondary">
                                  {r.transaction?.status === "PAID"
                                    ? "Lunas"
                                    : "Belum Lunas"}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3.5 align-top text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                title="Lihat detail reservasi"
                                onClick={() => setDetailTarget(r)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-line-input bg-surface px-2 text-xs font-bold text-ink-secondary hover:bg-muted hover:text-ink"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Detail
                              </button>

                              {r.status !== "CANCELLED" &&
                                r.transaction?.status !== "PAID" && (
                                  <>
                                    {isUpcoming && (
                                      <button
                                        type="button"
                                        title="Ubah jadwal reservasi"
                                        onClick={() => openEditModal(r)}
                                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-line-input bg-surface px-2.5 text-xs font-bold text-ink hover:bg-muted"
                                      >
                                        <Edit3 className="h-3 w-3" />
                                        Ubah
                                      </button>
                                    )}
                                    {canCancel && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCancelTarget(r);
                                          setCancelReason(r.cancelReason ?? "");
                                        }}
                                        className="inline-flex min-h-[34px] items-center rounded-lg border border-rented-border bg-surface px-2.5 text-xs font-bold text-danger hover:bg-rented-bg"
                                      >
                                        Batal
                                      </button>
                                    )}
                                  </>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            /* Linimasa View per Meja (10.00 - 23.00 WITA) */
            <div className="mt-4 space-y-2 overflow-x-auto">
              <div className="text-xs font-semibold text-ink-secondary">
                Tampilan Linimasa Tanggal:{" "}
                <strong className="text-ink">{timelineDate}</strong> (10.00 – 23.00 WITA)
              </div>
              <div className="min-w-[640px] rounded-xl border border-line-subtle bg-muted p-3 space-y-2">
                <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1 pl-22 text-[10px] font-bold text-ink-muted">
                  {timelineHours.map((h) => (
                    <div key={h}>{h}:00</div>
                  ))}
                </div>
                {tables.map((t) => {
                  const dayRows = reservations.filter(
                    (r) =>
                      r.tableId === t.id &&
                      formatTanggalInputWITA(r.startTime) === timelineDate
                  );
                  return (
                    <div key={t.id} className="flex items-center gap-2">
                      <div className="w-20 shrink-0 text-xs font-bold text-ink">
                        {t.name}
                      </div>
                      <div className="relative h-8 flex-1 rounded-lg border border-line-subtle bg-surface">
                        {dayRows.map((r) => {
                          const startJam = formatJamWITA(r.startTime);
                          const [sh = 10, sm = 0] = startJam.split(":").map(Number);
                          const startMinFrom10 = Math.max(0, (sh - 10) * 60 + sm);
                          const totalSpanMin = 13 * 60;
                          const leftPct = (startMinFrom10 / totalSpanMin) * 100;
                          const widthPct = Math.min(
                            100 - leftPct,
                            (r.durationMinutes / totalSpanMin) * 100
                          );
                          return (
                            <div
                              key={r.id}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              title={`${r.code} ${r.customer.fullName} (${startJam} - ${formatJamWITA(r.endTime)})${r.notes ? ` • Catatan: ${r.notes}` : ""}`}
                              className={clsx(
                                "absolute top-1 bottom-1 flex items-center overflow-hidden rounded-md px-2 text-[10px] font-bold text-surface",
                                r.status === "ACTIVE" ? "bg-danger" : "bg-brand"
                              )}
                            >
                              <span className="truncate">{r.customer.fullName}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Modal: Detail Reservasi (menampilkan Catatan) */}
      <Modal
        open={detailTarget !== null}
        onClose={() => setDetailTarget(null)}
        title={`Detail Reservasi — ${detailTarget?.code ?? ""}`}
        maxWidthClass="max-w-md"
      >
        {detailTarget && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-line-subtle bg-muted p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-ink-secondary">Kode Reservasi</span>
                <span className="font-extrabold text-ink">{detailTarget.code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">Meja</span>
                <span className="font-bold text-ink">{detailTarget.table.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">Pelanggan</span>
                <span className="font-bold text-ink">
                  {detailTarget.customer.fullName} ({detailTarget.customer.phone})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">Jadwal</span>
                <span className="font-bold text-ink">
                  {formatHariTanggalWITA(detailTarget.startTime)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">Waktu &amp; Durasi</span>
                <span className="font-bold text-ink">
                  {formatJamWITA(detailTarget.startTime)} – {formatJamWITA(detailTarget.endTime)} WITA (
                  {formatDurasi(detailTarget.durationMinutes)})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-secondary">Tarif &amp; Total</span>
                <span className="font-extrabold text-brand">
                  {formatRupiah(detailTarget.estimatedTotal)} ({detailTarget.tariffLabel})
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-line-subtle bg-surface p-4">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                Catatan Reservasi
              </div>
              <p className="text-sm text-ink leading-relaxed">
                {detailTarget.notes ? (
                  detailTarget.notes
                ) : (
                  <span className="italic text-ink-muted">Tidak ada catatan.</span>
                )}
              </p>
            </div>

            {detailTarget.status === "CANCELLED" && detailTarget.cancelReason && (
              <div className="rounded-xl border border-rented-border bg-rented-bg/40 p-3.5">
                <div className="font-bold text-danger">Alasan Pembatalan</div>
                <p className="mt-0.5 text-ink">{detailTarget.cancelReason}</p>
              </div>
            )}

            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setDetailTarget(null)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Batalkan Reservasi */}
      <Modal
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        title="Batalkan Reservasi?"
        maxWidthClass="max-w-md"
      >
        {cancelTarget && (
          <form onSubmit={(e) => void handleConfirmCancel(e)} className="space-y-4">
            <div className="rounded-xl border border-rented-border bg-rented-bg/40 p-4 text-xs space-y-1">
              <div className="text-sm font-extrabold text-danger">
                {cancelTarget.code} • {cancelTarget.table.name}
              </div>
              <div className="font-semibold text-ink">
                Pelanggan: {cancelTarget.customer.fullName} ({cancelTarget.customer.phone})
              </div>
              <div className="text-ink-secondary">
                Jadwal: {formatHariTanggalWITA(cancelTarget.startTime)} •{" "}
                {formatJamWITA(cancelTarget.startTime)} –{" "}
                {formatJamWITA(cancelTarget.endTime)} WITA (
                {formatDurasi(cancelTarget.durationMinutes)})
              </div>
              {cancelTarget.notes && (
                <div className="text-ink-secondary">
                  Catatan: {cancelTarget.notes}
                </div>
              )}
              <div className="pt-1 font-extrabold text-danger">
                Estimasi Biaya: {formatRupiah(cancelTarget.estimatedTotal)}
              </div>
            </div>

            <p className="text-xs leading-relaxed text-ink-secondary">
              Setelah dibatalkan, slot <strong>{cancelTarget.table.name}</strong> pada jam tersebut langsung tersedia kembali untuk pelanggan lain dan tagihan belum lunas terkait akan dibatalkan.
            </p>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">
                Alasan Pembatalan <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                required
                minLength={3}
                placeholder="Contoh: Pelanggan batal hadir / pindah hari"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button variant="outline" onClick={() => setCancelTarget(null)}>
                Kembali
              </Button>
              <Button type="submit" variant="danger" loading={cancelSubmitting}>
                Ya, Batalkan Reservasi
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Tolak Pengajuan Pembatalan */}
      <Modal
        open={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        title={`Tolak Pengajuan Batal — ${rejectTarget?.code ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleRejectCancelRequest(e)} className="space-y-4">
          <p className="text-xs text-ink-secondary">
            Reservasi atas nama <strong>{rejectTarget?.customer.fullName}</strong> akan tetap aktif sesuai jadwal semula.
          </p>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Alasan Penolakan <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="Contoh: Jadwal terlalu mendadak / sudah dikonfirmasi hadir"
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Kembali
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={reviewingId === rejectTarget?.id}
            >
              Tolak Pengajuan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Quick Add Pelanggan Baru */}
      <Modal
        open={addCustOpen}
        onClose={() => setAddCustOpen(false)}
        title="Tambah Pelanggan Baru"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleQuickAddCustomer(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Nama Lengkap Pelanggan <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Ko Hendra Wijaya"
              value={newCustName}
              onChange={(e) => setNewCustName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Nomor Telepon <span className="text-danger">*</span>
            </label>
            <input
              type="tel"
              required
              placeholder="Contoh: 0812-3456-7890"
              value={newCustPhone}
              onChange={(e) => setNewCustPhone(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Alamat (Opsional)
            </label>
            <input
              type="text"
              placeholder="Boleh dikosongkan"
              value={newCustAddr}
              onChange={(e) => setNewCustAddr(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAddCustOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={addCustSubmitting}>
              Simpan &amp; Pilih
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Ubah Jadwal Reservasi Mendatang */}
      <Modal
        open={editTarget !== null}
        onClose={() => setEditTarget(null)}
        title={`Ubah Jadwal — ${editTarget?.code ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">Meja</label>
            <SelectDropdown
              ariaLabel="Meja"
              value={editTableId}
              onChange={setEditTableId}
              options={tables.map((t) => ({
                value: t.id,
                label: t.name,
                disabled: t.status === "MAINTENANCE",
              }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">Tanggal</label>
              <DatePicker
                ariaLabel="Tanggal"
                value={editDate}
                onChange={setEditDate}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">Jam Mulai</label>
              <input
                type="time"
                value={editStartTime}
                onChange={(e) => setEditStartTime(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">Durasi (Jam)</label>
            <SelectDropdown
              ariaLabel="Durasi (Jam)"
              value={editDuration}
              onChange={setEditDuration}
              options={DURATION_OPTIONS.map((opt) => ({
                value: opt.minutes,
                label: opt.label,
                hint: editStartTime
                  ? `s/d ${computeEndTimeText(editStartTime, opt.minutes)}`
                  : undefined,
              }))}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Catatan Reservasi (Opsional)
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Catatan tambahan..."
              className="w-full rounded-xl border border-line-input bg-surface px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              Batal
            </Button>
            <Button type="submit" loading={editSubmitting}>
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
