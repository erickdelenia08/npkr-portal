"use client";

import React, {
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Plus,
  Receipt,
  Clock,
  Download,
  Loader2,
  FileSpreadsheet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { PembayaranModal } from "../forms/pembayaran-modal";

// --------------------------------------------------
// Plain Serializable Interface for Client Components
// --------------------------------------------------

export interface PlainPaymentItem {
  id: number;
  tanggal: string;
  jenis: "ITJ" | "DP" | "CICILAN" | "PELUNASAN" | string;
  noKwitansi: string;
  nominal: number;
  penerima: string;
  catatan: string;
  isVoid: boolean;
  voidReason: string | null;
}

export interface TransactionFinancialSummaryProps {
  transaksiId: number;
  hargaDeal: number;
  targetItj: number;
  targetDp: number;
  sisaPelunasan: number;
  totalPaid: number;
  sisaItj: number;
  sisaDp: number;
  payments?: PlainPaymentItem[];
  canEdit?: boolean;
}

// --------------------------------------------------
// Formatters
// --------------------------------------------------

export function formatRupiahCompact(num: number): string {
  if (!Number.isFinite(num) || num === 0) return "Rp 0";
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";

  if (abs >= 1_000_000_000) {
    const val = abs / 1_000_000_000;
    const formatted = val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(".", ",");
    return `${sign}Rp ${formatted} M`;
  }
  if (abs >= 1_000_000) {
    const val = abs / 1_000_000;
    const formatted = val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(".", ",");
    return `${sign}Rp ${formatted} jt`;
  }
  if (abs >= 1_000) {
    const val = Math.round(abs / 1_000);
    return `${sign}Rp ${val.toLocaleString("id-ID")} rb`;
  }
  return `${sign}Rp ${abs.toLocaleString("id-ID")}`;
}

export function formatCurrency(val?: number | null): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(val ?? 0);
}

function formatDateShort(dateStr?: string | null): string {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(d);
  } catch {
    return dateStr;
  }
}

function getJenisBadgeStyle(jenis: string): string {
  switch (jenis) {
    case "ITJ":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "DP":
      return "bg-blue-50 text-blue-800 border-blue-200";
    case "CICILAN":
      return "bg-purple-50 text-purple-800 border-purple-200";
    case "PELUNASAN":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    default:
      return "bg-bone text-graphite border-mist";
  }
}

// --------------------------------------------------
// Shared hooks
// --------------------------------------------------

const FILTER_OPTIONS = ["ALL", "ITJ", "DP", "CICILAN", "PELUNASAN"] as const;

function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(min-width: 1024px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false
  );
}

function usePaymentFilters(payments: PlainPaymentItem[]) {
  const [filter, setFilter] = useState<string>("ALL");
  const [showVoid, setShowVoid] = useState(false);

  const filtered = useMemo(
    () =>
      payments.filter((p) => {
        if (!showVoid && p.isVoid) return false;
        if (filter !== "ALL" && p.jenis !== filter) return false;
        return true;
      }),
    [payments, filter, showVoid]
  );

  return { filter, setFilter, showVoid, setShowVoid, filtered };
}

function useKwitansiDownload(transaksiId: number) {
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const download = useCallback(
    async (paymentId: number, noKwitansi: string) => {
      if (downloadingId !== null) return;
      setDownloadingId(paymentId);
      const toastId = toast.loading(`Mempersiapkan kwitansi ${noKwitansi}...`);

      try {
        const res = await fetch(
          `/api/documents/kwitansi?transactionId=${transaksiId}&pembayaranId=${paymentId}`
        );
        if (!res.ok) {
          const errText = await res.text();
          throw new Error(errText || "Gagal mengunduh kwitansi.");
        }

        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `Kwitansi-${noKwitansi || paymentId}.docx`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);

        toast.success(`Kwitansi ${noKwitansi} berhasil diunduh.`, { id: toastId });
      } catch (err: unknown) {
        toast.error(
          err instanceof Error ? err.message : "Terjadi kesalahan saat mengunduh.",
          { id: toastId }
        );
      } finally {
        setDownloadingId(null);
      }
    },
    [downloadingId, transaksiId]
  );

  return { downloadingId, download };
}

// --------------------------------------------------
// Shared UI pieces
// --------------------------------------------------

function JenisBadge({ jenis }: { jenis: string }) {
  return (
    <span
      className={`inline-flex items-center px-1.5 sm:px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-semibold border ${getJenisBadgeStyle(
        jenis
      )}`}
    >
      {jenis}
    </span>
  );
}

