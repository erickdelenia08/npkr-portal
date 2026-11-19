"use client";

import React from "react";
import { JourneyTreeMap, FlowNodeStatus } from "@/lib/journey/types";
import {
  CheckCircle2,
  Circle,
  Clock,
  XCircle,
  Star,
  Building2,
  FileText,
  CreditCard,
  FileSignature,
  KeyRound,
  Home,
  ArrowRight,
  Landmark,
} from "lucide-react";

interface JourneyFlowTreeViewProps {
  treeMap: JourneyTreeMap;
}

/* ───────────────────────── status styling ───────────────────────── */

interface StatusStyle {
  label: string;
  pill: string;
  node: string;
  card: string;
  line: string;
  icon: React.ReactNode;
}

const STATUS_STYLES: Record<string, StatusStyle> = {
  COMPLETED: {
    label: "Selesai",
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
    node: "bg-emerald-600 border-emerald-600 text-white",
    card: "border-mist bg-white",
    line: "bg-emerald-300",
    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />,
  },
  IN_PROGRESS: {
    label: "Berjalan",
    pill: "bg-teal-50 text-teal-800 border-teal-200",
    node: "bg-teal-600 border-teal-600 text-white ring-4 ring-teal-100",
    card: "border-teal-300 bg-teal-50/30 shadow-xs",
    line: "bg-mist",
    icon: <Clock className="w-3.5 h-3.5 text-teal-600" />,
  },
  FAILED: {
    label: "Gagal",
    pill: "bg-rose-50 text-rose-800 border-rose-200",
    node: "bg-rose-500 border-rose-500 text-white",
    card: "border-rose-200 bg-rose-50/30",
    line: "bg-mist",
    icon: <XCircle className="w-3.5 h-3.5 text-rose-600" />,
  },
  NOT_STARTED: {
    label: "Belum mulai",
    pill: "bg-bone text-slate border-mist",
    node: "bg-white border-mist text-fog",
    card: "border-mist bg-white",
    line: "bg-mist",
    icon: <Circle className="w-3.5 h-3.5 text-fog" />,
  },
};

function styleFor(status: FlowNodeStatus | string | undefined): StatusStyle {
  if (status === "REJECTED" || status === "CANCELLED") return STATUS_STYLES.FAILED;
  return STATUS_STYLES[status ?? "NOT_STARTED"] ?? STATUS_STYLES.NOT_STARTED;
}

/* ───────────────────────── building blocks ───────────────────────── */

function StatusPill({ status }: { status: FlowNodeStatus | string | undefined }) {
  const s = styleFor(status);
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${s.pill}`}
    >
      {s.icon}
      {s.label}
    </span>
  );
}

function Fact({
  label,
  value,
  wide,
  valueClassName = "text-carbon-ink",
}: {
  label: string;
  value: React.ReactNode;
  wide?: boolean;
  valueClassName?: string;
}) {
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <dt className="text-[11px] text-slate">{label}</dt>
      <dd className={`mt-0.5 text-sm font-semibold break-words ${valueClassName}`}>{value}</dd>
    </div>
  );
}

/** Satu langkah di stepper: node bulat + rel vertikal + kartu */
function Step({
  status,
  icon,
  title,
  subtitle,
  last = false,
  children,
}: {
  status: FlowNodeStatus | string | undefined;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  last?: boolean;
  children?: React.ReactNode;
}) {
  const s = styleFor(status);
  const isRunning = status === "IN_PROGRESS";

  return (
    <li className="relative flex gap-3">
      {/* Rail */}
      <div className="flex flex-col items-center shrink-0">
        <span
          className={`relative z-10 flex size-9 items-center justify-center rounded-full border-2 ${s.node}`}
        >
          {isRunning && (
            <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-30" />
          )}
          <span className="relative">{icon}</span>
        </span>
        {!last && <span className={`w-0.5 flex-1 my-1 rounded-full ${s.line}`} />}
      </div>

      {/* Konten */}
      <div className={`min-w-0 flex-1 ${last ? "" : "pb-4"}`}>
        <div className={`rounded-xl border p-3.5 ${s.card}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-carbon-ink leading-snug">{title}</h4>
              {subtitle && <p className="text-xs text-slate mt-0.5 leading-snug">{subtitle}</p>}
            </div>
            <StatusPill status={status} />
          </div>
          {children && <div className="mt-3 pt-3 border-t border-mist/70">{children}</div>}
        </div>
      </div>
    </li>
  );
}

/* ───────────────────────── main ───────────────────────── */

