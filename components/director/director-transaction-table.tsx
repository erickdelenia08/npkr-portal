"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  Search,
  RotateCcw,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Loader2,
  FileText,
  AlertTriangle,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  DirectorTransactionsResponse,
  getDirectorTransactions,
} from "@/actions/director.action";
import { cn } from "@/lib/utils";

interface DirectorTransactionTableProps {
  initialData: DirectorTransactionsResponse;
}

export function DirectorTransactionTable({
  initialData,
}: DirectorTransactionTableProps) {
  const [data, setData] = useState<DirectorTransactionsResponse>(initialData);
  const [isPending, startTransition] = useTransition();

  // Primary filters
  const [search, setSearch] = useState("");
  const [tahapDetail, setTahapDetail] = useState("ALL");
  const [metodeBayar, setMetodeBayar] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [picId, setPicId] = useState("ALL");
  const [page, setPage] = useState(1);

  // Date filters
  const [showDateFilters, setShowDateFilters] = useState(false);
  const [periodeAkadRencanaStart, setPeriodeAkadRencanaStart] = useState("");
  const [periodeAkadRencanaEnd, setPeriodeAkadRencanaEnd] = useState("");
  const [periodeAkadAktualStart, setPeriodeAkadAktualStart] = useState("");
  const [periodeAkadAktualEnd, setPeriodeAkadAktualEnd] = useState("");
  const [periodeBastRencanaStart, setPeriodeBastRencanaStart] = useState("");
  const [periodeBastRencanaEnd, setPeriodeBastRencanaEnd] = useState("");
  const [periodeBastAktualStart, setPeriodeBastAktualStart] = useState("");
  const [periodeBastAktualEnd, setPeriodeBastAktualEnd] = useState("");

  const fetchTransactions = (
    overrideParams: {
      search?: string;
      tahapDetail?: string;
      metodeBayar?: string;
      status?: string;
      picId?: string;
      page?: number;
      periodeAkadRencanaStart?: string;
      periodeAkadRencanaEnd?: string;
      periodeAkadAktualStart?: string;
      periodeAkadAktualEnd?: string;
      periodeBastRencanaStart?: string;
      periodeBastRencanaEnd?: string;
      periodeBastAktualStart?: string;
      periodeBastAktualEnd?: string;
    } = {}
  ) => {
    const curSearch =
      overrideParams.search !== undefined ? overrideParams.search : search;
    const curTahap =
      overrideParams.tahapDetail !== undefined ? overrideParams.tahapDetail : tahapDetail;
    const curMetode =
      overrideParams.metodeBayar !== undefined ? overrideParams.metodeBayar : metodeBayar;
    const curStatus =
      overrideParams.status !== undefined ? overrideParams.status : status;
    const curPic =
      overrideParams.picId !== undefined ? overrideParams.picId : picId;
    const curPage =
      overrideParams.page !== undefined ? overrideParams.page : page;

    const curAkadRenStart =
      overrideParams.periodeAkadRencanaStart !== undefined
        ? overrideParams.periodeAkadRencanaStart
        : periodeAkadRencanaStart;
    const curAkadRenEnd =
      overrideParams.periodeAkadRencanaEnd !== undefined
        ? overrideParams.periodeAkadRencanaEnd
        : periodeAkadRencanaEnd;
    const curAkadAktStart =
      overrideParams.periodeAkadAktualStart !== undefined
        ? overrideParams.periodeAkadAktualStart
        : periodeAkadAktualStart;
    const curAkadAktEnd =
      overrideParams.periodeAkadAktualEnd !== undefined
        ? overrideParams.periodeAkadAktualEnd
        : periodeAkadAktualEnd;

    const curBastRenStart =
      overrideParams.periodeBastRencanaStart !== undefined
        ? overrideParams.periodeBastRencanaStart
        : periodeBastRencanaStart;
    const curBastRenEnd =
      overrideParams.periodeBastRencanaEnd !== undefined
        ? overrideParams.periodeBastRencanaEnd
        : periodeBastRencanaEnd;
    const curBastAktStart =
      overrideParams.periodeBastAktualStart !== undefined
        ? overrideParams.periodeBastAktualStart
        : periodeBastAktualStart;
    const curBastAktEnd =
      overrideParams.periodeBastAktualEnd !== undefined
        ? overrideParams.periodeBastAktualEnd
        : periodeBastAktualEnd;

    startTransition(async () => {
      const res = await getDirectorTransactions({
        search: curSearch.trim() || undefined,
        tahapDetail: curTahap !== "ALL" ? curTahap : undefined,
        metodeBayar: curMetode !== "ALL" ? curMetode : undefined,
        status: curStatus !== "ALL" ? curStatus : undefined,
        picId: curPic !== "ALL" ? parseInt(curPic, 10) : undefined,
        periodeAkadRencanaStart: curAkadRenStart || undefined,
        periodeAkadRencanaEnd: curAkadRenEnd || undefined,
        periodeAkadAktualStart: curAkadAktStart || undefined,
        periodeAkadAktualEnd: curAkadAktEnd || undefined,
        periodeBastRencanaStart: curBastRenStart || undefined,
        periodeBastRencanaEnd: curBastRenEnd || undefined,
        periodeBastAktualStart: curBastAktStart || undefined,
        periodeBastAktualEnd: curBastAktEnd || undefined,
        page: curPage,
        limit: 15,
      });
      setData(res);
      setPage(curPage);
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTransactions({ page: 1 });
  };

  const handleReset = () => {
    setSearch("");
    setTahapDetail("ALL");
    setMetodeBayar("ALL");
    setStatus("ALL");
    setPicId("ALL");
    setPeriodeAkadRencanaStart("");
    setPeriodeAkadRencanaEnd("");
    setPeriodeAkadAktualStart("");
    setPeriodeAkadAktualEnd("");
    setPeriodeBastRencanaStart("");
    setPeriodeBastRencanaEnd("");
    setPeriodeBastAktualStart("");
    setPeriodeBastAktualEnd("");
    setPage(1);

    startTransition(async () => {
      const res = await getDirectorTransactions({ page: 1, limit: 15 });
      setData(res);
    });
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

  const statusTabs = [
    { key: "ALL", label: "Semua", count: data.counts?.semua ?? data.total },
    { key: "AKTIF", label: "Aktif", count: data.counts?.aktif ?? 0 },
    { key: "SELESAI", label: "Selesai (BAST)", count: data.counts?.selesai ?? 0 },
    { key: "BATAL", label: "Batal", count: data.counts?.batal ?? 0 },
  ];

  return (
    <div className="space-y-4">
      {/* ─── Status Tabs Bar ─── */}
      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 border-b border-mist">
        {statusTabs.map((tab) => {
          const isActive = status === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatus(tab.key);
                fetchTransactions({ status: tab.key, page: 1 });
              }}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl font-bold whitespace-nowrap transition-all text-[11px] md:text-xs",
                isActive
                  ? "bg-carbon-ink text-white shadow-xs"
                  : "text-slate hover:text-carbon-ink hover:bg-bone"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "px-1.5 py-0.2 rounded-full text-[10px] md:text-[11px] font-extrabold",
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-mist/70 text-slate"
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ─── Filter Bar ─── */}
      <div className="bg-white p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border border-mist shadow-subtle space-y-3 sm:space-y-4">
        {/* Row 1: Search, Tahap, Metode, PIC */}
        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 sm:gap-3"
        >
          {/* Search Input */}
          <div className="relative sm:col-span-2 lg:col-span-5">
            <Search className="w-3.5 h-3.5 md:w-4 md:h-4 text-steel absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari pembeli, pemohon, blok unit..."
              className="w-full h-9 sm:h-10 pl-9 pr-3 rounded-xl border border-mist text-[11px] md:text-xs text-carbon-ink placeholder:text-steel/70 focus:outline-none focus:ring-2 focus:ring-deep-teal/20 focus:border-deep-teal transition-all"
            />
          </div>

          {/* Tahap Detail */}
          <div className="lg:col-span-3">
            <select
              value={tahapDetail}
              onChange={(e) => {
                setTahapDetail(e.target.value);
                fetchTransactions({ tahapDetail: e.target.value, page: 1 });
              }}
              className="w-full h-9 sm:h-10 px-3 rounded-xl border border-mist text-[11px] md:text-xs text-carbon-ink bg-white focus:outline-none focus:ring-2 focus:ring-deep-teal/20 focus:border-deep-teal transition-all"
            >
              <option value="ALL">Semua Tahap</option>
              {data.filterOptions.tahapOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Metode Bayar */}
          <div className="lg:col-span-2">
            <select
              value={metodeBayar}
              onChange={(e) => {
                setMetodeBayar(e.target.value);
                fetchTransactions({ metodeBayar: e.target.value, page: 1 });
              }}
              className="w-full h-9 sm:h-10 px-3 rounded-xl border border-mist text-[11px] md:text-xs text-carbon-ink bg-white focus:outline-none focus:ring-2 focus:ring-deep-teal/20 focus:border-deep-teal transition-all"
            >
              <option value="ALL">Semua Metode</option>
              <option value="KPR">KPR</option>
              <option value="CASH">CASH</option>
              <option value="CASH_BERTAHAP">CASH BERTAHAP</option>
            </select>
          </div>

          {/* PIC Marketing */}
          <div className="lg:col-span-2">
            <select
              value={picId}
              onChange={(e) => {
                setPicId(e.target.value);
                fetchTransactions({ picId: e.target.value, page: 1 });
              }}
              className="w-full h-9 sm:h-10 px-3 rounded-xl border border-mist text-[11px] md:text-xs text-carbon-ink bg-white focus:outline-none focus:ring-2 focus:ring-deep-teal/20 focus:border-deep-teal transition-all"
            >
              <option value="ALL">Semua PIC</option>
              {data.filterOptions.pics.map((pic) => (
                <option key={pic.id} value={pic.id}>
                  {pic.nama}
                </option>
              ))}
            </select>
          </div>
        </form>

        {/* Row 2: Secondary Controls (Date Filter Accordion & Buttons) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-mist/60 text-[11px] md:text-xs">
          <button
            type="button"
            onClick={() => setShowDateFilters(!showDateFilters)}
            className="inline-flex items-center gap-1.5 font-semibold text-deep-teal hover:text-teal-900 transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              {showDateFilters ? "Sembunyikan Filter Rentang Tanggal" : "Filter Rentang Tanggal (Akad & BAST)"}
            </span>
            {showDateFilters ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-slate hover:text-carbon-ink bg-bone hover:bg-mist/50 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filter</span>
            </button>
            <button
              type="button"
              onClick={() => fetchTransactions({ page: 1 })}
              disabled={isPending}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 font-semibold text-white bg-deep-teal hover:bg-teal-900 rounded-lg shadow-2xs transition-colors disabled:opacity-50"
            >
              {isPending && <Loader2 className="w-3 h-3 animate-spin" />}
              <span>Terapkan</span>
            </button>
          </div>
        </div>

        {/* Collapsible Date Filters */}
        {showDateFilters && (
          <div className="pt-3 border-t border-mist/40 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-bone/40 p-3 rounded-xl text-[11px] md:text-xs">
            {/* Periode Rencana Akad */}
            <div className="space-y-1">
              <label className="text-[10px] md:text-[11px] font-semibold text-carbon-ink block">
                Rencana Akad (Rentang)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={periodeAkadRencanaStart}
                  onChange={(e) => setPeriodeAkadRencanaStart(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-mist text-[11px] md:text-xs text-carbon-ink bg-white"
                />
                <input
                  type="date"
                  value={periodeAkadRencanaEnd}
                  onChange={(e) => setPeriodeAkadRencanaEnd(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-mist text-[11px] md:text-xs text-carbon-ink bg-white"
                />
              </div>
            </div>

            {/* Periode Aktual Akad */}
            <div className="space-y-1">
              <label className="text-[10px] md:text-[11px] font-semibold text-carbon-ink block">
                Aktual Akad (Rentang)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={periodeAkadAktualStart}
                  onChange={(e) => setPeriodeAkadAktualStart(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-mist text-[11px] md:text-xs text-carbon-ink bg-white"
                />
                <input
                  type="date"
                  value={periodeAkadAktualEnd}
                  onChange={(e) => setPeriodeAkadAktualEnd(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-mist text-[11px] md:text-xs text-carbon-ink bg-white"
                />
              </div>
            </div>

            {/* Periode Rencana BAST */}
            <div className="space-y-1">
              <label className="text-[10px] md:text-[11px] font-semibold text-carbon-ink block">
                Rencana BAST (Rentang)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={periodeBastRencanaStart}
                  onChange={(e) => setPeriodeBastRencanaStart(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-mist text-[11px] md:text-xs text-carbon-ink bg-white"
                />
                <input
                  type="date"
                  value={periodeBastRencanaEnd}
                  onChange={(e) => setPeriodeBastRencanaEnd(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-mist text-[11px] md:text-xs text-carbon-ink bg-white"
                />
              </div>
            </div>

            {/* Periode Aktual BAST */}
            <div className="space-y-1">
              <label className="text-[10px] md:text-[11px] font-semibold text-carbon-ink block">
                Aktual BAST (Rentang)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={periodeBastAktualStart}
                  onChange={(e) => setPeriodeBastAktualStart(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-mist text-[11px] md:text-xs text-carbon-ink bg-white"
                />
                <input
                  type="date"
                  value={periodeBastAktualEnd}
                  onChange={(e) => setPeriodeBastAktualEnd(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border border-mist text-[11px] md:text-xs text-carbon-ink bg-white"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ─── Desktop Table View (>= lg) ─── */}
      <div className="hidden lg:block bg-white rounded-2xl border border-mist shadow-subtle overflow-hidden relative">
        {isPending && (
          <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] flex items-center justify-center z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-carbon-ink text-white text-[11px] font-semibold shadow-lg">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
              <span>Memuat data...</span>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-mist bg-bone/70 text-[10px] md:text-[11px] font-bold uppercase tracking-wider text-slate">
                <th className="py-3 px-4">ID &amp; Closing</th>
                <th className="py-3 px-4">Pembeli &amp; Pemohon</th>
                <th className="py-3 px-4">Unit &amp; Tipe</th>
                <th className="py-3 px-4">Metode &amp; Nilai</th>
                <th className="py-3 px-4">Tahap Saat Ini</th>
                <th className="py-3 px-4">Milestone Akad &amp; BAST</th>
                <th className="py-3 px-4">PIC</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mist text-[11px] md:text-xs">
              {data.transactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate">
                    <FileText className="w-8 h-8 text-mist mx-auto mb-2" />
                    <p className="font-semibold text-carbon-ink text-xs md:text-sm">Tidak ada transaksi ditemukan</p>
                    <p className="text-[11px] md:text-xs text-slate mt-0.5">
                      Coba sesuaikan kata kunci pencarian atau filter yang dipilih.
                    </p>
                  </td>
                </tr>
              ) : (
                data.transactions.map((trx) => (
                  <tr key={trx.id} className="hover:bg-bone/40 transition-colors">
                    {/* ID & Closing */}
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-carbon-ink text-[11px] md:text-xs">
                        #TRX-{trx.id}
                      </div>
                      <div className="text-[10px] md:text-[11px] text-slate mt-0.5">
                        Closing: {trx.closingAtFormatted || "—"}
                      </div>
                    </td>

                    {/* Pembeli & Pemohon */}
                    <td className="py-3 px-4 max-w-[220px]">
                      <div className="font-semibold text-carbon-ink truncate text-[11px] md:text-xs">
                        {trx.namaPembeli}
                      </div>
                      {trx.metodeBayar === "KPR" && trx.namaPemohon && (
                        <div className="mt-1 space-y-0.5">
                          <div className="text-[10px] md:text-[11px] text-slate truncate">
                            <span className="font-medium">Pemohon:</span> {trx.namaPemohon}
                          </div>
                          {trx.isPemohonBerbeda && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] md:text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                              <span>Pemohon Berbeda</span>
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Unit & Tipe */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-carbon-ink text-[11px] md:text-xs">
                        Blok {trx.unitBlok}
                        {trx.unitNomor ? `/${trx.unitNomor}` : ""}
                      </div>
                      <div className="text-[10px] md:text-[11px] text-slate mt-0.5">
                        {trx.tipeUnitNama || "—"}
                      </div>
                    </td>

                    {/* Metode & Nilai */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-carbon-ink text-[11px] md:text-xs">
                        {trx.hargaDealFormatted}
                      </div>
                      <div className="mt-0.5">
                        <span
                          className={cn(
                            "inline-block px-1.5 py-0.5 rounded text-[10px] md:text-[11px] font-bold border",
                            getMetodeBadgeStyle(trx.metodeBayar)
                          )}
                        >
                          {trx.metodeBayar}
                        </span>
                      </div>
                    </td>

                    {/* Tahap Saat Ini */}
                    <td className="py-3 px-4">
                      <div className="space-y-1">
                        <span
                          className={cn(
                            "inline-block px-2 py-0.5 rounded-md text-[10px] md:text-[11px] font-bold border",
                            getTahapBadgeStyle(trx.tahapDetail)
                          )}
                        >
                          {trx.tahapDetail}
                        </span>
                        {trx.hasSp3k && (
                          <div>
                            <span className="inline-block px-1.5 py-0.2 rounded text-[9px] md:text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              SP3K Terbit
                            </span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Milestone Akad & BAST */}
                    <td className="py-3 px-4">
                      <div className="space-y-1 text-[10px] md:text-[11px]">
                        <div>
                          <span className="font-semibold text-carbon-ink">Akad: </span>
                          {trx.tglAkadFormatted ? (
                            <span className="text-emerald-700 font-medium">
                              ✅ {trx.tglAkadFormatted}
                            </span>
                          ) : trx.rencanaAkadAtFormatted ? (
                            <span className="text-slate">
                              Rencana {trx.rencanaAkadAtFormatted}
                            </span>
                          ) : (
                            <span className="text-steel">—</span>
                          )}
                        </div>
                        <div>
                          <span className="font-semibold text-carbon-ink">BAST: </span>
                          {trx.tglBastFormatted ? (
                            <span className="text-emerald-700 font-medium">
                              ✅ {trx.tglBastFormatted}
                            </span>
                          ) : trx.rencanaBastAtFormatted ? (
                            <span className="text-slate">
                              Rencana {trx.rencanaBastAtFormatted}
                            </span>
                          ) : (
                            <span className="text-steel">—</span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* PIC */}
                    <td className="py-3 px-4">
                      <div className="font-medium text-carbon-ink truncate max-w-[120px] text-[11px] md:text-xs">
                        {trx.picNama}
                      </div>
                    </td>

                    {/* Aksi */}
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/director/transaksi/${trx.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] md:text-xs font-semibold text-deep-teal bg-teal-50 hover:bg-teal-100/80 border border-teal-200 transition-colors"
                      >
                        <span>Lihat Journey</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── Mobile Cards View (< lg) ─── */}
      <div className="lg:hidden space-y-2.5">
        {isPending && (
          <div className="py-3 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-carbon-ink text-white text-[11px] font-semibold shadow">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
              <span>Memuat data...</span>
            </div>
          </div>
        )}

        {data.transactions.length === 0 ? (
          <div className="bg-white rounded-xl border border-mist p-6 text-center text-slate">
            <FileText className="w-7 h-7 text-mist mx-auto mb-2" />
            <p className="font-semibold text-carbon-ink text-xs">Tidak ada transaksi ditemukan</p>
            <p className="text-[11px] text-slate mt-0.5">
              Coba sesuaikan kata kunci pencarian atau filter yang dipilih.
            </p>
          </div>
        ) : (
          data.transactions.map((trx) => (
            <div
              key={trx.id}
              className="bg-white p-3.5 rounded-xl border border-mist shadow-subtle space-y-2.5 text-[11px]"
            >
              {/* Header: ID, Closing, Tahap & Metode Badge */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono font-bold text-xs text-carbon-ink">
                    #TRX-{trx.id}
                  </div>
                  <div className="text-[10px] text-slate mt-0.5">
                    Closing: {trx.closingAtFormatted || "—"}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span
                    className={cn(
                      "inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border",
                      getTahapBadgeStyle(trx.tahapDetail)
                    )}
                  >
                    {trx.tahapDetail}
                  </span>
                  <span
                    className={cn(
                      "inline-block px-1.5 py-0.2 rounded text-[9px] font-bold border",
                      getMetodeBadgeStyle(trx.metodeBayar)
                    )}
                  >
                    {trx.metodeBayar}
                  </span>
                </div>
              </div>

              {/* Customer & Unit */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-mist/50">
                <div>
                  <div className="text-[10px] text-slate">Pembeli:</div>
                  <div className="font-semibold text-carbon-ink truncate text-xs">
                    {trx.namaPembeli}
                  </div>
                  {trx.metodeBayar === "KPR" && trx.namaPemohon && (
                    <div className="mt-1">
                      <div className="text-[10px] text-slate truncate">
                        Pemohon: {trx.namaPemohon}
                      </div>
                      {trx.isPemohonBerbeda && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 mt-0.5">
                          ⚠️ Pemohon Berbeda
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[10px] text-slate">Unit &amp; Tipe:</div>
                  <div className="font-semibold text-carbon-ink text-xs">
                    Blok {trx.unitBlok}
                    {trx.unitNomor ? `/${trx.unitNomor}` : ""}
                  </div>
                  <div className="text-[10px] text-slate truncate">
                    {trx.tipeUnitNama || "—"}
                  </div>
                </div>
              </div>

              {/* Nilai & PIC */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-mist/50">
                <div>
                  <div className="text-[10px] text-slate">Nilai Transaksi:</div>
                  <div className="font-bold text-carbon-ink text-xs">
                    {trx.hargaDealFormatted}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate">PIC Marketing:</div>
                  <div className="font-medium text-carbon-ink truncate">
                    {trx.picNama}
                  </div>
                </div>
              </div>

              {/* Milestones */}
              <div className="bg-bone/60 p-2 rounded-lg text-[10px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate">Akad:</span>
                  <span className="font-medium text-carbon-ink">
                    {trx.tglAkadFormatted
                      ? `✅ ${trx.tglAkadFormatted}`
                      : trx.rencanaAkadAtFormatted
                      ? `Rencana ${trx.rencanaAkadAtFormatted}`
                      : "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate">BAST:</span>
                  <span className="font-medium text-carbon-ink">
                    {trx.tglBastFormatted
                      ? `✅ ${trx.tglBastFormatted}`
                      : trx.rencanaBastAtFormatted
                      ? `Rencana ${trx.rencanaBastAtFormatted}`
                      : "—"}
                  </span>
                </div>
              </div>

              {/* Action Button */}
              <Link
                href={`/director/transaksi/${trx.id}`}
                className="w-full h-8 flex items-center justify-center gap-1.5 rounded-lg text-[11px] font-semibold text-white bg-deep-teal hover:bg-teal-900 transition-colors shadow-2xs"
              >
                <span>Lihat Journey Transaksi</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          ))
        )}
      </div>

      {/* ─── Pagination Controls ─── */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border border-mist shadow-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] md:text-xs text-slate">
        <div>
          Menampilkan{" "}
          <strong className="text-carbon-ink font-semibold">
            {data.total > 0 ? (data.page - 1) * data.limit + 1 : 0}
          </strong>{" "}
          -{" "}
          <strong className="text-carbon-ink font-semibold">
            {Math.min(data.page * data.limit, data.total)}
          </strong>{" "}
          dari <strong className="text-carbon-ink font-semibold">{data.total}</strong> transaksi
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchTransactions({ page: data.page - 1 })}
            disabled={data.page <= 1 || isPending}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-mist font-medium text-carbon-ink hover:bg-bone transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Sebelumnya</span>
          </button>
          <span className="px-2 font-medium text-carbon-ink">
            Halaman {data.page} dari {data.totalPages}
          </span>
          <button
            type="button"
            onClick={() => fetchTransactions({ page: data.page + 1 })}
            disabled={data.page >= data.totalPages || isPending}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-mist font-medium text-carbon-ink hover:bg-bone transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span>Selanjutnya</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
