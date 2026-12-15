"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ReceiptText,
  Printer,
  Search,
  Ban,
  PlusCircle,
} from "lucide-react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Pagination, EmptyState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import {
  formatDurasi,
  formatJamWITA,
  formatRupiah,
  formatTanggalWITA,
} from "@/lib/format";
import { can, type RoleType } from "@/lib/auth/permissions";

export interface TransactionRow {
  id: string;
  code: string;
  durationMinutes: number;
  tariffLabel: string;
  tariffDetail: string;
  subtotal: number;
  addonTotal: number;
  addonNote: string | null;
  discountAmount: number;
  discountReason: string | null;
  totalAmount: number;
  status: "UNPAID" | "PAID" | "VOIDED";
  paymentMethod: string | null;
  paymentRef: string | null;
  cashReceived: number | null;
  changeAmount: number | null;
  paidAt: string | null;
  createdAt: string;
  table: { id: string; name: string; number: number };
  customer: { id: string; code: string; fullName: string; phone: string };
  cashier: { id: string; fullName: string };
  reservation: {
    id: string;
    code: string;
    startTime: string;
    endTime: string;
    tariffLabel: string;
  } | null;
}

export interface BusinessInfo {
  name: string;
  address: string;
  footer: string;
}

const PAYMENT_LABELS: Record<string, string> = {
  CASH: "Tunai",
  TRANSFER_BCA: "Transfer BCA",
  TRANSFER_MANDIRI: "Transfer Mandiri",
  TRANSFER_BRI: "Transfer BRI",
  TRANSFER_BNI: "Transfer BNI",
  QRIS: "QRIS",
};

