"use client";

import React, { useState, useMemo } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  Award,
  KeyRound,
  Clock,
  CheckCircle2,
  ListFilter,
} from "lucide-react";
import {
  DirectorAgendaData,
  AgendaTab,
  AgendaSubFilter,
} from "@/actions/director.action";
import { AgendaTable } from "./agenda-table";
import { AgendaFilterBar } from "./agenda-filter-bar";
import { cn } from "@/lib/utils";

interface DirectorAgendaClientProps {
  initialData: DirectorAgendaData;
  activeTab: AgendaTab;
}

export function DirectorAgendaClient({
  initialData,
  activeTab,
}: DirectorAgendaClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Subfilter state within active tab: "upcoming" | "terlaksana" | "semua"
  const [subfilter, setSubfilter] = useState<AgendaSubFilter>("upcoming");

  // Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPic, setSelectedPic] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const handleTabChange = (newTab: AgendaTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", newTab);
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedPic("ALL");
    setSelectedStatus("ALL");
    setStartDate("");
    setEndDate("");
  };

  const isFiltered =
    searchQuery.trim() !== "" ||
    selectedPic !== "ALL" ||
    selectedStatus !== "ALL" ||
    startDate !== "" ||
    endDate !== "";

  // Filter and sort items based on subfilter and search criteria
  const filteredItems = useMemo(() => {
    let list = initialData.items;

    // 1. Subfilter: upcoming / terlaksana / semua
    if (subfilter === "upcoming") {
      list = list.filter((item) => item.statusAgenda !== "TERLAKSANA");
      // Sort upcoming: closest planned date first (asc)
      list = [...list].sort((a, b) => {
        if (!a.tanggalRencanaRaw) return 1;
        if (!b.tanggalRencanaRaw) return -1;
        return a.tanggalRencanaRaw.localeCompare(b.tanggalRencanaRaw);
      });
    } else if (subfilter === "terlaksana") {
      list = list.filter((item) => item.statusAgenda === "TERLAKSANA");
      // Sort terlaksana: latest actual date first (desc)
      list = [...list].sort((a, b) => {
        if (!a.tanggalAktualRaw) return 1;
        if (!b.tanggalAktualRaw) return -1;
        return b.tanggalAktualRaw.localeCompare(a.tanggalAktualRaw);
      });
    } else {
      // "semua": sort planned/actual chronologically
      list = [...list].sort((a, b) => {
        const dateA = a.tanggalAktualRaw || a.tanggalRencanaRaw || "";
        const dateB = b.tanggalAktualRaw || b.tanggalRencanaRaw || "";
        return dateB.localeCompare(dateA);
      });
    }

    // 2. Search query (consumer name, applicant name, unit block, location)
    if (searchQuery.trim() !== "") {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (item) =>
          item.namaPembeli.toLowerCase().includes(q) ||
          (item.namaPemohon && item.namaPemohon.toLowerCase().includes(q)) ||
          item.unitBlok.toLowerCase().includes(q) ||
          (item.lokasi && item.lokasi.toLowerCase().includes(q))
      );
    }

    // 3. Filter PIC Marketing
    if (selectedPic !== "ALL") {
      const picIdNum = parseInt(selectedPic, 10);
      list = list.filter((item) => item.picId === picIdNum);
    }

    // 4. Filter Status Agenda (AKAN_DATANG / TERLAMBAT / TERLAKSANA)
    if (selectedStatus !== "ALL") {
      list = list.filter((item) => item.statusAgenda === selectedStatus);
    }

    // 5. Date Range Filter
    if (startDate !== "") {
      list = list.filter((item) => {
        const d = item.tanggalRencanaRaw || item.tanggalAktualRaw;
        return d ? d >= startDate : false;
      });
    }
    if (endDate !== "") {
      list = list.filter((item) => {
        const d = item.tanggalRencanaRaw || item.tanggalAktualRaw;
        return d ? d <= endDate : false;
      });
    }

    return list;
  }, [
    initialData.items,
    subfilter,
    searchQuery,
    selectedPic,
    selectedStatus,
    startDate,
    endDate,
  ]);

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-7xl mx-auto">
      {/* ─── Page Header ─── */}
      <div className="bg-white p-4 sm:p-5 md:p-6 rounded-xl sm:rounded-2xl border border-mist shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold text-carbon-ink tracking-tight">
            Agenda Akad &amp; BAST
          </h1>
          <p className="text-[11px] md:text-xs text-slate mt-0.5 sm:mt-1">
            Pantau jadwal pelaksanaan akad kredit / notaris dan serah terima unit (BAST) konsumen secara real-time.
          </p>
        </div>

        {/* Total Summary Badge */}
        <div className="flex items-center gap-1.5 self-start md:self-auto text-[11px] md:text-xs">
          <span className="text-slate font-medium">Total Agenda:</span>
          <span className="px-2.5 py-1 rounded-xl font-bold bg-bone text-carbon-ink border border-mist">
            {initialData.counts.semua} Transaksi
          </span>
        </div>
      </div>

      {/* ─── Main 2 Tabs: Akad vs BAST ─── */}
      <div className="flex items-center gap-1.5 sm:gap-2 border-b border-mist pb-1">
        <button
          type="button"
          onClick={() => handleTabChange("akad")}
          className={cn(
            "flex-1 sm:flex-initial flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs md:text-sm font-bold transition-all",
            activeTab === "akad"
              ? "bg-carbon-ink text-white shadow-xs"
              : "text-slate hover:text-carbon-ink hover:bg-bone"
          )}
        >
          <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>Agenda Akad</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("bast")}
          className={cn(
            "flex-1 sm:flex-initial flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs md:text-sm font-bold transition-all",
            activeTab === "bast"
              ? "bg-carbon-ink text-white shadow-xs"
              : "text-slate hover:text-carbon-ink hover:bg-bone"
          )}
        >
          <KeyRound className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>Agenda BAST</span>
        </button>
      </div>

      {/* ─── Subfilter Pills: Upcoming, Terlaksana, Semua ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="grid grid-cols-3 gap-1 w-full sm:w-auto p-1 bg-bone border border-mist rounded-xl">
          <button
            type="button"
            onClick={() => setSubfilter("upcoming")}
            className={cn(
              "inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] md:text-xs font-bold transition-colors",
              subfilter === "upcoming"
                ? "bg-white text-carbon-ink shadow-xs"
                : "text-slate hover:text-carbon-ink"
            )}
          >
            <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>Upcoming</span>
            <span
              className={cn(
                "ml-0.5 sm:ml-1 px-1.5 py-0.2 rounded-full text-[9px] md:text-[10px] font-extrabold",
                subfilter === "upcoming"
                  ? "bg-blue-100 text-blue-800"
                  : "bg-mist/70 text-slate"
              )}
            >
              {initialData.counts.upcoming}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubfilter("terlaksana")}
            className={cn(
              "inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] md:text-xs font-bold transition-colors",
              subfilter === "terlaksana"
                ? "bg-white text-carbon-ink shadow-xs"
                : "text-slate hover:text-carbon-ink"
            )}
          >
            <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>Terlaksana</span>
            <span
              className={cn(
                "ml-0.5 sm:ml-1 px-1.5 py-0.2 rounded-full text-[9px] md:text-[10px] font-extrabold",
                subfilter === "terlaksana"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-mist/70 text-slate"
              )}
            >
              {initialData.counts.terlaksana}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubfilter("semua")}
            className={cn(
              "inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] md:text-xs font-bold transition-colors",
              subfilter === "semua"
                ? "bg-white text-carbon-ink shadow-xs"
                : "text-slate hover:text-carbon-ink"
            )}
          >
            <ListFilter className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>Semua</span>
            <span
              className={cn(
                "ml-0.5 sm:ml-1 px-1.5 py-0.2 rounded-full text-[9px] md:text-[10px] font-extrabold",
                subfilter === "semua"
                  ? "bg-carbon-ink text-white"
                  : "bg-mist/70 text-slate"
              )}
            >
              {initialData.counts.semua}
            </span>
          </button>
        </div>

        {/* Result Counter Info */}
        <div className="text-[11px] md:text-xs text-slate font-medium">
          Menampilkan <strong className="text-carbon-ink">{filteredItems.length}</strong> data agenda
        </div>
      </div>

      {/* ─── Search & Advanced Filter Bar ─── */}
      <AgendaFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedPic={selectedPic}
        onPicChange={setSelectedPic}
        selectedStatus={selectedStatus}
        onStatusChange={setSelectedStatus}
        startDate={startDate}
        onStartDateChange={setStartDate}
        endDate={endDate}
        onEndDateChange={setEndDate}
        onReset={handleResetFilters}
        picOptions={initialData.filterOptions.pics}
        isFiltered={isFiltered}
      />

      {/* ─── Agenda Table / Card List ─── */}
      <AgendaTable
        items={filteredItems}
        emptyMessage={
          isFiltered
            ? "Tidak ada agenda yang cocok dengan kriteria pencarian dan filter Anda."
            : subfilter === "upcoming"
            ? `Tidak ada agenda ${activeTab === "akad" ? "akad" : "BAST"} mendatang yang belum terlaksana.`
            : `Tidak ada data agenda ${activeTab === "akad" ? "akad" : "BAST"}.`
        }
      />
    </div>
  );
}
