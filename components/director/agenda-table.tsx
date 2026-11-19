"use client";

import React from "react";
import Link from "next/link";
import { MapPin, User, Building, ExternalLink } from "lucide-react";
import { DirectorAgendaItem } from "@/actions/director.action";
import { AgendaStatusBadge } from "./agenda-status-badge";

interface AgendaTableProps {
  items: DirectorAgendaItem[];
  emptyMessage?: string;
}

export function AgendaTable({
  items,
  emptyMessage = "Tidak ada agenda yang ditemukan.",
}: AgendaTableProps) {
  if (items.length === 0) {
    return (
      <div className="bg-white border border-mist rounded-xl sm:rounded-2xl p-8 sm:p-12 text-center text-slate">
        <p className="text-[11px] md:text-xs">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* ─── Desktop Table View (md: and up) ─── */}
      <div className="hidden md:block overflow-x-auto bg-white border border-mist rounded-2xl shadow-subtle">
        <table className="w-full text-left">
          <thead className="bg-bone border-b border-mist text-slate font-semibold text-[10px] md:text-[11px] uppercase tracking-wider">
            <tr>
              <th className="px-5 py-3.5">Konsumen &amp; Pemohon</th>
              <th className="px-5 py-3.5">Unit</th>
              <th className="px-5 py-3.5">Tgl Rencana</th>
              <th className="px-5 py-3.5">Tgl Aktual</th>
              <th className="px-5 py-3.5">PIC Marketing</th>
              <th className="px-5 py-3.5">Lokasi</th>
              <th className="px-5 py-3.5">Status Agenda</th>
              <th className="px-5 py-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mist text-[11px] md:text-xs">
            {items.map((item) => (
              <tr
                key={`${item.jenis}-${item.transaksiId}`}
                className="hover:bg-slate-50/60 transition-colors"
              >
                {/* 1. Konsumen & Pemohon */}
                <td className="px-5 py-3.5">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-carbon-ink text-xs md:text-sm">
                      {item.namaPembeli}
                    </div>
                    {item.isPemohonBerbeda && item.namaPemohon && (
                      <div className="inline-flex items-center gap-1 text-[10px] md:text-[11px] text-deep-teal font-medium bg-teal-50/80 px-2 py-0.5 rounded border border-teal-200">
                        <User className="w-3 h-3 shrink-0" />
                        <span>Pemohon KPR: {item.namaPemohon}</span>
                      </div>
                    )}
                  </div>
                </td>

                {/* 2. Unit */}
                <td className="px-5 py-3.5">
                  <div className="space-y-0.5">
                    <span className="font-bold text-deep-teal text-xs md:text-sm">
                      Blok {item.unitBlok}
                      {item.unitNomor ? ` No. ${item.unitNomor}` : ""}
                    </span>
                    {item.tipeUnitNama && (
                      <div className="text-[10px] md:text-[11px] text-slate">
                        Tipe {item.tipeUnitNama}
                      </div>
                    )}
                  </div>
                </td>

                {/* 3. Tgl Rencana */}
                <td className="px-5 py-3.5 text-slate font-medium">
                  {item.tanggalRencanaFormatted || "-"}
                </td>

                {/* 4. Tgl Aktual */}
                <td className="px-5 py-3.5">
                  {item.tanggalAktualFormatted ? (
                    <span className="font-semibold text-emerald-700">
                      {item.tanggalAktualFormatted}
                    </span>
                  ) : (
                    <span className="text-slate italic">Belum terlaksana</span>
                  )}
                </td>

                {/* 5. PIC Marketing */}
                <td className="px-5 py-3.5 text-slate font-medium">
                  {item.picNama}
                </td>

                {/* 6. Lokasi */}
                <td className="px-5 py-3.5 text-slate">
                  <div className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-fog shrink-0" />
                    <span className="line-clamp-1">{item.lokasi || "-"}</span>
                  </div>
                </td>

                {/* 7. Status Agenda */}
                <td className="px-5 py-3.5">
                  <AgendaStatusBadge status={item.statusAgenda} />
                </td>

                {/* 8. Aksi */}
                <td className="px-5 py-3.5 text-right">
                  <Link
                    href={`/director/transaksi/${item.transaksiId}`}
                    className="inline-flex items-center gap-1 text-[11px] md:text-xs font-semibold text-deep-teal hover:underline"
                  >
                    <span>Detail</span>
                    <ExternalLink className="w-3 h-3 md:w-3.5 md:h-3.5" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ─── Mobile Card View (< md) ─── */}
      <div className="md:hidden space-y-2.5">
        {items.map((item) => (
          <div
            key={`${item.jenis}-${item.transaksiId}`}
            className="bg-white border border-mist p-3.5 rounded-xl shadow-subtle space-y-2.5 text-[11px]"
          >
            {/* Header: Konsumen + Unit + Status Badge */}
            <div className="flex items-start justify-between gap-2 border-b border-mist/80 pb-2">
              <div className="space-y-0.5 min-w-0">
                <div className="font-bold text-carbon-ink text-xs truncate">
                  {item.namaPembeli}
                </div>
                <div className="flex items-center gap-1.5 text-deep-teal font-semibold">
                  <Building className="w-3 h-3 shrink-0" />
                  <span>
                    Blok {item.unitBlok}
                    {item.unitNomor ? ` No. ${item.unitNomor}` : ""}
                  </span>
                  {item.tipeUnitNama && (
                    <span className="text-slate font-normal text-[10px]">
                      • {item.tipeUnitNama}
                    </span>
                  )}
                </div>
              </div>
              <AgendaStatusBadge status={item.statusAgenda} />
            </div>

            {/* Pemohon KPR jika berbeda */}
            {item.isPemohonBerbeda && item.namaPemohon && (
              <div className="inline-flex items-center gap-1 text-[10px] text-deep-teal font-medium bg-teal-50/80 px-2 py-0.5 rounded border border-teal-200 w-full">
                <User className="w-3 h-3 shrink-0" />
                <span>Pemohon KPR: {item.namaPemohon}</span>
              </div>
            )}

            {/* Grid Detail Tanggal, PIC & Lokasi */}
            <div className="grid grid-cols-2 gap-2 text-slate pt-0.5">
              <div>
                <span className="text-[9px] uppercase font-bold text-fog tracking-wider block">
                  Rencana
                </span>
                <span className="font-medium text-carbon-ink">
                  {item.tanggalRencanaFormatted || "-"}
                </span>
              </div>

              <div>
                <span className="text-[9px] uppercase font-bold text-fog tracking-wider block">
                  Aktual
                </span>
                {item.tanggalAktualFormatted ? (
                  <span className="font-bold text-emerald-700">
                    {item.tanggalAktualFormatted}
                  </span>
                ) : (
                  <span className="italic text-slate">Belum</span>
                )}
              </div>

              <div>
                <span className="text-[9px] uppercase font-bold text-fog tracking-wider block">
                  PIC Marketing
                </span>
                <span className="font-medium text-carbon-ink">
                  {item.picNama}
                </span>
              </div>

              <div>
                <span className="text-[9px] uppercase font-bold text-fog tracking-wider block">
                  Lokasi
                </span>
                <span className="font-medium text-carbon-ink line-clamp-1">
                  {item.lokasi || "-"}
                </span>
              </div>
            </div>

            {/* Footer: Detail link */}
            <div className="pt-2 border-t border-mist/80 flex items-center justify-between text-deep-teal font-semibold text-[11px]">
              <span className="text-[10px] text-slate font-normal">
                Metode: {item.metodeBayar}
              </span>
              <Link
                href={`/director/transaksi/${item.transaksiId}`}
                className="inline-flex items-center gap-1 hover:underline"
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
