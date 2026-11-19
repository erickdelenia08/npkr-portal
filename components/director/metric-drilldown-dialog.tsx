"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DirectorLeadItem,
  DirectorDiBankItem,
  DirectorSp3kItem,
  DirectorAkadItem,
  DirectorBastItem,
} from "@/actions/director.action";
import { ExternalLink, Search, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export type MetricType = "leadMasuk" | "diBank" | "sp3k" | "akad" | "bast";

interface MetricDrilldownDialogProps {
  isOpen: boolean;
  onClose: () => void;
  metricType: MetricType | null;
  bulanLabel: string;
  data: {
    leadMasuk: { total: number; items: DirectorLeadItem[] };
    diBank: { totalUnik: number; items: DirectorDiBankItem[] };
    sp3k: { totalUnik: number; items: DirectorSp3kItem[] };
    akad: {
      totalUnik: number;
      rencanaCount: number;
      aktualCount: number;
      items: DirectorAkadItem[];
    };
    bast: {
      totalUnik: number;
      rencanaCount: number;
      aktualCount: number;
      items: DirectorBastItem[];
    };
  };
}

export function MetricDrilldownDialog({
  isOpen,
  onClose,
  metricType,
  bulanLabel,
  data,
}: MetricDrilldownDialogProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [subFilter, setSubFilter] = useState<"semua" | "rencana" | "aktual">(
    "semua"
  );

  if (!metricType) return null;

  // Reset filters when metric changes
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setSearchQuery("");
      setSubFilter("semua");
      onClose();
    }
  };

  const getMetricTitle = () => {
    switch (metricType) {
      case "leadMasuk":
        return `Rincian Lead Masuk (${data.leadMasuk.total})`;
      case "diBank":
        return `Rincian Transaksi Di Bank (${data.diBank.totalUnik})`;
      case "sp3k":
        return `Rincian Transaksi Capai SP3K (${data.sp3k.totalUnik})`;
      case "akad":
        return `Rincian Transaksi Akad (${data.akad.totalUnik})`;
      case "bast":
        return `Rincian Transaksi BAST (${data.bast.totalUnik})`;
    }
  };

  const getMetricDescription = () => {
    switch (metricType) {
      case "leadMasuk":
        return `Daftar seluruh calon konsumen yang tercatat pada periode ${bulanLabel}.`;
      case "diBank":
        return `Daftar transaksi unik yang berkas pengajuan KPR-nya masuk ke bank pada periode ${bulanLabel}.`;
      case "sp3k":
        return `Daftar transaksi unik yang telah memperoleh persetujuan SP3K pada periode ${bulanLabel}.`;
      case "akad":
        return `Daftar transaksi unik dengan jadwal rencana atau realisasi akad pada periode ${bulanLabel}.`;
      case "bast":
        return `Daftar transaksi unik dengan jadwal rencana atau realisasi serah terima unit (BAST) pada periode ${bulanLabel}.`;
    }
  };

  // Render Table/Card Content based on metricType
  const renderContent = () => {
    const q = searchQuery.toLowerCase().trim();

    if (metricType === "leadMasuk") {
      const filtered = data.leadMasuk.items.filter(
        (item) =>
          item.nama.toLowerCase().includes(q) ||
          (item.no_hp && item.no_hp.toLowerCase().includes(q)) ||
          item.marketingName.toLowerCase().includes(q) ||
          item.sumber.toLowerCase().includes(q)
      );

      if (filtered.length === 0) {
        return (
          <div className="py-12 text-center text-slate text-sm">
            Tidak ada data lead pada periode ini.
          </div>
        );
      }

      return (
        <div className="space-y-2">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto border border-mist rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-bone border-b border-mist text-slate font-semibold">
                <tr>
                  <th className="px-4 py-3">Nama Lead</th>
                  <th className="px-4 py-3">No. HP</th>
                  <th className="px-4 py-3">Sumber</th>
                  <th className="px-4 py-3">Marketing</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Tgl Masuk</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist">
                {filtered.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium text-carbon-ink">
                      {lead.nama}
                    </td>
                    <td className="px-4 py-3 text-slate">
                      {lead.no_hp || "-"}
                    </td>
                    <td className="px-4 py-3 text-slate">{lead.sumber}</td>
                    <td className="px-4 py-3 text-slate">
                      {lead.marketingName}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-teal-50 text-deep-teal border border-teal-200">
                        {lead.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate">
                      {lead.createdAtFormatted}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/director/lead/${lead.id}`}
                        className="inline-flex items-center gap-1 text-deep-teal hover:underline font-medium"
                      >
                        Detail <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((lead) => (
              <div
                key={lead.id}
                className="bg-white border border-mist p-3.5 rounded-xl shadow-xs space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-carbon-ink text-sm">
                    {lead.nama}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-teal-50 text-deep-teal border border-teal-200">
                    {lead.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-slate">
                  <div>
                    No. HP:{" "}
                    <span className="text-carbon-ink">{lead.no_hp || "-"}</span>
                  </div>
                  <div>
                    Sumber:{" "}
                    <span className="text-carbon-ink">{lead.sumber}</span>
                  </div>
                  <div>
                    PIC:{" "}
                    <span className="text-carbon-ink">{lead.marketingName}</span>
                  </div>
                  <div>
                    Masuk:{" "}
                    <span className="text-carbon-ink">
                      {lead.createdAtFormatted}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-mist/60 text-right">
                  <Link
                    href={`/director/lead/${lead.id}`}
                    className="inline-flex items-center gap-1 text-deep-teal font-medium"
                  >
                    Buka Detail <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (metricType === "diBank") {
      const filtered = data.diBank.items.filter(
        (item) =>
          item.customerNama.toLowerCase().includes(q) ||
          item.unitBlok.toLowerCase().includes(q) ||
          item.bankNama.toLowerCase().includes(q) ||
          item.picName.toLowerCase().includes(q)
      );

      if (filtered.length === 0) {
        return (
          <div className="py-12 text-center text-slate text-sm">
            Tidak ada transaksi pengajuan bank pada periode ini.
          </div>
        );
      }

      return (
        <div className="space-y-2">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto border border-mist rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-bone border-b border-mist text-slate font-semibold">
                <tr>
                  <th className="px-4 py-3">Konsumen</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Bank Pengajuan</th>
                  <th className="px-4 py-3">Status Bank</th>
                  <th className="px-4 py-3">Tgl Pengajuan</th>
                  <th className="px-4 py-3">PIC Marketing</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist">
                {filtered.map((item) => (
                  <tr key={item.transaksiId} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium text-carbon-ink">
                      {item.customerNama}
                    </td>
                    <td className="px-4 py-3 font-semibold text-deep-teal">
                      Blok {item.unitBlok}
                      {item.unitNomor ? ` No. ${item.unitNomor}` : ""}
                    </td>
                    <td className="px-4 py-3 font-medium text-carbon-ink">
                      {item.bankNama}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                        {item.statusPengajuan}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate">
                      {item.tanggalAjukanFormatted}
                    </td>
                    <td className="px-4 py-3 text-slate">{item.picName}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/director/transaksi/${item.transaksiId}`}
                        className="inline-flex items-center gap-1 text-deep-teal hover:underline font-medium"
                      >
                        Detail <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((item) => (
              <div
                key={item.transaksiId}
                className="bg-white border border-mist p-3.5 rounded-xl shadow-xs space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-carbon-ink text-sm">
                    {item.customerNama}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                    {item.statusPengajuan}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-slate">
                  <div>
                    Unit:{" "}
                    <span className="text-carbon-ink font-medium">
                      Blok {item.unitBlok}
                    </span>
                  </div>
                  <div>
                    Bank:{" "}
                    <span className="text-carbon-ink font-medium">
                      {item.bankNama}
                    </span>
                  </div>
                  <div>
                    PIC:{" "}
                    <span className="text-carbon-ink">{item.picName}</span>
                  </div>
                  <div>
                    Tgl Ajukan:{" "}
                    <span className="text-carbon-ink">
                      {item.tanggalAjukanFormatted}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-mist/60 text-right">
                  <Link
                    href={`/director/transaksi/${item.transaksiId}`}
                    className="inline-flex items-center gap-1 text-deep-teal font-medium"
                  >
                    Buka Transaksi <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (metricType === "sp3k") {
      const filtered = data.sp3k.items.filter(
        (item) =>
          item.customerNama.toLowerCase().includes(q) ||
          item.unitBlok.toLowerCase().includes(q) ||
          item.bankNama.toLowerCase().includes(q) ||
          item.picName.toLowerCase().includes(q)
      );

      if (filtered.length === 0) {
        return (
          <div className="py-12 text-center text-slate text-sm">
            Tidak ada transaksi mencapai SP3K pada periode ini.
          </div>
        );
      }

      return (
        <div className="space-y-2">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto border border-mist rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-bone border-b border-mist text-slate font-semibold">
                <tr>
                  <th className="px-4 py-3">Konsumen</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Bank Penyetuju</th>
                  <th className="px-4 py-3">Tgl Capai SP3K</th>
                  <th className="px-4 py-3">PIC Marketing</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist">
                {filtered.map((item) => (
                  <tr key={item.transaksiId} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium text-carbon-ink">
                      {item.customerNama}
                    </td>
                    <td className="px-4 py-3 font-semibold text-deep-teal">
                      Blok {item.unitBlok}
                      {item.unitNomor ? ` No. ${item.unitNomor}` : ""}
                    </td>
                    <td className="px-4 py-3 font-medium text-carbon-ink">
                      {item.bankNama}
                    </td>
                    <td className="px-4 py-3 text-emerald-700 font-semibold">
                      {item.tanggalPencapaianFormatted}
                    </td>
                    <td className="px-4 py-3 text-slate">{item.picName}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/director/transaksi/${item.transaksiId}`}
                        className="inline-flex items-center gap-1 text-deep-teal hover:underline font-medium"
                      >
                        Detail <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((item) => (
              <div
                key={item.transaksiId}
                className="bg-white border border-mist p-3.5 rounded-xl shadow-xs space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-carbon-ink text-sm">
                    {item.customerNama}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    SP3K
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-slate">
                  <div>
                    Unit:{" "}
                    <span className="text-carbon-ink font-medium">
                      Blok {item.unitBlok}
                    </span>
                  </div>
                  <div>
                    Bank:{" "}
                    <span className="text-carbon-ink font-medium">
                      {item.bankNama}
                    </span>
                  </div>
                  <div>
                    PIC:{" "}
                    <span className="text-carbon-ink">{item.picName}</span>
                  </div>
                  <div>
                    Tgl SP3K:{" "}
                    <span className="text-emerald-700 font-semibold">
                      {item.tanggalPencapaianFormatted}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-mist/60 text-right">
                  <Link
                    href={`/director/transaksi/${item.transaksiId}`}
                    className="inline-flex items-center gap-1 text-deep-teal font-medium"
                  >
                    Buka Transaksi <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (metricType === "akad") {
      const filtered = data.akad.items
        .filter((item) => {
          if (subFilter === "rencana") return item.isRencanaInPeriod;
          if (subFilter === "aktual") return item.isAktualInPeriod;
          return true;
        })
        .filter(
          (item) =>
            item.customerNama.toLowerCase().includes(q) ||
            item.unitBlok.toLowerCase().includes(q) ||
            item.picName.toLowerCase().includes(q)
        );

      if (filtered.length === 0) {
        return (
          <div className="py-12 text-center text-slate text-sm">
            Tidak ada transaksi akad pada subfilter ini.
          </div>
        );
      }

      return (
        <div className="space-y-3">
          {/* Subfilter Pills */}
          <div className="flex items-center gap-2 border-b border-mist pb-3">
            <button
              type="button"
              onClick={() => setSubFilter("semua")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                subFilter === "semua"
                  ? "bg-carbon-ink text-white"
                  : "bg-bone text-slate hover:text-carbon-ink"
              )}
            >
              Semua Unik ({data.akad.totalUnik})
            </button>
            <button
              type="button"
              onClick={() => setSubFilter("rencana")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                subFilter === "rencana"
                  ? "bg-blue-600 text-white"
                  : "bg-bone text-slate hover:text-carbon-ink"
              )}
            >
              Rencana ({data.akad.rencanaCount})
            </button>
            <button
              type="button"
              onClick={() => setSubFilter("aktual")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                subFilter === "aktual"
                  ? "bg-emerald-600 text-white"
                  : "bg-bone text-slate hover:text-carbon-ink"
              )}
            >
              Aktual Terlaksana ({data.akad.aktualCount})
            </button>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto border border-mist rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-bone border-b border-mist text-slate font-semibold">
                <tr>
                  <th className="px-4 py-3">Konsumen</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Rencana Akad</th>
                  <th className="px-4 py-3">Aktual Akad</th>
                  <th className="px-4 py-3">Status Transaksi</th>
                  <th className="px-4 py-3">PIC Marketing</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist">
                {filtered.map((item) => (
                  <tr key={item.transaksiId} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium text-carbon-ink">
                      {item.customerNama}
                    </td>
                    <td className="px-4 py-3 font-semibold text-deep-teal">
                      Blok {item.unitBlok}
                    </td>
                    <td className="px-4 py-3 text-slate">
                      {item.rencanaAkadAtFormatted}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {item.tglAkadFormatted !== "-" ? (
                        <span className="text-emerald-700 font-semibold">
                          {item.tglAkadFormatted}
                        </span>
                      ) : (
                        <span className="text-slate italic">Belum terlaksana</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-bone text-slate border border-mist">
                        {item.tahapDetail}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate">{item.picName}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/director/transaksi/${item.transaksiId}`}
                        className="inline-flex items-center gap-1 text-deep-teal hover:underline font-medium"
                      >
                        Detail <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((item) => (
              <div
                key={item.transaksiId}
                className="bg-white border border-mist p-3.5 rounded-xl shadow-xs space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-carbon-ink text-sm">
                    {item.customerNama}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-bone text-slate border border-mist">
                    {item.tahapDetail}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-slate">
                  <div>
                    Unit:{" "}
                    <span className="text-carbon-ink font-medium">
                      Blok {item.unitBlok}
                    </span>
                  </div>
                  <div>
                    PIC:{" "}
                    <span className="text-carbon-ink">{item.picName}</span>
                  </div>
                  <div>
                    Rencana:{" "}
                    <span className="text-carbon-ink">
                      {item.rencanaAkadAtFormatted}
                    </span>
                  </div>
                  <div>
                    Aktual:{" "}
                    <span className="font-medium text-emerald-700">
                      {item.tglAkadFormatted}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-mist/60 text-right">
                  <Link
                    href={`/director/transaksi/${item.transaksiId}`}
                    className="inline-flex items-center gap-1 text-deep-teal font-medium"
                  >
                    Buka Transaksi <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (metricType === "bast") {
      const filtered = data.bast.items
        .filter((item) => {
          if (subFilter === "rencana") return item.isRencanaInPeriod;
          if (subFilter === "aktual") return item.isAktualInPeriod;
          return true;
        })
        .filter(
          (item) =>
            item.customerNama.toLowerCase().includes(q) ||
            item.unitBlok.toLowerCase().includes(q) ||
            item.picName.toLowerCase().includes(q)
        );

      if (filtered.length === 0) {
        return (
          <div className="py-12 text-center text-slate text-sm">
            Tidak ada transaksi BAST pada subfilter ini.
          </div>
        );
      }

      return (
        <div className="space-y-3">
          {/* Subfilter Pills */}
          <div className="flex items-center gap-2 border-b border-mist pb-3">
            <button
              type="button"
              onClick={() => setSubFilter("semua")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                subFilter === "semua"
                  ? "bg-carbon-ink text-white"
                  : "bg-bone text-slate hover:text-carbon-ink"
              )}
            >
              Semua Unik ({data.bast.totalUnik})
            </button>
            <button
              type="button"
              onClick={() => setSubFilter("rencana")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                subFilter === "rencana"
                  ? "bg-blue-600 text-white"
                  : "bg-bone text-slate hover:text-carbon-ink"
              )}
            >
              Rencana ({data.bast.rencanaCount})
            </button>
            <button
              type="button"
              onClick={() => setSubFilter("aktual")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                subFilter === "aktual"
                  ? "bg-emerald-600 text-white"
                  : "bg-bone text-slate hover:text-carbon-ink"
              )}
            >
              Aktual Terlaksana ({data.bast.aktualCount})
            </button>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto border border-mist rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-bone border-b border-mist text-slate font-semibold">
                <tr>
                  <th className="px-4 py-3">Konsumen</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Rencana BAST</th>
                  <th className="px-4 py-3">Aktual BAST</th>
                  <th className="px-4 py-3">Status Transaksi</th>
                  <th className="px-4 py-3">PIC Marketing</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist">
                {filtered.map((item) => (
                  <tr key={item.transaksiId} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium text-carbon-ink">
                      {item.customerNama}
                    </td>
                    <td className="px-4 py-3 font-semibold text-deep-teal">
                      Blok {item.unitBlok}
                    </td>
                    <td className="px-4 py-3 text-slate">
                      {item.rencanaBastAtFormatted}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {item.tglBastFormatted !== "-" ? (
                        <span className="text-emerald-700 font-semibold">
                          {item.tglBastFormatted}
                        </span>
                      ) : (
                        <span className="text-slate italic">Belum terlaksana</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-bone text-slate border border-mist">
                        {item.tahapDetail}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate">{item.picName}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/director/transaksi/${item.transaksiId}`}
                        className="inline-flex items-center gap-1 text-deep-teal hover:underline font-medium"
                      >
                        Detail <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((item) => (
              <div
                key={item.transaksiId}
                className="bg-white border border-mist p-3.5 rounded-xl shadow-xs space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-carbon-ink text-sm">
                    {item.customerNama}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-bone text-slate border border-mist">
                    {item.tahapDetail}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-slate">
                  <div>
                    Unit:{" "}
                    <span className="text-carbon-ink font-medium">
                      Blok {item.unitBlok}
                    </span>
                  </div>
                  <div>
                    PIC:{" "}
                    <span className="text-carbon-ink">{item.picName}</span>
                  </div>
                  <div>
                    Rencana:{" "}
                    <span className="text-carbon-ink">
                      {item.rencanaBastAtFormatted}
                    </span>
                  </div>
                  <div>
                    Aktual:{" "}
                    <span className="font-medium text-emerald-700">
                      {item.tglBastFormatted}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-mist/60 text-right">
                  <Link
                    href={`/director/transaksi/${item.transaksiId}`}
                    className="inline-flex items-center gap-1 text-deep-teal font-medium"
                  >
                    Buka Transaksi <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-5 sm:p-6 overflow-hidden bg-white rounded-2xl">
        <DialogHeader className="space-y-1 pb-3 border-b border-mist shrink-0">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-deep-teal" />
            <DialogTitle className="text-lg sm:text-xl font-bold text-carbon-ink">
              {getMetricTitle()}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs sm:text-sm text-slate">
            {getMetricDescription()}
          </DialogDescription>
        </DialogHeader>

        {/* Search input */}
        <div className="pt-3 pb-1 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, unit, PIC, atau kata kunci..."
              className="w-full pl-9 pr-4 py-2 text-xs border border-mist rounded-xl bg-bone/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal transition-all"
            />
          </div>
        </div>

        {/* Scrollable Items Container */}
        <div className="flex-1 overflow-y-auto py-2 pr-1">{renderContent()}</div>
      </DialogContent>
    </Dialog>
  );
}

