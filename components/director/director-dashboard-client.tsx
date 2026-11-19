"use client";

import React, { useState } from "react";
import {
  Users,
  Building2,
  FileCheck2,
  Award,
  KeyRound,
} from "lucide-react";
import { DirectorDashboardData } from "@/actions/director.action";
import { MonthPicker } from "@/components/manager/month-picker";
import { DirectorKpiCard } from "./director-kpi-card";
import {
  MetricDrilldownDialog,
  MetricType,
} from "./metric-drilldown-dialog";
import { UpcomingAgendaCard } from "./upcoming-agenda-card";

interface DirectorDashboardClientProps {
  data: DirectorDashboardData;
}

export function DirectorDashboardClient({ data }: DirectorDashboardClientProps) {
  const [selectedMetric, setSelectedMetric] = useState<MetricType | null>(null);

  const { metrics, upcomingAgendas, bulanLabel, currentMonthKey } = data;

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 space-y-6 sm:space-y-8 max-w-7xl mx-auto">
      {/* ─── Page Header ─── */}
      <div className="bg-white p-4 sm:p-5 md:p-6 rounded-xl sm:rounded-2xl border border-mist shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-2xl font-bold text-carbon-ink tracking-tight">
              Dashboard Direksi
            </h1>
            <span className="px-2 py-0.5 rounded-md text-[10px] md:text-[11px] font-bold bg-teal-50 text-deep-teal border border-teal-200 whitespace-nowrap">
              Periode {bulanLabel}
            </span>
          </div>
          <p className="text-[11px] md:text-xs text-slate leading-relaxed">
            Ringkasan performa bisnis eksekutif: perolehan prospek baru, proses perbankan, realisasi SP3K, serta jadwal dan capaian Akad &amp; BAST.
          </p>
        </div>

        {/* Filter Bulan dan Tahun */}
        <div className="w-full sm:w-auto shrink-0">
          <MonthPicker currentMonth={currentMonthKey} />
        </div>
      </div>

      {/* ─── 5 Metrik Utama (Interactive KPI Cards - Compact 2-col on Mobile) ─── */}
      <div className="space-y-2.5 sm:space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-bold text-carbon-ink uppercase tracking-wider">
            Indikator Utama Penjualan &amp; Operasional
          </h2>
          <span className="text-[10px] md:text-xs text-slate">
            Klik kartu untuk rincian
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-4">
          {/* 1. Lead Masuk */}
          <DirectorKpiCard
            title="Lead Masuk"
            value={metrics.leadMasuk.total}
            subtitle="Calon konsumen baru"
            icon={Users}
            accentColor="teal"
            onClick={() => setSelectedMetric("leadMasuk")}
          />

          {/* 2. Di Bank */}
          <DirectorKpiCard
            title="Di Bank"
            value={metrics.diBank.totalUnik}
            subtitle="Transaksi masuk ke bank"
            icon={Building2}
            accentColor="blue"
            onClick={() => setSelectedMetric("diBank")}
          />

          {/* 3. SP3K */}
          <DirectorKpiCard
            title="SP3K"
            value={metrics.sp3k.totalUnik}
            subtitle="Persetujuan KPR bank"
            icon={FileCheck2}
            accentColor="emerald"
            onClick={() => setSelectedMetric("sp3k")}
          />

          {/* 4. Akad */}
          <DirectorKpiCard
            title="Akad"
            value={metrics.akad.totalUnik}
            subtitle="Transaksi akad bulan ini"
            icon={Award}
            accentColor="purple"
            breakdown={{
              rencana: metrics.akad.rencanaCount,
              aktual: metrics.akad.aktualCount,
            }}
            onClick={() => setSelectedMetric("akad")}
          />

          {/* 5. BAST (Spans 2 cols on mobile) */}
          <DirectorKpiCard
            title="BAST"
            value={metrics.bast.totalUnik}
            subtitle="Serah terima unit"
            icon={KeyRound}
            accentColor="amber"
            className="col-span-2 sm:col-span-1"
            breakdown={{
              rencana: metrics.bast.rencanaCount,
              aktual: metrics.bast.aktualCount,
            }}
            onClick={() => setSelectedMetric("bast")}
          />
        </div>
      </div>

      {/* ─── Ringkasan Agenda Terdekat ─── */}
      <div className="space-y-2.5 sm:space-y-3">
        <h2 className="text-xs sm:text-sm font-bold text-carbon-ink uppercase tracking-wider">
          Agenda Milestone Terdekat
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {/* Agenda Akad Terdekat */}
          <UpcomingAgendaCard
            title="Agenda Akad Terdekat"
            description="Jadwal rencana akad kredit / notaris yang akan datang"
            agendaType="AKAD"
            items={upcomingAgendas.akad}
            fullAgendaHref="/director/agenda?tab=akad"
          />

          {/* Agenda BAST Terdekat */}
          <UpcomingAgendaCard
            title="Agenda BAST Terdekat"
            description="Jadwal rencana serah terima unit yang akan datang"
            agendaType="BAST"
            items={upcomingAgendas.bast}
            fullAgendaHref="/director/agenda?tab=bast"
          />
        </div>
      </div>

      {/* ─── Interactive Drilldown Modal ─── */}
      {selectedMetric && (
        <MetricDrilldownDialog
          isOpen={!!selectedMetric}
          metricType={selectedMetric}
          bulanLabel={bulanLabel}
          data={metrics}
          onClose={() => setSelectedMetric(null)}
        />
      )}
    </div>
  );
}