function VoidBadge() {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
      VOID
    </span>
  );
}

function PaymentFilters({
  filter,
  onFilter,
  showVoid,
  onShowVoid,
  bleed = false,
}: {
  filter: string;
  onFilter: (v: string) => void;
  showVoid: boolean;
  onShowVoid: (v: boolean) => void;
  bleed?: boolean;
}) {
  const chip = (active: boolean) =>
    `h-8 sm:h-9 px-3 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-semibold border shrink-0 transition-colors ${active
      ? "bg-deep-teal text-white border-deep-teal"
      : "bg-white text-graphite border-mist hover:bg-bone"
    }`;

  return (
    <div
      className={`flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar ${bleed ? "-mx-3 px-3 sm:-mx-4 sm:px-4" : ""
        }`}
      role="group"
      aria-label="Filter riwayat pembayaran"
    >
      {FILTER_OPTIONS.map((opt) => (
        <button
          key={opt}
          type="button"
          aria-pressed={filter === opt}
          onClick={() => onFilter(opt)}
          className={chip(filter === opt)}
        >
          {opt === "ALL" ? "Semua" : opt}
        </button>
      ))}
      <span className="w-px h-4 sm:h-5 bg-mist shrink-0 mx-0.5" aria-hidden="true" />
      <button
        type="button"
        aria-pressed={showVoid}
        onClick={() => onShowVoid(!showVoid)}
        className={`h-8 sm:h-9 px-3 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-semibold border shrink-0 transition-colors ${showVoid
            ? "bg-rose-50 text-rose-800 border-rose-300"
            : "bg-white text-graphite border-mist hover:bg-bone"
          }`}
      >
        Tampilkan void
      </button>
    </div>
  );
}

function PaymentEmpty({ filter, compact }: { filter: string; compact?: boolean }) {
  return (
    <div className={`text-center text-slate ${compact ? "py-8 sm:py-10" : "py-10 sm:py-12"} px-4 space-y-1.5 sm:space-y-2`}>
      <FileSpreadsheet className="w-7 h-7 sm:w-8 sm:h-8 text-steel mx-auto" />
      <p className="text-sm font-semibold text-carbon-ink">Belum ada pembayaran</p>
      <p className="text-[11px] sm:text-xs max-w-xs mx-auto leading-snug">
        {filter !== "ALL"
          ? `Tidak ada pembayaran bertipe ${filter}.`
          : "Pembayaran ITJ, DP, dan cicilan yang dicatat akan tampil di sini."}
      </p>
    </div>
  );
}

