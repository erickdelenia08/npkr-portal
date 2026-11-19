"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  Search,
  RotateCcw,
  ExternalLink,
  MessageCircle,
  User,
  Clock,
  Compass,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import {
  DirectorLeadsResponse,
  getDirectorLeads,
} from "@/actions/director.action";
import { cn } from "@/lib/utils";

interface DirectorLeadTableProps {
  initialData: DirectorLeadsResponse;
}

export function DirectorLeadTable({ initialData }: DirectorLeadTableProps) {
  const [data, setData] = useState<DirectorLeadsResponse>(initialData);
  const [isPending, startTransition] = useTransition();

  // Filters
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState("ALL");
  const [marketingId, setMarketingId] = useState("ALL");
  const [sumber, setSumber] = useState("ALL");
  const [page, setPage] = useState(1);

  const fetchLeads = (
    overrideParams: {
      search?: string;
      startDate?: string;
      endDate?: string;
      status?: string;
      marketingId?: string;
      sumber?: string;
      page?: number;
    } = {}
  ) => {
    const curSearch =
      overrideParams.search !== undefined ? overrideParams.search : search;
    const curStart =
      overrideParams.startDate !== undefined ? overrideParams.startDate : startDate;
    const curEnd =
      overrideParams.endDate !== undefined ? overrideParams.endDate : endDate;
    const curStatus =
      overrideParams.status !== undefined ? overrideParams.status : status;
    const curMarketing =
      overrideParams.marketingId !== undefined
        ? overrideParams.marketingId
        : marketingId;
    const curSumber =
      overrideParams.sumber !== undefined ? overrideParams.sumber : sumber;
    const curPage =
      overrideParams.page !== undefined ? overrideParams.page : page;

    startTransition(async () => {
      const res = await getDirectorLeads({
        search: curSearch.trim() || undefined,
        startDate: curStart || undefined,
        endDate: curEnd || undefined,
        status: curStatus !== "ALL" ? curStatus : undefined,
        marketingId:
          curMarketing !== "ALL" ? parseInt(curMarketing, 10) : undefined,
        sumber: curSumber !== "ALL" ? curSumber : undefined,
        page: curPage,
        limit: 20,
      });
      setData(res);
      setPage(curPage);
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLeads({ page: 1 });
  };

  const handleReset = () => {
    setSearch("");
    setStartDate("");
    setEndDate("");
    setStatus("ALL");
    setMarketingId("ALL");
    setSumber("ALL");
    setPage(1);
    startTransition(async () => {
      const res = await getDirectorLeads({ page: 1, limit: 20 });
      setData(res);
    });
  };

  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= data.totalPages) {
      fetchLeads({ page: newPage });
    }
  };

  const isFiltered =
    search.trim() !== "" ||
    startDate !== "" ||
    endDate !== "" ||
    status !== "ALL" ||
    marketingId !== "ALL" ||
    sumber !== "ALL";

  // Format WhatsApp link safely
  const formatWaLink = (noHp: string | null, nama: string): string => {
    let clean = (noHp || "").replace(/\D/g, "");
    if (clean.startsWith("0")) clean = "62" + clean.slice(1);
    else if (clean.startsWith("8")) clean = "62" + clean;
    const msg = encodeURIComponent(
      `Halo Bpk/Ibu ${nama}, salam dari Direksi / Manajemen NPKR Property...`
    );
    return `https://wa.me/${clean}?text=${msg}`;
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* ─── Search & Advanced Filter Bar ─── */}
      <div className="bg-white border border-mist p-3.5 sm:p-5 rounded-xl sm:rounded-2xl shadow-subtle space-y-3 sm:space-y-4">
        {/* Search Input */}
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 md:w-4 md:h-4 text-slate absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama lead atau nomor telepon (tekan Enter untuk mencari)..."
              className="w-full pl-9 pr-3 py-1.5 sm:py-2 text-[11px] md:text-xs border border-mist rounded-xl bg-bone/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal transition-all"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] md:text-xs font-semibold bg-carbon-ink text-white hover:bg-slate transition-colors shrink-0"
          >
            Cari
          </button>
        </form>

        {/* Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3 text-[11px] md:text-xs">
          {/* 1. Status Milestone */}
          <div>
            <label className="text-[10px] md:text-[11px] uppercase font-bold text-slate block mb-1">
              Status Milestone
            </label>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                fetchLeads({ status: e.target.value, page: 1 });
              }}
              className="w-full py-1.5 px-2.5 sm:px-3 border border-mist rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal text-[11px] md:text-xs"
            >
              <option value="ALL">Semua Status</option>
              <option value="LEAD MASUK">Lead Masuk</option>
              <option value="SURVEI DIJADWALKAN">Survei Dijadwalkan</option>
              <option value="SUDAH SURVEI">Sudah Survei</option>
              <option value="ITJ DIAJUKAN">ITJ Diajukan</option>
              <option value="CLOSING">Closing</option>
              <option value="LOST">Tidak Jadi (Lost)</option>
            </select>
          </div>

          {/* 2. Marketing / PIC */}
          <div>
            <label className="text-[10px] md:text-[11px] uppercase font-bold text-slate block mb-1">
              Marketing / PIC
            </label>
            <select
              value={marketingId}
              onChange={(e) => {
                setMarketingId(e.target.value);
                fetchLeads({ marketingId: e.target.value, page: 1 });
              }}
              className="w-full py-1.5 px-2.5 sm:px-3 border border-mist rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal text-[11px] md:text-xs"
            >
              <option value="ALL">Semua Marketing</option>
              {data.filterOptions.marketingUsers.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.nama}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Sumber Lead */}
          <div>
            <label className="text-[10px] md:text-[11px] uppercase font-bold text-slate block mb-1">
              Sumber Prospek
            </label>
            <select
              value={sumber}
              onChange={(e) => {
                setSumber(e.target.value);
                fetchLeads({ sumber: e.target.value, page: 1 });
              }}
              className="w-full py-1.5 px-2.5 sm:px-3 border border-mist rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal text-[11px] md:text-xs"
            >
              <option value="ALL">Semua Sumber</option>
              {data.filterOptions.sumberOptions.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Dari Tanggal Masuk */}
          <div>
            <label className="text-[10px] md:text-[11px] uppercase font-bold text-slate block mb-1">
              Dari Tanggal
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                fetchLeads({ startDate: e.target.value, page: 1 });
              }}
              className="w-full py-1.5 px-2.5 sm:px-3 border border-mist rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal text-[11px] md:text-xs"
            />
          </div>

          {/* 5. Sampai Tanggal Masuk */}
          <div>
            <label className="text-[10px] md:text-[11px] uppercase font-bold text-slate block mb-1">
              Sampai Tanggal
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                fetchLeads({ endDate: e.target.value, page: 1 });
              }}
              className="w-full py-1.5 px-2.5 sm:px-3 border border-mist rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal text-[11px] md:text-xs"
            />
          </div>
        </div>

        {/* Action Row: Reset Filter & Active Counter */}
        <div className="flex items-center justify-between pt-2 border-t border-mist/60 text-[11px] md:text-xs">
          <div className="text-slate">
            Total Ditemukan: <strong className="text-carbon-ink font-semibold">{data.total}</strong> lead
          </div>

          {isFiltered && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 font-semibold text-rose-600 hover:text-rose-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>
      </div>

      {/* ─── Desktop Table View (>= md) ─── */}
      <div className="hidden md:block overflow-x-auto bg-white border border-mist rounded-2xl shadow-subtle relative">
        {isPending && (
          <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] flex items-center justify-center z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-carbon-ink text-white text-[11px] font-semibold shadow-lg">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
              <span>Memuat data lead...</span>
            </div>
          </div>
        )}

        <table className="w-full text-left">
          <thead className="bg-bone border-b border-mist text-slate font-semibold text-[10px] md:text-[11px] uppercase tracking-wider">
            <tr>
              <th className="px-5 py-3.5">Nama &amp; Kontak</th>
              <th className="px-5 py-3.5">Tgl Masuk</th>
              <th className="px-5 py-3.5">Sumber</th>
              <th className="px-5 py-3.5">Marketing / PIC</th>
              <th className="px-5 py-3.5">Status Milestone</th>
              <th className="px-5 py-3.5">Aktivitas Terakhir</th>
              <th className="px-5 py-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist text-[11px] md:text-xs">
            {data.leads.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-12 text-center text-slate">
                  Tidak ada lead yang sesuai dengan kriteria filter.
                </td>
              </tr>
            ) : (
              data.leads.map((lead) => (
                <tr key={lead.id} className="hover:bg-slate-50/60 transition-colors">
                  {/* 1. Nama & Kontak */}
                  <td className="px-5 py-3.5">
                    <div className="space-y-1">
                      <div className="font-bold text-carbon-ink text-xs md:text-sm">
                        {lead.nama}
                      </div>
                      {lead.noHp ? (
                        <div className="flex items-center gap-2">
                          <span className="text-slate font-mono text-[10px] md:text-[11px]">
                            {lead.noHp}
                          </span>
                          <a
                            href={formatWaLink(lead.noHp, lead.nama)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[9px] md:text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 hover:bg-emerald-100 transition-colors"
                          >
                            <MessageCircle className="w-2.5 h-2.5" /> WA
                          </a>
                        </div>
                      ) : (
                        <span className="text-fog text-[10px] md:text-[11px] italic">Tanpa nomor HP</span>
                      )}
                    </div>
                  </td>

                  {/* 2. Tanggal Masuk */}
                  <td className="px-5 py-3.5 text-slate font-medium">
                    {lead.createdAtFormatted}
                  </td>

                  {/* 3. Sumber */}
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] md:text-[11px] font-semibold bg-bone text-slate border border-mist">
                      <Compass className="w-3 h-3 text-fog" />
                      {lead.sumber.replace(/_/g, " ")}
                    </span>
                  </td>

                  {/* 4. Marketing / PIC */}
                  <td className="px-5 py-3.5">
                    <div className="inline-flex items-center gap-1.5 font-medium text-carbon-ink">
                      <User className="w-3.5 h-3.5 text-slate shrink-0" />
                      <span>{lead.marketingNama}</span>
                    </div>
                  </td>

                  {/* 5. Status Milestone */}
                  <td className="px-5 py-3.5">
                    <span
                      className={cn(
                        "inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] md:text-[11px] font-semibold border",
                        lead.statusBadgeColor
                      )}
                    >
                      {lead.status}
                    </span>
                  </td>

                  {/* 6. Aktivitas Terakhir */}
                  <td className="px-5 py-3.5">
                    {lead.lastActivityAtFormatted ? (
                      <div className="space-y-0.5 max-w-xs">
                        <div className="flex items-center gap-1 text-[10px] md:text-[11px] text-slate font-medium">
                          <Clock className="w-3 h-3 text-fog" />
                          <span>{lead.lastActivityAtFormatted}</span>
                          {lead.lastActivityJenis && (
                            <span className="font-semibold text-carbon-ink uppercase text-[9px] md:text-[10px]">
                              • {lead.lastActivityJenis}
                            </span>
                          )}
                        </div>
                        {lead.lastActivityCatatan && (
                          <p className="text-[10px] md:text-[11px] text-slate line-clamp-1 italic">
                            &quot;{lead.lastActivityCatatan}&quot;
                          </p>
                        )}
                      </div>
                    ) : (
                      <span className="text-fog italic text-[10px] md:text-[11px]">Belum ada aktivitas</span>
                    )}
                  </td>

                  {/* 7. Action */}
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      href={`/director/lead/${lead.id}`}
                      className="inline-flex items-center gap-1 text-[11px] md:text-xs font-semibold text-deep-teal hover:underline"
                    >
                      Detail <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* ─── Mobile Card List (< md) ─── */}
      <div className="md:hidden space-y-2.5">
        {data.leads.length === 0 ? (
          <div className="bg-white border border-mist rounded-xl p-6 text-center text-slate text-[11px]">
            Tidak ada lead yang sesuai dengan kriteria filter.
          </div>
        ) : (
          data.leads.map((lead) => (
            <div
              key={lead.id}
              className="bg-white border border-mist p-3.5 rounded-xl shadow-subtle space-y-2.5 text-[11px]"
            >
              {/* Header: Nama + Status Badge */}
              <div className="flex items-start justify-between gap-2 border-b border-mist/80 pb-2">
                <div>
                  <div className="font-bold text-carbon-ink text-xs">
                    {lead.nama}
                  </div>
                  {lead.noHp && (
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-slate font-mono text-[10px]">
                        {lead.noHp}
                      </span>
                      <a
                        href={formatWaLink(lead.noHp, lead.nama)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[9px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200"
                      >
                        <MessageCircle className="w-2.5 h-2.5" /> WA
                      </a>
                    </div>
                  )}
                </div>
                <span
                  className={cn(
                    "inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-semibold border shrink-0",
                    lead.statusBadgeColor
                  )}
                >
                  {lead.status}
                </span>
              </div>

              {/* Grid Info: Masuk, Sumber, Marketing */}
              <div className="grid grid-cols-2 gap-2 text-slate pt-0.5">
                <div>
                  <span className="text-[9px] uppercase font-bold text-fog tracking-wider block">
                    Tgl Masuk
                  </span>
                  <span className="font-medium text-carbon-ink">
                    {lead.createdAtFormatted}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-fog tracking-wider block">
                    Sumber
                  </span>
                  <span className="font-medium text-carbon-ink">
                    {lead.sumber.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[9px] uppercase font-bold text-fog tracking-wider block">
                    Marketing / PIC
                  </span>
                  <span className="font-medium text-carbon-ink">
                    {lead.marketingNama}
                  </span>
                </div>
              </div>

              {/* Aktivitas Terakhir Mobile */}
              {lead.lastActivityAtFormatted && (
                <div className="bg-bone/70 p-2 rounded-lg text-[10px] space-y-0.5 border border-mist/60">
                  <div className="flex items-center gap-1 text-slate font-medium">
                    <Clock className="w-3 h-3 text-fog" />
                    <span>{lead.lastActivityAtFormatted}</span>
                    {lead.lastActivityJenis && (
                      <span className="font-semibold text-carbon-ink uppercase text-[9px]">
                        • {lead.lastActivityJenis}
                      </span>
                    )}
                  </div>
                  {lead.lastActivityCatatan && (
                    <p className="text-slate line-clamp-1 italic text-[10px]">
                      &quot;{lead.lastActivityCatatan}&quot;
                    </p>
                  )}
                </div>
              )}

              {/* Footer: Detail link */}
              <div className="pt-2 border-t border-mist/80 flex items-center justify-between">
                <span className="text-[10px] text-slate">
                  {lead.closingAtFormatted ? (
                    <span className="text-emerald-700 font-semibold">
                      Closing: {lead.closingAtFormatted}
                    </span>
                  ) : (
                    <span>ID #{lead.id}</span>
                  )}
                </span>
                <Link
                  href={`/director/lead/${lead.id}`}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-deep-teal hover:underline"
                >
                  Lihat Detail <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ─── Pagination Controls ─── */}
      <div className="bg-white border border-mist p-3.5 sm:p-4 rounded-xl sm:rounded-2xl shadow-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] md:text-xs text-slate">
        <div>
          Menampilkan{" "}
          <strong className="text-carbon-ink">
            {data.total > 0 ? (data.page - 1) * data.limit + 1 : 0}
          </strong>{" "}
          -{" "}
          <strong className="text-carbon-ink">
            {Math.min(data.page * data.limit, data.total)}
          </strong>{" "}
          dari <strong className="text-carbon-ink">{data.total}</strong> lead
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handlePageChange(data.page - 1)}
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
            onClick={() => handlePageChange(data.page + 1)}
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