export function JourneyFlowTreeView({ treeMap }: JourneyFlowTreeViewProps) {
  // Status tahap KPR diturunkan dari data pengajuan bank
  const allSubmissions = treeMap.applicantPeriods.flatMap((p) => p.bankSubmissions);
  const kprStatus: FlowNodeStatus | string =
    allSubmissions.some((s) => s.isSelectedForAkad || s.status === "SP3K")
      ? "COMPLETED"
      : allSubmissions.length > 0
        ? "IN_PROGRESS"
        : "NOT_STARTED";

  const middleStatus = treeMap.isKpr ? kprStatus : treeMap.paymentNode?.status;

  const stageStatuses = [
    treeMap.itjNode.status,
    treeMap.pemberkasanNode.status,
    middleStatus,
    treeMap.akadNode.status,
    treeMap.bastNode.status,
  ];
  const doneCount = stageStatuses.filter((s) => s === "COMPLETED").length;
  const totalCount = stageStatuses.length;

  return (
    <section className="bg-white p-4 sm:p-6 rounded-xl border border-mist shadow-subtle">
      <div className="max-w-2xl mx-auto">
        {/* Header + progres */}
        <div className="mb-5 space-y-2.5">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-carbon-ink">Alur transaksi</h3>
              <p className="text-xs text-slate mt-0.5">
                {treeMap.isKpr ? "Jalur KPR" : "Jalur cash"} • dari closing ITJ hingga serah terima
              </p>
            </div>
            <p className="text-xs font-semibold text-slate shrink-0 tabular-nums">
              <span className="text-base font-bold text-carbon-ink">{doneCount}</span>/{totalCount} tahap
            </p>
          </div>

          <div
            role="progressbar"
            aria-label="Progres tahapan transaksi"
            aria-valuemin={0}
            aria-valuemax={totalCount}
            aria-valuenow={doneCount}
            className="flex gap-1"
          >
            {stageStatuses.map((st, i) => (
              <span
                key={i}
                className={`h-1.5 flex-1 rounded-full ${st === "COMPLETED"
                  ? "bg-emerald-500"
                  : st === "IN_PROGRESS"
                    ? "bg-teal-400"
                    : st === "REJECTED" || st === "CANCELLED"
                      ? "bg-rose-400"
                      : "bg-mist"
                  }`}
              />
            ))}
          </div>
        </div>

        <ol>
          {/* 1. ITJ */}
          <Step
            status={treeMap.itjNode.status}
            icon={<Home className="w-4 h-4" />}
            title={treeMap.itjNode.title}
          >
            <dl className="grid grid-cols-2 gap-3">
              <Fact label="Tanggal closing" value={treeMap.itjNode.dateFormatted} />
              <Fact label="Unit" value={`Blok ${treeMap.itjNode.unitBlok}`} />
              <Fact label="Konsumen" value={treeMap.itjNode.customerName} wide />
            </dl>
          </Step>

          {/* 2. Pemberkasan */}
          <Step
            status={treeMap.pemberkasanNode.status}
            icon={<FileText className="w-4 h-4" />}
            title={treeMap.pemberkasanNode.title}
          >
            <dl className="grid grid-cols-2 gap-3">
              <Fact label="Durasi" value={treeMap.pemberkasanNode.durationLabel} wide />
            </dl>
          </Step>

          {/* 3. Cash: Pembayaran | KPR: Pengajuan bank */}
          {!treeMap.isKpr ? (
            <Step
              status={treeMap.paymentNode?.status ?? "NOT_STARTED"}
              icon={<CreditCard className="w-4 h-4" />}
              title={treeMap.paymentNode?.title ?? "Pembayaran"}
            >
              <dl className="grid grid-cols-2 gap-3">
                <Fact
                  label="Terbayar"
                  value={`Rp ${(treeMap.paymentNode?.totalPaid ?? 0).toLocaleString("id-ID")}`}
                  valueClassName="font-mono text-emerald-700 tabular-nums"
                />
                <Fact
                  label="Status"
                  value={treeMap.paymentNode?.isPaidOff ? "Lunas" : "Belum lunas"}
                  valueClassName={
                    treeMap.paymentNode?.isPaidOff ? "text-emerald-700" : "text-amber-700"
                  }
                />
              </dl>
            </Step>
          ) : (
            <Step
              status={kprStatus}
              icon={<Landmark className="w-4 h-4" />}
              title="Pengajuan KPR"
              subtitle={`${treeMap.applicantPeriods.length} pemohon • ${allSubmissions.length} pengajuan bank`}
            >
              <div className="space-y-3">
                {treeMap.applicantPeriods.map((period) => (
                  <React.Fragment key={period.applicantId}>
                    {/* Pergantian pemohon */}
                    {period.replacementInfo && (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-amber-900">
                        <p className="text-[11px] font-semibold text-amber-700">Pemohon diganti</p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="line-through opacity-70">
                            {period.replacementInfo.pemohonLamaNama}
                          </span>
                          <ArrowRight className="w-3 h-3 text-amber-500 shrink-0" />
                          <span className="font-bold">{period.replacementInfo.pemohonBaruNama}</span>
                        </p>
                        {period.replacementInfo.alasan && (
                          <p className="mt-1 text-[11px] italic text-amber-800 leading-snug">
                            &quot;{period.replacementInfo.alasan}&quot;
                          </p>
                        )}
                      </div>
                    )}

                    {/* Kartu pemohon */}
                    <div
                      className={`rounded-xl border p-3 ${period.hasSelectedSubmission
                        ? "bg-amber-50/30"
                        : period.isActive
                          ? "border-teal-300 bg-teal-50/20"
                          : "border-mist bg-bone/40"
                        }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`size-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${period.isActive
                              ? "bg-teal-100 text-teal-800"
                              : "bg-zinc-200 text-zinc-600"
                              }`}
                          >
                            {period.applicantName?.charAt(0).toUpperCase() ?? "?"}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-bold truncate ${period.isActive ? "text-carbon-ink" : "text-slate"
                                }`}
                            >
                              {period.applicantName}
                            </p>
                            <p className="text-[11px] text-slate">
                              {period.isPrimary ? "Pemohon utama" : "Pemohon"}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${period.isPredecessor
                            ? "bg-zinc-100 text-zinc-600 border-zinc-200"
                            : "bg-teal-50 text-teal-800 border-teal-200"
                            }`}
                        >
                          {period.isPredecessor ? "Terdahulu" : "Aktif"}
                        </span>
                      </div>

                      {/* Pengajuan bank */}
                      <ul className="mt-3 space-y-2">
                        {period.bankSubmissions.length === 0 ? (
                          <li className="text-xs text-slate text-center italic bg-white/60 py-2 rounded-lg border border-dashed border-mist">
                            Belum ada pengajuan bank
                          </li>
                        ) : (
                          period.bankSubmissions.map((sub) => {
                            const isFailed = sub.status === "DITOLAK" || sub.status === "DIBATALKAN";
                            const isSelected = sub.isSelectedForAkad;
                            const isSp3k = sub.status === "SP3K";

                            // ? "bg-white border-amber-300 ring-1 ring-amber-300"
                            const rowCls = isSelected
                              ? "bg-white"
                              : isFailed
                                ? "bg-rose-50/50 border-rose-100"
                                : isSp3k
                                  ? "bg-emerald-50 border-emerald-200"
                                  : "bg-white border-mist";
                            const chipCls = isSelected
                              ? "bg-amber-100 text-amber-800"
                              : isFailed
                                ? "bg-rose-100 text-rose-800"
                                : isSp3k
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-teal-50 text-teal-800";

                            return (
                              <li
                                key={sub.pengajuanId}
                                className={`flex items-start justify-between gap-2 p-2.5 rounded-lg border ${rowCls}`}
                              >
                                <div className="min-w-0">
                                  <p className="flex items-center gap-1.5">
                                    <Building2
                                      className={`w-3.5 h-3.5 shrink-0 ${isSelected
                                        ? "text-amber-500"
                                        : isFailed
                                          ? "text-rose-400"
                                          : "text-slate"
                                        }`}
                                    />
                                    <span
                                      className={`text-xs font-bold truncate ${isFailed ? "line-through opacity-60 text-slate" : "text-carbon-ink"
                                        }`}
                                    >
                                      {sub.bankName}
                                    </span>
                                    {isSelected && (
                                      <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                                    )}
                                  </p>
                                  <p className="text-[11px] text-slate mt-0.5 pl-5">
                                    {sub.durationLabel || "-"}
                                    {isSelected && (
                                      <span className="text-amber-700 font-semibold"> • Dipilih untuk akad</span>
                                    )}
                                  </p>
                                </div>
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded whitespace-nowrap shrink-0 ${chipCls}`}
                                >
                                  {sub.statusLabel}
                                </span>
                              </li>
                            );
                          })
                        )}
                      </ul>
                    </div>
                  </React.Fragment>
                ))}
              </div>
            </Step>
          )}

          {/* 4. Akad */}
          <Step
            status={treeMap.akadNode.status}
            icon={<FileSignature className="w-4 h-4" />}
            title="Akad & AJB"
          >
            <dl className="grid grid-cols-2 gap-3">
              <Fact label="Rencana" value={treeMap.akadNode.rencanaFormatted || "-"} />
              <Fact
                label="Aktual"
                value={treeMap.akadNode.actualFormatted || "-"}
                valueClassName={
                  treeMap.akadNode.actualFormatted ? "text-emerald-700" : "text-carbon-ink"
                }
              />
            </dl>
          </Step>

          {/* 5. BAST */}
          <Step
            status={treeMap.bastNode.status}
            icon={<KeyRound className="w-4 h-4" />}
            title="Serah terima (BAST)"
            last
          >
            <dl className="grid grid-cols-2 gap-3">
              <Fact label="Rencana" value={treeMap.bastNode.rencanaFormatted || "-"} />
              <Fact
                label="Aktual"
                value={treeMap.bastNode.actualFormatted || "-"}
                valueClassName={
                  treeMap.bastNode.actualFormatted ? "text-emerald-700" : "text-carbon-ink"
                }
              />
            </dl>
          </Step>
        </ol>
      </div>
    </section>
  );
}