function PaymentCard({
  bayar,
  downloading,
  onDownload,
}: {
  bayar: PlainPaymentItem;
  downloading: boolean;
  onDownload: (id: number, no: string) => void;
}) {
  return (
    <article
      className={`p-2.5 sm:p-3.5 rounded-xl border space-y-1.5 sm:space-y-2 ${bayar.isVoid ? "border-rose-200 bg-rose-50/40" : "border-mist bg-white shadow-2xs"
        }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <JenisBadge jenis={bayar.jenis} />
          {bayar.isVoid && <VoidBadge />}
        </div>
        {!bayar.isVoid && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={downloading}
            onClick={() => onDownload(bayar.id, bayar.noKwitansi)}
            aria-label={`Unduh kwitansi ${bayar.noKwitansi}`}
            className="size-8 sm:size-9 border-mist text-deep-teal hover:bg-teal-50 shrink-0"
          >
            {downloading ? (
              <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </Button>
        )}
      </div>

      <p
        className={`font-mono font-bold text-sm sm:text-base tabular-nums break-words ${bayar.isVoid ? "line-through text-rose-500" : "text-carbon-ink"
          }`}
      >
        {formatCurrency(bayar.nominal)}
      </p>

      <p className="text-[11px] sm:text-xs text-slate">
        {formatDateShort(bayar.tanggal)}
        <span className="mx-1.5 text-fog" aria-hidden="true">•</span>
        <span className="font-mono">{bayar.noKwitansi}</span>
      </p>
      <p className="text-[11px] sm:text-xs text-slate">
        Diterima oleh <span className="font-semibold text-carbon-ink">{bayar.penerima}</span>
      </p>

      {bayar.catatan && (
        <p className="text-[11px] sm:text-xs text-graphite leading-relaxed bg-bone/50 border border-mist/50 rounded-lg px-2.5 py-1.5 sm:py-2 line-clamp-3 break-words">
          {bayar.catatan}
        </p>
      )}
      {bayar.isVoid && bayar.voidReason && (
        <p className="text-[11px] sm:text-xs text-rose-800 leading-snug bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 sm:py-2">
          <strong>Alasan void:</strong> {bayar.voidReason}
        </p>
      )}
    </article>
  );
}

// --------------------------------------------------
// Main Component: Financial Summary Card + Mobile Sheet
// --------------------------------------------------

export function TransactionFinancialSummary({
  transaksiId,
  hargaDeal,
  sisaPelunasan,
  totalPaid,
  sisaItj,
  sisaDp,
  payments = [],
  canEdit = true,
}: TransactionFinancialSummaryProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const isDesktop = useIsDesktop();

  const { filter, setFilter, showVoid, setShowVoid, filtered } =
    usePaymentFilters(payments);
  const { downloadingId, download } = useKwitansiDownload(transaksiId);

  const isRiwayatOpen = searchParams?.get("riwayat") === "1" && !isDesktop;

  const handleOpenRiwayat = () => {
    if (isDesktop) {
      const el = document.getElementById("riwayat-pembayaran");
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
        return;
      }
    }
    const params = new URLSearchParams(searchParams?.toString() || "");
    params.set("riwayat", "1");
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const handleCloseRiwayat = () => {
    const params = new URLSearchParams(searchParams?.toString() || "");
    params.delete("riwayat");
    const query = params.toString();
    router.replace(query ? `?${query}` : pathname, { scroll: false });
  };

  const isLunas = sisaPelunasan <= 0;
  const rawPercent = hargaDeal > 0 ? (totalPaid / hargaDeal) * 100 : 0;
  const percentPaid = isLunas ? 100 : Math.max(0, Math.min(99, Math.floor(rawPercent)));

  const validPayments = useMemo(() => payments.filter((p) => !p.isVoid), [payments]);

  const lastPayment = useMemo(() => {
    if (validPayments.length === 0) return null;
    return [...validPayments].sort(
      (a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime()
    )[0];
  }, [validPayments]);

  return (
    <>
      {/* ─── 1. KARTU RINGKASAN ─── */}
      <section className="bg-white rounded-xl border border-mist shadow-2xs p-3 sm:p-5 space-y-3 sm:space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-teal-50 text-deep-teal flex items-center justify-center shrink-0">
              <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
            <h2 className="text-sm font-bold text-carbon-ink tracking-tight">Pembayaran</h2>
          </div>

          {isLunas ? (
            <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
              <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600" />
              Lunas
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
              <AlertCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-600" />
              Belum lunas
            </span>
          )}
        </div>

        {/* Nominal + progres */}
        <div className="space-y-1.5 sm:space-y-2">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs text-slate">Sudah dibayar</p>
              <p className="text-lg sm:text-2xl font-bold text-carbon-ink tabular-nums leading-tight break-words">
                {formatCurrency(totalPaid)}
              </p>
            </div>
            <p className="font-mono text-xs sm:text-sm font-bold text-slate shrink-0 pb-0.5">
              {percentPaid}%
            </p>
          </div>

          <div
            role="progressbar"
            className="h-1.5 sm:h-2 w-full rounded-full bg-bone overflow-hidden border border-mist/40"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${isLunas ? "bg-emerald-600" : "bg-deep-teal"
                }`}
              style={{ width: `${percentPaid}%` }}
            />
          </div>

          <p className="text-[11px] sm:text-xs text-slate">
            dari harga deal{" "}
            <span className="font-semibold text-carbon-ink tabular-nums">
              {formatCurrency(hargaDeal)}
            </span>
          </p>
        </div>

        {/* Sisa */}
        {!isLunas && (
          <div className="rounded-lg bg-bone/50 border border-mist/60 px-2.5 py-2 sm:px-3 sm:py-2.5 space-y-1 sm:space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[11px] sm:text-xs text-slate">Sisa pelunasan</span>
              <span className="text-xs sm:text-sm font-bold text-carbon-ink tabular-nums">
                {formatCurrency(sisaPelunasan)}
              </span>
            </div>
            {(sisaItj > 0 || sisaDp > 0) && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {sisaItj > 0 && (
                  <span className="px-1.5 sm:px-2 py-0.5 rounded border border-amber-200 bg-amber-50 text-[10px] sm:text-[11px] font-semibold text-amber-800">
                    Kurang ITJ {formatRupiahCompact(sisaItj)}
                  </span>
                )}
                {sisaDp > 0 && (
                  <span className="px-1.5 sm:px-2 py-0.5 rounded border border-blue-200 bg-blue-50 text-[10px] sm:text-[11px] font-semibold text-blue-800">
                    Kurang DP {formatRupiahCompact(sisaDp)}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Pembayaran terakhir */}
        <p className="text-[11px] sm:text-xs text-slate flex items-start gap-1.5">
          <Clock className="w-3.5 h-3.5 text-steel shrink-0 mt-px" />
          {lastPayment ? (
            <span>
              Terakhir{" "}
              <strong className="text-carbon-ink font-semibold">
                {formatDateShort(lastPayment.tanggal)}
              </strong>
              , {formatCurrency(lastPayment.nominal)} ({lastPayment.jenis})
            </span>
          ) : (
            <span>Belum ada pembayaran tercatat</span>
          )}
        </p>

        {/* Aksi */}
        <div className={`grid gap-2 pt-1 sm:pt-0 ${canEdit ? "grid-cols-2" : "grid-cols-1"} sm:flex`}>
          {canEdit && (
            <PembayaranModal
              transaksiId={transaksiId}
              sisaItj={sisaItj}
              sisaDp={sisaDp}
              trigger={
                <Button
                  type="button"
                  className="h-9 sm:h-10 w-full sm:w-auto bg-deep-teal hover:bg-teal-900 text-white text-[13px] sm:text-sm font-semibold gap-1 sm:gap-1.5 shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>Catat bayar</span>
                </Button>
              }
            />
          )}
          <Button
            type="button"
            variant="outline"
            onClick={handleOpenRiwayat}
            className="h-9 sm:h-10 w-full sm:w-auto text-[13px] sm:text-sm text-graphite border-mist gap-1 sm:gap-1.5 hover:bg-bone/60"
          >
            <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-deep-teal" />
            <span>Riwayat ({validPayments.length})</span>
          </Button>
        </div>
      </section>

      {/* ─── 2. BOTTOM SHEET RIWAYAT (< lg) ─── */}
      <Sheet open={isRiwayatOpen} onOpenChange={(open) => !open && handleCloseRiwayat()}>
        <SheetContent
          side="bottom"
          className="p-0 h-[88dvh] max-h-[92dvh] flex flex-col rounded-t-xl sm:rounded-t-2xl border-t border-mist bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="px-3 sm:px-4 pt-3 sm:pt-4 pb-2 sm:pb-3 pr-10 border-b border-mist/80 shrink-0 space-y-2 sm:space-y-3">
            <div>
              <SheetTitle className="text-sm sm:text-base font-bold text-carbon-ink tracking-tight flex items-center gap-1.5 sm:gap-2">
                <Receipt className="w-4 h-4 text-deep-teal" />
                Riwayat pembayaran
              </SheetTitle>
              <SheetDescription className="text-[11px] sm:text-xs text-slate mt-0.5 sm:mt-1">
                Total masuk{" "}
                <strong className="text-emerald-700 font-mono font-bold tabular-nums">
                  {formatCurrency(totalPaid)}
                </strong>
                <span className="mx-1.5 text-fog" aria-hidden="true">•</span>
                {validPayments.length} sah
              </SheetDescription>
            </div>

            <PaymentFilters
              filter={filter}
              onFilter={setFilter}
              showVoid={showVoid}
              onShowVoid={setShowVoid}
              bleed
            />
          </div>

          {/* Daftar */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-2 sm:space-y-3">
            {filtered.length === 0 ? (
              <PaymentEmpty filter={filter} compact />
            ) : (
              filtered.map((bayar) => (
                <PaymentCard
                  key={bayar.id}
                  bayar={bayar}
                  downloading={downloadingId === bayar.id}
                  onDownload={download}
                />
              ))
            )}
          </div>

          {/* Footer aksi */}
          {canEdit && (
            <div className="shrink-0 border-t border-mist/80 bg-white px-3 sm:px-4 pt-2.5 sm:pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <PembayaranModal
                transaksiId={transaksiId}
                sisaItj={sisaItj}
                sisaDp={sisaDp}
                trigger={
                  <Button
                    type="button"
                    className="h-10 sm:h-11 w-full bg-deep-teal hover:bg-teal-900 text-white text-[13px] sm:text-sm font-semibold gap-1.5 shadow-2xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Catat pembayaran</span>
                  </Button>
                }
              />
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

// --------------------------------------------------
// Riwayat inline: tabel (>= md), kartu (< md)
// --------------------------------------------------

export function TransactionPaymentTable({
  transaksiId,
  totalPaid,
  payments = [],
}: {
  transaksiId: number;
  sisaItj: number;
  sisaDp: number;
  totalPaid: number;
  payments?: PlainPaymentItem[];
  canEdit?: boolean;
}) {
  const { filter, setFilter, showVoid, setShowVoid, filtered } =
    usePaymentFilters(payments);
  const { downloadingId, download } = useKwitansiDownload(transaksiId);

  return (
    <section
      id="riwayat-pembayaran"
      className="bg-white rounded-xl border border-mist shadow-2xs overflow-hidden scroll-mt-20"
    >
      {/* Header */}
      <div className="p-3 sm:p-5 border-b border-mist flex items-center gap-2 sm:gap-2.5">
        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-teal-50 text-deep-teal flex items-center justify-center shrink-0">
          <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-bold text-carbon-ink tracking-tight">
            Riwayat pembayaran &amp; kwitansi
          </h3>
          <p className="text-[11px] sm:text-xs text-slate mt-0.5">
            Total penerimaan{" "}
            <strong className="font-mono font-bold text-emerald-700 tabular-nums">
              {formatCurrency(totalPaid)}
            </strong>
          </p>
        </div>
      </div>

      {/* Filter */}
      <div className="px-3 sm:px-5 py-2.5 sm:py-3 border-b border-mist/80 bg-bone/30">
        <PaymentFilters
          filter={filter}
          onFilter={setFilter}
          showVoid={showVoid}
          onShowVoid={setShowVoid}
        />
      </div>

      {filtered.length === 0 ? (
        <PaymentEmpty filter={filter} />
      ) : (
        <>
          {/* < md: kartu */}
          <div className="md:hidden p-3 sm:p-4 space-y-2 sm:space-y-3">
            {filtered.map((bayar) => (
              <PaymentCard
                key={bayar.id}
                bayar={bayar}
                downloading={downloadingId === bayar.id}
                onDownload={download}
              />
            ))}
          </div>

          {/* >= md: tabel */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-bone/60 border-b border-mist text-slate font-semibold text-[11px]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Tanggal</th>
                  <th className="px-5 py-3 font-semibold">Jenis &amp; kwitansi</th>
                  <th className="px-5 py-3 font-semibold text-right">Nominal</th>
                  <th className="px-5 py-3 font-semibold">Penerima</th>
                  <th className="px-5 py-3 font-semibold">Catatan</th>
                  <th className="px-5 py-3 font-semibold text-right">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist">
                {filtered.map((bayar) => (
                  <tr
                    key={bayar.id}
                    className={`transition-colors ${bayar.isVoid ? "bg-rose-50/30" : "hover:bg-bone/30"
                      }`}
                  >
                    <td className="px-5 py-3.5 text-slate font-medium whitespace-nowrap">
                      {formatDateShort(bayar.tanggal)}
                    </td>

                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <JenisBadge jenis={bayar.jenis} />
                        <span className="font-mono text-slate text-[11px]">
                          {bayar.noKwitansi}
                        </span>
                        {bayar.isVoid && <VoidBadge />}
                      </div>
                    </td>

                    <td className="px-5 py-3.5 font-mono font-bold text-right whitespace-nowrap tabular-nums">
                      <span
                        className={
                          bayar.isVoid ? "line-through text-rose-500" : "text-carbon-ink"
                        }
                      >
                        {formatCurrency(bayar.nominal)}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-graphite whitespace-nowrap">
                      {bayar.penerima}
                    </td>

                    <td className="px-5 py-3.5 text-slate max-w-xs">
                      <p className="leading-relaxed line-clamp-2 break-words">
                        {bayar.catatan || "-"}
                      </p>
                      {bayar.isVoid && bayar.voidReason && (
                        <p className="text-[11px] text-rose-700 font-semibold mt-1">
                          Alasan void: {bayar.voidReason}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {!bayar.isVoid && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={downloadingId === bayar.id}
                          onClick={() => download(bayar.id, bayar.noKwitansi)}
                          className="h-8 text-xs px-3 font-semibold text-deep-teal border-mist hover:bg-teal-50 gap-1.5"
                        >
                          {downloadingId === bayar.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>Unduh</span>
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}