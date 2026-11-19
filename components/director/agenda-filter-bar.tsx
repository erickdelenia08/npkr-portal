"use client";

import React from "react";
import { Search, RotateCcw } from "lucide-react";

interface AgendaFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedPic: string;
  onPicChange: (value: string) => void;
  selectedStatus: string;
  onStatusChange: (value: string) => void;
  startDate: string;
  onStartDateChange: (value: string) => void;
  endDate: string;
  onEndDateChange: (value: string) => void;
  onReset: () => void;
  picOptions: Array<{ id: number; nama: string }>;
  isFiltered: boolean;
}

export function AgendaFilterBar({
  searchQuery,
  onSearchChange,
  selectedPic,
  onPicChange,
  selectedStatus,
  onStatusChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  onReset,
  picOptions,
  isFiltered,
}: AgendaFilterBarProps) {
  return (
    <div className="bg-white border border-mist p-3.5 sm:p-4 rounded-xl sm:rounded-2xl shadow-subtle space-y-2.5 sm:space-y-3">
      {/* Search Input */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 md:w-4 md:h-4 text-slate absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Cari nama konsumen, pemohon, blok unit, atau lokasi..."
          className="w-full pl-9 pr-3 py-1.5 sm:py-2 text-[11px] md:text-xs border border-mist rounded-xl bg-bone/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal transition-all"
        />
      </div>

      {/* Filter Selects & Date Range */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] md:text-xs">
        {/* Filter PIC */}
        <div>
          <label className="text-[10px] md:text-[11px] uppercase font-bold text-slate block mb-1">
            PIC Marketing
          </label>
          <select
            value={selectedPic}
            onChange={(e) => onPicChange(e.target.value)}
            className="w-full py-1.5 px-2.5 sm:px-3 border border-mist rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal text-[11px] md:text-xs"
          >
            <option value="ALL">Semua Marketing</option>
            {picOptions.map((pic) => (
              <option key={pic.id} value={String(pic.id)}>
                {pic.nama}
              </option>
            ))}
          </select>
        </div>

        {/* Filter Status Agenda */}
        <div>
          <label className="text-[10px] md:text-[11px] uppercase font-bold text-slate block mb-1">
            Status Agenda
          </label>
          <select
            value={selectedStatus}
            onChange={(e) => onStatusChange(e.target.value)}
            className="w-full py-1.5 px-2.5 sm:px-3 border border-mist rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal text-[11px] md:text-xs"
          >
            <option value="ALL">Semua Status</option>
            <option value="AKAN_DATANG">Akan Datang</option>
            <option value="TERLAMBAT">Terlambat</option>
            <option value="TERLAKSANA">Terlaksana</option>
          </select>
        </div>

        {/* Filter Dari Tanggal */}
        <div>
          <label className="text-[10px] md:text-[11px] uppercase font-bold text-slate block mb-1">
            Dari Tanggal
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            className="w-full py-1.5 px-2.5 sm:px-3 border border-mist rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal text-[11px] md:text-xs"
          />
        </div>

        {/* Filter Sampai Tanggal */}
        <div>
          <label className="text-[10px] md:text-[11px] uppercase font-bold text-slate block mb-1">
            Sampai Tanggal
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="w-full py-1.5 px-2.5 sm:px-3 border border-mist rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-prism-teal text-[11px] md:text-xs"
          />
        </div>
      </div>

      {/* Reset Filter Button */}
      {isFiltered && (
        <div className="pt-2 flex justify-end border-t border-mist/60">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 text-[11px] md:text-xs text-rose-600 hover:text-rose-700 font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Seluruh Filter</span>
          </button>
        </div>
      )}
    </div>
  );
}
