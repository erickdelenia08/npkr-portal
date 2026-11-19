"use client";

import React, { useState } from "react";
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  User,
  AlertTriangle,
  Receipt,
  GitFork,
  CircleDollarSign,
} from "lucide-react";
import { toast } from "sonner";
import { DirectorTransactionDetailData } from "@/actions/director.action";
import { TransactionJourneyView } from "@/components/journey/transaction-journey-view";
import {
  TransactionFinancialSummary,
  TransactionPaymentTable,
} from "@/components/shared/transaction-financial-summary";
import { cn } from "@/lib/utils";

interface DirectorTransactionDetailClientProps {
  data: DirectorTransactionDetailData;
}

export function DirectorTransactionDetailClient({
  data,
}: DirectorTransactionDetailClientProps) {
  const { transaksi, journeyData, financialSummary } = data;

  const [activeTab, setActiveTab] = useState<"journey" | "financial">("journey");
  const [downloadingSpr, setDownloadingSpr] = useState(false);
  const [downloadingKwitansi, setDownloadingKwitansi] = useState(false);

  const handleDownloadSpr = async () => {
    if (downloadingSpr) return;
    setDownloadingSpr(true);
    const toastId = toast.loading("Mengunduh berkas SPR...");
    try {
      const res = await fetch(`/api/documents/spr?transactionId=${transaksi.id}`);
      if (!res.ok) {
        throw new Error("Gagal mengunduh dokumen SPR.");
      }
      const disposition = res.headers.get("Content-Disposition");
      let filename = `SPR-TRX-${transaksi.id}.docx`;
      if (disposition && disposition.includes("filename=")) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match && match[1]) filename = match[1];
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Dokumen SPR berhasil diunduh.", { id: toastId });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunduh SPR.", {
        id: toastId,
      });
    } finally {
      setDownloadingSpr(false);
    }
  };

  const handleDownloadKwitansi = async () => {
    if (downloadingKwitansi) return;
    setDownloadingKwitansi(true);
    const toastId = toast.loading("Mengunduh berkas Kwitansi...");
    try {
      const res = await fetch(`/api/documents/kwitansi?transactionId=${transaksi.id}`);
      if (!res.ok) {
        throw new Error("Gagal mengunduh berkas kwitansi.");
      }
      const disposition = res.headers.get("Content-Disposition");
      let filename = `Kwitansi-TRX-${transaksi.id}.docx`;
      if (disposition && disposition.includes("filename=")) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match && match[1]) filename = match[1];
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Berkas kwitansi berhasil diunduh.", { id: toastId });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunduh kwitansi.", {
        id: toastId,
      });
    } finally {
      setDownloadingKwitansi(false);
    }
  };

  const getTahapBadgeStyle = (tahap: string) => {
    switch (tahap) {
      case "PEMBERKASAN":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "PROSES_BANK":
        return "bg-indigo-50 text-indigo-700 border-indigo-200";
      case "PEMBAYARAN_BERTAHAP":
      case "PELUNASAN":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "AKAD":
        return "bg-teal-50 text-teal-700 border-teal-200";
      case "BAST":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "BATAL":
        return "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return "bg-zinc-100 text-zinc-700 border-zinc-200";
    }
  };

  const getMetodeBadgeStyle = (metode: string) => {
    switch (metode) {
      case "KPR":
        return "bg-sky-50 text-sky-700 border-sky-200";
      case "CASH":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "CASH_BERTAHAP":
        return "bg-amber-50 text-amber-700 border-amber-200";
      default:
        return "bg-zinc-100 text-zinc-700 border-zinc-200";
    }
  };

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-7xl mx-auto">
      {/* ─── Top Executive Summary Card ─── */}
      <div className="bg-white p-4 sm:p-6 rounded-xl sm:rounded-2xl border border-mist shadow-subtle space-y-4 sm:space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 border-b border-mist/80 pb-4 sm:pb-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="font-mono text-sm sm:text-lg font-bold text-carbon-ink">
                #TRX-{transaksi.id}
              </span>
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md text-[10px] md:text-xs font-bold border",
                  getTahapBadgeStyle(transaksi.tahapDetail)
                )}
              >
                {transaksi.tahapDetail}
              </span>
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-md text-[10px] md:text-xs font-bold border",
                  getMetodeBadgeStyle(transaksi.metodeBayar)
                )}
              >
                {transaksi.metodeBayar}
              </span>
              {transaksi.statusTransaksi === "BATAL" ? (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] md:text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  BATAL
                </span>
              ) : transaksi.statusTransaksi === "SELESAI" ? (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] md:text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  SELESAI
                </span>
              ) : null}
            </div>
            <h1 className="text-base sm:text-2xl font-bold text-carbon-ink tracking-tight">
              Unit Blok {transaksi.unit.blok}
              {transaksi.unit.blok_nomor > 0 ? `/${transaksi.unit.blok_nomor}` : ""} &mdash;{" "}
              {transaksi.customer.nama_ktp}
            </h1>
            <p className="text-[11px] md:text-xs text-slate">
              PIC Marketing: <strong className="text-carbon-ink font-semibold">{transaksi.pic.nama}</strong>
              {transaksi.pic.no_hp ? ` (${transaksi.pic.no_hp})` : ""} &bull; Closing ITJ:{" "}
              <strong className="text-carbon-ink font-semibold">{transaksi.closingAtFormatted}</strong>
            </p>
          </div>

          {/* Quick Download Actions (Executive read-only, no mutations) */}
          <div className="flex flex-wrap items-center gap-2">
            {transaksi.activeSprNumber ? (
              <button
                type="button"
                onClick={handleDownloadSpr}
                disabled={downloadingSpr}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-[11px] md:text-xs font-semibold text-carbon-ink bg-white hover:bg-bone border border-mist shadow-2xs transition-colors disabled:opacity-50"
              >
                {downloadingSpr ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-deep-teal" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-deep-teal" />
                )}
                <span>Unduh SPR ({transaksi.activeSprNumber})</span>
              </button>
            ) : (
              <span className="text-[10px] md:text-[11px] text-steel italic px-2 py-1">
                SPR belum diterbitkan
              </span>
            )}

            {transaksi.hasPembayaran && (
              <button
                type="button"
                onClick={handleDownloadKwitansi}
                disabled={downloadingKwitansi}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-[11px] md:text-xs font-semibold text-carbon-ink bg-white hover:bg-bone border border-mist shadow-2xs transition-colors disabled:opacity-50"
              >
                {downloadingKwitansi ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                ) : (
                  <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span>Unduh Kwitansi</span>
              </button>
            )}
          </div>
        </div>

        {/* Info Grid: Customer, Unit, Milestones */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
          {/* Card 1: Pembeli & Pemohon */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-bone/50 border border-mist/80 space-y-1.5 text-[11px] md:text-xs">
            <div className="flex items-center gap-1.5 font-bold text-carbon-ink text-xs sm:text-sm">
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-deep-teal" />
              <span>Data Konsumen</span>
            </div>
            <div className="space-y-1 text-slate pt-0.5">
              <div>
                <span className="font-semibold text-carbon-ink">Pembeli: </span>
                {transaksi.customer.nama_ktp}
              </div>
              <div>
                <span className="font-semibold text-carbon-ink">NIK: </span>
                <span className="font-mono">{transaksi.customer.nik}</span>
              </div>
              <div>
                <span className="font-semibold text-carbon-ink">No. HP: </span>
                {transaksi.customer.no_hp || "—"}
              </div>
              {transaksi.metodeBayar === "KPR" && transaksi.activeApplicant && (
                <div className="pt-2 border-t border-mist/60 space-y-1">
                  <div>
                    <span className="font-semibold text-carbon-ink">Pemohon KPR: </span>
                    {transaksi.activeApplicant.nama}
                  </div>
                  <div>
                    <span className="font-semibold text-carbon-ink">NIK: </span>
                    <span className="font-mono">{transaksi.activeApplicant.nik}</span>
                  </div>
                  {transaksi.isPemohonBerbeda && (
                    <div className="pt-0.5">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] md:text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        <AlertTriangle className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                        <span>Pemohon Berbeda dari Pembeli</span>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Unit Properti */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-bone/50 border border-mist/80 space-y-1.5 text-[11px] md:text-xs">
            <div className="flex items-center gap-1.5 font-bold text-carbon-ink text-xs sm:text-sm">
              <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-deep-teal" />
              <span>Unit Properti</span>
            </div>
            <div className="space-y-1 text-slate pt-0.5">
              <div>
                <span className="font-semibold text-carbon-ink">Blok Unit: </span>
                Blok {transaksi.unit.blok}
                {transaksi.unit.blok_nomor > 0 ? `/${transaksi.unit.blok_nomor}` : ""}
              </div>
              <div>
                <span className="font-semibold text-carbon-ink">Tipe: </span>
                {transaksi.unit.tipe.nama_tipe} ({transaksi.unit.tipe.kategori})
              </div>
              <div>
                <span className="font-semibold text-carbon-ink">Luas Bangunan/Tanah: </span>
                {transaksi.unit.tipe.luas_bangunan} m² / {transaksi.unit.tipe.luas_tanah} m²
              </div>
              <div>
                <span className="font-semibold text-carbon-ink">Harga Deal: </span>
                <strong className="text-carbon-ink">{transaksi.hargaDealFormatted}</strong>
              </div>
              {transaksi.namaNotaris && (
                <div>
                  <span className="font-semibold text-carbon-ink">Notaris: </span>
                  {transaksi.namaNotaris}
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Milestone & Tanggal */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-bone/50 border border-mist/80 space-y-1.5 text-[11px] md:text-xs">
            <div className="flex items-center gap-1.5 font-bold text-carbon-ink text-xs sm:text-sm">
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-deep-teal" />
              <span>Milestone Agenda</span>
            </div>
            <div className="space-y-1.5 text-slate pt-0.5">
              {/* Akad */}
              <div>
                <div className="font-semibold text-carbon-ink">Akad Kredit / AJB:</div>
                {transaksi.tglAkadFormatted ? (
                  <div className="text-emerald-700 font-semibold flex items-center gap-1 mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Terlaksana: {transaksi.tglAkadFormatted}</span>
                  </div>
                ) : transaksi.rencanaAkadAtFormatted ? (
                  <div className="text-slate flex items-center gap-1 mt-0.5">
                    <Clock className="w-3.5 h-3.5 text-steel" />
                    <span>Rencana: {transaksi.rencanaAkadAtFormatted}</span>
                  </div>
                ) : (
                  <div className="text-steel italic mt-0.5">Belum dijadwalkan</div>
                )}
              </div>

              {/* BAST */}
              <div>
                <div className="font-semibold text-carbon-ink">BAST / Serah Terima:</div>
                {transaksi.tglBastFormatted ? (
                  <div className="text-emerald-700 font-semibold flex items-center gap-1 mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Terlaksana: {transaksi.tglBastFormatted}</span>
                  </div>
                ) : transaksi.rencanaBastAtFormatted ? (
                  <div className="text-slate flex items-center gap-1 mt-0.5">
                    <Clock className="w-3.5 h-3.5 text-steel" />
                    <span>Rencana: {transaksi.rencanaBastAtFormatted}</span>
                  </div>
                ) : (
                  <div className="text-steel italic mt-0.5">Belum dijadwalkan</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Detail Tab Navigation ─── */}
      <div className="flex items-center gap-1.5 sm:gap-2 border-b border-mist pb-1">
        <button
          type="button"
          onClick={() => setActiveTab("journey")}
          className={cn(
            "flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl font-bold transition-all text-[11px] md:text-xs",
            activeTab === "journey"
              ? "bg-carbon-ink text-white shadow-xs"
              : "text-slate hover:text-carbon-ink hover:bg-bone"
          )}
        >
          <GitFork className="w-3.5 h-3.5" />
          <span>Perjalanan Transaksi (Journey)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("financial")}
          className={cn(
            "flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl font-bold transition-all text-[11px] md:text-xs",
            activeTab === "financial"
              ? "bg-carbon-ink text-white shadow-xs"
              : "text-slate hover:text-carbon-ink hover:bg-bone"
          )}
        >
          <CircleDollarSign className="w-3.5 h-3.5" />
          <span>Keuangan &amp; Riwayat Bayar</span>
        </button>
      </div>

      {/* ─── TAB 1: TRANSACTION JOURNEY VIEW (Read-Only) ─── */}
      {activeTab === "journey" && (
        <section className="space-y-3">
          <TransactionJourneyView journey={journeyData} />
        </section>
      )}

      {/* ─── TAB 2: FINANCIAL & PAYMENT SUMMARY (Read-Only) ─── */}
      {activeTab === "financial" && (
        <section className="space-y-4">
          {/* Financial KPI Cards */}
          <TransactionFinancialSummary
            transaksiId={transaksi.id}
            hargaDeal={financialSummary.hargaDeal}
            targetItj={financialSummary.targetItj}
            targetDp={financialSummary.targetDp}
            sisaPelunasan={financialSummary.sisaPelunasan}
            totalPaid={financialSummary.totalPaid}
            sisaItj={financialSummary.sisaItj}
            sisaDp={financialSummary.sisaDp}
            payments={financialSummary.payments}
            canEdit={false}
          />

          {/* Detailed Itemized Payment Table */}
          <TransactionPaymentTable
            transaksiId={transaksi.id}
            sisaItj={financialSummary.sisaItj}
            sisaDp={financialSummary.sisaDp}
            totalPaid={financialSummary.totalPaid}
            payments={financialSummary.payments}
            canEdit={false}
          />
        </section>
      )}
    </div>
  );
}
