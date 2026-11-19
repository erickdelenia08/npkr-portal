"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, Calendar, AlertCircle } from "lucide-react";
import { DirectorAgendaSummaryItem } from "@/actions/director.action";
import { cn } from "@/lib/utils";

interface UpcomingAgendaCardProps {
  title: string;
  description: string;
  agendaType: "AKAD" | "BAST";
  items: DirectorAgendaSummaryItem[];
  fullAgendaHref: string;
}

export function UpcomingAgendaCard({
  title,
  description,
  agendaType,
  items,
  fullAgendaHref,
}: UpcomingAgendaCardProps) {
  return (
    <div className="bg-white border border-mist p-3.5 sm:p-5 rounded-xl sm:rounded-2xl shadow-subtle flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-2.5 sm:pb-3 border-b border-mist/80">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-carbon-ink tracking-tight flex items-center gap-1.5 sm:gap-2">
              <Calendar
                className={cn(
                  "w-3.5 h-3.5 sm:w-4 sm:h-4",
                  agendaType === "AKAD" ? "text-blue-600" : "text-purple-600"
                )}
              />
              {title}
            </h3>
            <p className="text-[11px] md:text-xs text-slate mt-0.5">{description}</p>
          </div>
          <span
            className={cn(
              "px-2 py-0.5 rounded text-[10px] md:text-[11px] font-bold border shrink-0",
              agendaType === "AKAD"
                ? "bg-blue-50 text-blue-700 border-blue-200"
                : "bg-purple-50 text-purple-700 border-purple-200"
            )}
          >
            {items.length} Agenda
          </span>
        </div>

        {/* Agenda List */}
        <div className="divide-y divide-mist/60 mt-1 sm:mt-2">
          {items.length === 0 ? (
            <div className="py-6 sm:py-8 text-center text-[11px] md:text-xs text-slate">
              Tidak ada agenda {agendaType === "AKAD" ? "akad" : "BAST"} mendatang yang belum terlaksana.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.jenis}-${item.transaksiId}`}
                className="py-2.5 sm:py-3 flex items-start justify-between gap-2.5 text-[11px] md:text-xs"
              >
                <div className="space-y-0.5 sm:space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                    <span className="font-semibold text-carbon-ink truncate text-xs md:text-sm">
                      {item.customerNama}
                    </span>
                    <span className="px-1.5 py-0.2 rounded font-semibold bg-bone text-deep-teal border border-mist text-[10px] md:text-[11px]">
                      Blok {item.unitBlok}
                    </span>
                    {item.isTerlambat && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] md:text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                        <AlertCircle className="w-2.5 h-2.5" /> Terlambat
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3 text-slate text-[10px] md:text-[11px]">
                    <span>
                      Rencana:{" "}
                      <strong className="text-carbon-ink font-medium">
                        {item.tanggalRencanaFormatted}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>PIC: {item.picName}</span>
                  </div>
                </div>

                <Link
                  href={`/director/transaksi/${item.transaksiId}`}
                  className="shrink-0 p-1 rounded-lg text-slate hover:text-deep-teal hover:bg-bone transition-colors"
                  aria-label={`Lihat transaksi ${item.customerNama}`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </Link>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Footer Link to Full Agenda */}
      <div className="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-mist/80">
        <Link
          href={fullAgendaHref}
          className="inline-flex items-center gap-1.5 text-[11px] md:text-xs font-semibold text-deep-teal hover:underline group"
        >
          <span>Lihat agenda {agendaType === "AKAD" ? "akad" : "BAST"} lengkap</span>
          <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      </div>
    </div>
  );
}