export function TransaksiClient({
  initialTransactions,
  initialCounts,
  initialBusinessInfo,
  userRole,
  preselectedId,
}: {
  initialTransactions: TransactionRow[];
  initialCounts: { all: number; unpaid: number; paid: number };
  initialBusinessInfo: BusinessInfo;
  userRole: RoleType;
  preselectedId?: string;
}) {
  const { showToast } = useToast();
  const [transactions, setTransactions] = useState<TransactionRow[]>(initialTransactions);
  const [counts, setCounts] = useState(initialCounts);
  const [businessInfo, setBusinessInfo] = useState(initialBusinessInfo);

  const [tab, setTab] = useState<"ALL" | "UNPAID" | "PAID">("ALL");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(initialCounts.all);
  const isInitialMount = useRef(true);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(preselectedId ?? null);

  // Payment form state
  const [methodGroup, setMethodGroup] = useState<"CASH" | "TRANSFER">("CASH");
  const [transferChannel, setTransferChannel] = useState<
    "TRANSFER_BCA" | "TRANSFER_MANDIRI" | "TRANSFER_BRI" | "TRANSFER_BNI" | "QRIS"
  >("TRANSFER_BCA");
  const [paymentRef, setPaymentRef] = useState("");
  const [cashReceivedStr, setCashReceivedStr] = useState("");
  const [showAddons, setShowAddons] = useState(false);
  const [addonTotalStr, setAddonTotalStr] = useState("0");
  const [addonNote, setAddonNote] = useState("");
  const [discountAmountStr, setDiscountAmountStr] = useState("0");
  const [discountReason, setDiscountReason] = useState("");
  const [endSessionNow, setEndSessionNow] = useState(false);
  const [paying, setPaying] = useState(false);

  // Void Modal
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voiding, setVoiding] = useState(false);

  const canDiscount = can(userRole, "transaction:discount");
  const canVoid = can(userRole, "transaction:void");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchTransactions = useCallback(async () => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    const params = new URLSearchParams({
      status: tab,
      q: debouncedQuery,
      page: String(page),
    });
    try {
      const res = await fetch(`/api/transactions?${params.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.ok) {
        const json = (await res.json()) as {
          transactions: TransactionRow[];
          counts: { all: number; unpaid: number; paid: number };
          pagination: { totalPages: number; totalItems: number };
          businessInfo: BusinessInfo;
        };
        setTransactions(json.transactions);
        setCounts(json.counts);
        setTotalPages(json.pagination.totalPages);
        setTotalItems(json.pagination.totalItems);
        setBusinessInfo(json.businessInfo);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        // ignore transient network errors
      }
    }
  }, [tab, debouncedQuery, page]);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    void fetchTransactions();
  }, [fetchTransactions]);

  const selected = transactions.find((t) => t.id === selectedId) ?? null;

  const selectTransaction = (t: TransactionRow) => {
    setSelectedId(t.id);
    setMethodGroup("CASH");
    setTransferChannel("TRANSFER_BCA");
    setPaymentRef("");
    setCashReceivedStr(String(t.totalAmount));
    setShowAddons(false);
    setAddonTotalStr("0");
    setAddonNote("");
    setDiscountAmountStr("0");
    setDiscountReason("");
    setEndSessionNow(false);
  };

  useEffect(() => {
    if (preselectedId) {
      const found = transactions.find((t) => t.id === preselectedId);
      if (found) {
        setCashReceivedStr(String(found.totalAmount));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addonTotal = Math.max(0, Number(addonTotalStr) || 0);
  const discountAmount = canDiscount ? Math.max(0, Number(discountAmountStr) || 0) : 0;
  const computedTotal = selected
    ? Math.max(0, selected.subtotal + addonTotal - discountAmount)
    : 0;
  const cashReceived = Number(cashReceivedStr) || 0;
  const changeAmount = cashReceived - computedTotal;

  const isPaymentValid =
    selected !== null &&
    selected.status === "UNPAID" &&
    (methodGroup === "TRANSFER" || cashReceived >= computedTotal) &&
    (discountAmount === 0 || discountReason.trim().length >= 3);

  const handleConfirmPay = async () => {
    if (!selected || !isPaymentValid) return;
    setPaying(true);
    try {
      const res = await fetch(`/api/transactions/${selected.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod: methodGroup === "CASH" ? "CASH" : transferChannel,
          cashReceived: methodGroup === "CASH" ? cashReceived : undefined,
          paymentRef: methodGroup === "TRANSFER" ? paymentRef : undefined,
          addonTotal,
          addonNote: addonTotal > 0 ? addonNote : undefined,
          discountAmount,
          discountReason: discountAmount > 0 ? discountReason : undefined,
          endSessionNow,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        transaction?: TransactionRow;
      };
      if (!res.ok) {
        showToast(json.error ?? "Gagal memproses pembayaran.", "error");
        return;
      }
      showToast(
        `Pembayaran ${selected.code} Lunas & otomatis tercatat di Buku Kas!`,
        "success"
      );
      await fetchTransactions();
    } finally {
      setPaying(false);
    }
  };

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setVoiding(true);
    try {
      const res = await fetch(`/api/transactions/${selected.id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: voidReason }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal melakukan void.", "error");
        return;
      }
      showToast(`Transaksi ${selected.code} berhasil di-void.`, "success");
      setVoidOpen(false);
      setVoidReason("");
      setSelectedId(null);
      await fetchTransactions();
    } finally {
      setVoiding(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left Transaction Table */}
      <section className="xl:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-ink">Daftar Transaksi Sewa</h2>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["ALL", `Semua (${counts.all})`],
                ["UNPAID", `Belum Lunas (${counts.unpaid})`],
                ["PAID", `Lunas (${counts.paid})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setTab(k);
                  setPage(1);
                }}
                className={clsx(
                  "min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all",
                  tab === k
                    ? "bg-brand text-surface shadow-[0_3px_0_var(--brand-primary-lip)]"
                    : "border border-line-input bg-surface text-ink-secondary hover:bg-muted"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-[var(--shadow-raised)] space-y-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              placeholder="Cari kode TRX, pelanggan, atau meja..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[42px] rounded-xl border border-line-input bg-surface pl-10 pr-4 text-xs font-medium text-ink focus:border-brand focus:outline-none"
            />
          </div>

          {transactions.length === 0 ? (
            <EmptyState
              icon={<ReceiptText className="h-6 w-6" />}
              title="Belum ada transaksi"
              description="Transaksi akan otomatis terbuat saat pemesanan meja dicatat."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line-subtle bg-muted text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                    <th className="px-3 py-3">ID &amp; Meja</th>
                    <th className="px-3 py-3">Pelanggan</th>
                    <th className="px-3 py-3">Durasi</th>
                    <th className="px-3 py-3">Total Biaya</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {transactions.map((t) => {
                    const isSelected = selectedId === t.id;
                    const isPaid = t.status === "PAID";
                    return (
                      <tr
                        key={t.id}
                        className={clsx(
                          "transition-colors",
                          isSelected && isPaid
                            ? "bg-avail-bg"
                            : isSelected
                              ? "bg-muted"
                              : "hover:bg-muted/60"
                        )}
                      >
                        <td className="px-3 py-3.5">
                          <div className="font-extrabold text-ink">{t.code}</div>
                          <div className="mt-0.5 text-ink-secondary">
                            {t.table.name}
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="font-bold text-ink">
                            {t.customer.fullName}
                          </div>
                          <div className="mt-0.5 text-ink-secondary">
                            {isPaid
                              ? (PAYMENT_LABELS[t.paymentMethod ?? ""] ?? "Lunas")
                              : `Kasir: ${t.cashier.fullName.split(" ")[0]}`}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 font-semibold text-ink">
                          {t.tariffLabel}
                        </td>
                        <td className="px-3 py-3.5 font-extrabold text-ink tabular-nums">
                          {formatRupiah(t.totalAmount)}
                        </td>
                        <td className="px-3 py-3.5">
                          {isPaid ? (
                            <Badge tone="green">Lunas</Badge>
                          ) : (
                            <Badge tone="amber">Belum Lunas</Badge>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          {isPaid ? (
                            <Button
                              size="sm"
                              variant={isSelected ? "primary" : "outline"}
                              onClick={() => selectTransaction(t)}
                            >
                              {isSelected ? "Melihat Struk" : "Struk"}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant={isSelected ? "primary" : "outline-green"}
                              onClick={() => selectTransaction(t)}
                            >
                              {isSelected ? "Proses Bayar" : "Bayar"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={totalItems}
            onPageChange={setPage}
          />
        </div>
      </section>

      {/* Right Payment / Receipt Panel (04A / 04B / 04C) */}
      <section className="xl:col-span-5">
        {!selected ? (
          /* Frame 04A Empty State */
          <div className="flex h-full min-h-[460px] flex-col items-center justify-center rounded-2xl border border-dashed border-line-input bg-surface p-8 text-center shadow-[var(--shadow-raised)]">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-avail-bg text-brand">
              <ReceiptText className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-extrabold text-ink">
              Pilih Transaksi di Sebelah Kiri
            </h3>
            <p className="mt-2 max-w-xs text-xs leading-relaxed text-ink-secondary">
              Klik tombol <strong>&ldquo;Bayar&rdquo;</strong> pada transaksi{" "}
              <strong>Belum Lunas</strong> untuk memproses pembayaran manual, atau klik{" "}
              <strong>&ldquo;Struk&rdquo;</strong> pada transaksi{" "}
              <strong>Lunas</strong> untuk mencetak struk final.
            </p>
            <div className="mt-6 w-full max-w-sm space-y-2.5 text-xs font-semibold text-ink-secondary">
              <div className="rounded-xl border border-line-subtle bg-muted px-4 py-3">
                Bayar &rarr; Input Tunai / Transfer &amp; Kembalian
              </div>
              <div className="rounded-xl border border-line-subtle bg-muted px-4 py-3">
                Struk &rarr; Lihat &amp; Cetak Struk Final Lunas
              </div>
            </div>
          </div>
        ) : selected.status === "UNPAID" ? (
          /* Frame 04B: Proses Bayar & Preview Struk */
          <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)] space-y-4">
            <div>
              <h3 className="text-lg font-extrabold text-ink">
                Pembayaran — {selected.code}
              </h3>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Pencatatan pembayaran manual (tanpa payment gateway otomatis).
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">
                Metode Pembayaran <span className="text-danger">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMethodGroup("CASH")}
                  className={clsx(
                    "min-h-[44px] rounded-xl border text-xs font-bold transition-all",
                    methodGroup === "CASH"
                      ? "border-brand bg-brand text-surface shadow-[0_3px_0_var(--brand-primary-lip)]"
                      : "border-line-input bg-surface text-ink hover:bg-muted"
                  )}
                >
                  Tunai
                </button>
                <button
                  type="button"
                  onClick={() => setMethodGroup("TRANSFER")}
                  className={clsx(
                    "min-h-[44px] rounded-xl border text-xs font-bold transition-all",
                    methodGroup === "TRANSFER"
                      ? "border-brand bg-brand text-surface shadow-[0_3px_0_var(--brand-primary-lip)]"
                      : "border-line-input bg-surface text-ink hover:bg-muted"
                  )}
                >
                  Transfer Bank
                </button>
              </div>
            </div>

            {methodGroup === "CASH" ? (
              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink">
                    Uang Diterima (Rp) <span className="text-danger">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={cashReceivedStr}
                    onChange={(e) => setCashReceivedStr(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-line-input bg-surface px-4 text-base font-extrabold text-ink tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[computedTotal, 100000, 150000, 200000].map((nom, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setCashReceivedStr(String(nom))}
                        className="rounded-lg border border-line-input bg-muted px-2.5 py-1 text-[11px] font-bold text-ink hover:bg-avail-bg"
                      >
                        {idx === 0 ? "Uang Pas" : formatRupiah(nom)}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className={clsx(
                    "flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-extrabold",
                    changeAmount >= 0
                      ? "border-avail-border bg-avail-bg text-avail-border"
                      : "border-rented-border bg-rented-bg text-danger"
                  )}
                >
                  <span>
                    {changeAmount >= 0 ? "Kembalian Pelanggan" : "Uang Kurang"}
                  </span>
                  <span className="text-base tabular-nums">
                    {formatRupiah(Math.abs(changeAmount))}
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink">
                    Bank / QRIS
                  </label>
                  <select
                    value={transferChannel}
                    onChange={(e) =>
                      setTransferChannel(e.target.value as typeof transferChannel)
                    }
                    className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-xs font-bold text-ink"
                  >
                    <option value="TRANSFER_BCA">Transfer BCA</option>
                    <option value="TRANSFER_MANDIRI">Transfer Mandiri</option>
                    <option value="TRANSFER_BRI">Transfer BRI</option>
                    <option value="TRANSFER_BNI">Transfer BNI</option>
                    <option value="QRIS">QRIS</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink">
                    No. Referensi (Opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: BCA-99102"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3 text-xs text-ink"
                  />
                </div>
              </div>
            )}

            {/* Optional Add-ons (Minuman/Snack) & Owner/Manager Discount */}
            <div>
              <button
                type="button"
                onClick={() => setShowAddons((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                {showAddons
                  ? "Sembunyikan Tambahan / Diskon"
                  : "Tambah Minuman/Snack atau Diskon"}
              </button>

              {showAddons && (
                <div className="mt-2.5 space-y-3 rounded-xl border border-line-subtle bg-muted p-3.5 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block font-bold text-ink">
                        Minuman / Snack (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={addonTotalStr}
                        onChange={(e) => setAddonTotalStr(e.target.value)}
                        className="w-full min-h-[38px] rounded-lg border border-line-input bg-surface px-2.5"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold text-ink">
                        Catatan Tambahan
                      </label>
                      <input
                        type="text"
                        placeholder="Teh botol, kopi"
                        value={addonNote}
                        onChange={(e) => setAddonNote(e.target.value)}
                        className="w-full min-h-[38px] rounded-lg border border-line-input bg-surface px-2.5"
                      />
                    </div>
                  </div>

                  {canDiscount && (
                    <div className="grid grid-cols-2 gap-2.5 border-t border-line-subtle pt-2.5">
                      <div>
                        <label className="mb-1 block font-bold text-ink">
                          Diskon / Potongan (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          value={discountAmountStr}
                          onChange={(e) => setDiscountAmountStr(e.target.value)}
                          className="w-full min-h-[38px] rounded-lg border border-line-input bg-surface px-2.5"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-bold text-ink">
                          Alasan Diskon {discountAmount > 0 && "*"}
                        </label>
                        <input
                          type="text"
                          placeholder="Wajib jika diskon > 0"
                          value={discountReason}
                          onChange={(e) => setDiscountReason(e.target.value)}
                          className="w-full min-h-[38px] rounded-lg border border-line-input bg-surface px-2.5"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {selected.reservation && (
              <label className="flex items-center gap-2 text-xs font-medium text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={endSessionNow}
                  onChange={(e) => setEndSessionNow(e.target.checked)}
                  className="h-4 w-4 rounded accent-brand"
                />
                Selesaikan sesi bermain meja sekarang juga (kosongkan meja)
              </label>
            )}

            {/* Preview Struk Paper (04B) */}
            <div
              id="printable-receipt"
              className="receipt-paper rounded-xl border border-dashed border-line-input p-4 text-xs"
            >
              <div className="text-center">
                <div className="text-sm font-extrabold tracking-wide text-brand">
                  {businessInfo.name}
                </div>
                <div className="text-[11px] text-ink-secondary">
                  {businessInfo.address}
                </div>
              </div>

              <div className="my-3 border-t border-dashed border-line-input" />

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">No. Transaksi</span>
                  <span className="font-bold text-ink">{selected.code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Pelanggan</span>
                  <span className="font-bold text-ink">
                    {selected.customer.fullName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Meja / Durasi</span>
                  <span className="font-bold text-ink">
                    {selected.table.name} • {formatDurasi(selected.durationMinutes)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Tarif</span>
                  <span className="font-bold text-ink">{selected.tariffDetail}</span>
                </div>
                {addonTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">
                      Tambahan ({addonNote || "Snack/Minum"})
                    </span>
                    <span className="font-bold text-ink">
                      {formatRupiah(addonTotal)}
                    </span>
                  </div>
                )}
                {discountAmount > 0 && (
                  <div className="flex justify-between text-danger">
                    <span>Diskon</span>
                    <span className="font-bold">
                      -{formatRupiah(discountAmount)}
                    </span>
                  </div>
                )}
              </div>

              <div className="my-3 border-t border-dashed border-line-input" />

              <div className="flex items-center justify-between text-sm font-extrabold text-brand">
                <span>TOTAL BAYAR</span>
                <span className="tabular-nums">{formatRupiah(computedTotal)}</span>
              </div>
              {methodGroup === "CASH" && (
                <div className="mt-1.5 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">Tunai</span>
                    <span className="font-semibold text-ink">
                      {formatRupiah(cashReceived)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">Kembalian</span>
                    <span className="font-semibold text-ink">
                      {formatRupiah(Math.max(0, changeAmount))}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <Button
                fullWidth
                disabled={!isPaymentValid}
                loading={paying}
                onClick={() => void handleConfirmPay()}
              >
                Konfirmasi Lunas
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                Cetak
              </Button>
            </div>
          </div>
        ) : (
          /* Frame 04C: Struk Pembayaran Final Lunas */
          <div className="rounded-2xl border border-line-subtle bg-surface p-6 shadow-[var(--shadow-raised)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-ink">
                Struk Pembayaran Final — {selected.code}
              </h3>
              <Badge tone="green">PEMBAYARAN LUNAS</Badge>
            </div>

            <div
              id="printable-receipt"
              className="receipt-paper rounded-xl border border-dashed border-line-input p-5 text-xs"
            >
              <div className="text-center">
                <div className="text-base font-extrabold tracking-wide text-brand">
                  {businessInfo.name}
                </div>
                <div className="text-[11px] text-ink-secondary">
                  {businessInfo.address}
                </div>
              </div>

              <div className="my-3.5 border-t border-dashed border-line-input" />

              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">No. Transaksi</span>
                  <span className="font-bold text-ink">{selected.code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Waktu Bayar</span>
                  <span className="font-bold text-ink">
                    {selected.paidAt
                      ? `${formatTanggalWITA(selected.paidAt)} • ${formatJamWITA(selected.paidAt)} WITA`
                      : "-"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Kasir</span>
                  <span className="font-bold text-ink">
                    {selected.cashier.fullName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Pelanggan</span>
                  <span className="font-bold text-ink">
                    {selected.customer.fullName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Meja / Durasi</span>
                  <span className="font-bold text-ink">
                    {selected.table.name} • {formatDurasi(selected.durationMinutes)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Tarif</span>
                  <span className="font-bold text-ink">{selected.tariffDetail}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Metode</span>
                  <span className="font-bold text-ink">
                    {PAYMENT_LABELS[selected.paymentMethod ?? ""] ?? selected.paymentMethod}
                    {selected.paymentRef ? ` (${selected.paymentRef})` : ""}
                  </span>
                </div>
                {selected.addonTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">
                      Tambahan ({selected.addonNote || "Snack/Minum"})
                    </span>
                    <span className="font-bold text-ink">
                      {formatRupiah(selected.addonTotal)}
                    </span>
                  </div>
                )}
                {selected.discountAmount > 0 && (
                  <div className="flex justify-between text-danger">
                    <span>Diskon ({selected.discountReason})</span>
                    <span className="font-bold">
                      -{formatRupiah(selected.discountAmount)}
                    </span>
                  </div>
                )}
              </div>

              <div className="my-3.5 border-t border-dashed border-line-input" />

              <div className="flex items-center justify-between text-base font-extrabold text-brand">
                <span>TOTAL DIBAYAR</span>
                <span className="tabular-nums">
                  {formatRupiah(selected.totalAmount)}
                </span>
              </div>

              {selected.paymentMethod === "CASH" && selected.cashReceived !== null && (
                <div className="mt-2 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">Tunai</span>
                    <span>{formatRupiah(selected.cashReceived)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">Kembalian</span>
                    <span>{formatRupiah(selected.changeAmount ?? 0)}</span>
                  </div>
                </div>
              )}

              <p className="mt-4 text-center text-[11px] font-medium text-ink-secondary">
                {businessInfo.footer}
              </p>
            </div>

            <Button fullWidth onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Cetak Struk Pelanggan
            </Button>

            {canVoid && (
              <div className="flex justify-end">
                <Button
                  variant="outline-red"
                  size="sm"
                  className="min-h-[42px]"
                  onClick={() => {
                    setVoidReason("");
                    setVoidOpen(true);
                  }}
                >
                  <Ban className="h-3.5 w-3.5" />
                  Batalkan Transaksi (Void)
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Modal: Void Transaksi (Owner/Manager) */}
      <Modal
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        title={`Void Transaksi ${selected?.code ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleVoid(e)} className="space-y-4">
          <p className="text-xs leading-relaxed text-ink-secondary">
            Transaksi yang sudah lunas tidak dapat diedit. Melakukan <strong>Void</strong> akan mencatat transaksi pembalikan (Kredit) di Buku Kas secara otomatis untuk menjaga jejak audit.
          </p>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Alasan Void / Koreksi <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="Contoh: Salah input metode pembayaran / refund pelanggan"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-line-input bg-surface px-3.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setVoidOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="danger" loading={voiding}>
              Konfirmasi Void
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
