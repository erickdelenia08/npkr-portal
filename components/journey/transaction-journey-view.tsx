"use client";

import React, { useId, useMemo, useState } from "react";
import {
  Compass,
  GitFork,
  ListOrdered,
  UserCheck,
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  CreditCard,
  ArrowRight,
  ChevronDown,
  Home,
  User,
  PhoneCall,
  MapPin,
  XCircle,
  FileSignature,
  KeyRound,
  Sparkles,
  Layers,
} from "lucide-react";
import {
  TransactionJourneyData,
  JourneyEvent,
  MacroStageItem,
  MacroStageBranchBank,
  MilestoneInfo,
} from "@/lib/journey/types";
import { buildJourneyTreeMap } from "@/lib/journey/flow-tree-transformer";
import { JourneyFlowTreeView } from "./journey-flow-tree-view";

interface TransactionJourneyViewProps {
  journey: TransactionJourneyData;
}

/* ───────────────────────── helpers ───────────────────────── */

const BANK_BADGE: Record<string, string> = {
  emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
  blue: "bg-blue-50 text-blue-800 border-blue-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  rose: "bg-rose-50 text-rose-800 border-rose-200",
  purple: "bg-purple-50 text-purple-800 border-purple-200",
};
const BANK_BADGE_DEFAULT = "bg-zinc-100 text-zinc-700 border-zinc-200";

function EventIcon({ category }: { category: JourneyEvent["category"] }) {
  const cls = "w-3.5 h-3.5";
  switch (category) {
    case "LEAD_ORIGIN": return <User className={`${cls} text-blue-600`} />;
    case "FOLLOW_UP": return <PhoneCall className={`${cls} text-teal-600`} />;
    case "SURVEY": return <MapPin className={`${cls} text-amber-600`} />;
    case "HANDOVER": return <ArrowRight className={`${cls} text-purple-600`} />;
    case "ITJ_CLOSING": return <Home className={`${cls} text-emerald-600`} />;
    case "BUYER_CHANGE":
    case "PEMOHON": return <UserCheck className={`${cls} text-indigo-600`} />;
    case "BANK_SUBMISSION":
    case "BANK_STAGE": return <Building2 className={`${cls} text-blue-600`} />;
    case "PAYMENT": return <CreditCard className={`${cls} text-emerald-600`} />;
    case "AKAD": return <FileSignature className={`${cls} text-teal-700`} />;
    case "BAST": return <KeyRound className={`${cls} text-emerald-700`} />;
    case "CANCELLATION": return <XCircle className={`${cls} text-rose-600`} />;
    default: return <FileText className={`${cls} text-slate`} />;
  }
}

function StageStatusBadge({ status, isActive }: { status: MacroStageItem["status"]; isActive: boolean }) {
  const base = "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border";
  if (isActive) return <span className={`${base} bg-teal-50 text-teal-800 border-teal-200`}><Clock className="w-3 h-3" /> Berjalan</span>;
  if (status === "COMPLETED") return <span className={`${base} bg-emerald-50 text-emerald-800 border-emerald-200`}><CheckCircle2 className="w-3 h-3" /> Selesai</span>;
  if (status === "CANCELLED") return <span className={`${base} bg-rose-50 text-rose-800 border-rose-200`}><XCircle className="w-3 h-3" /> Batal</span>;
  return <span className={`${base} bg-bone text-slate border-mist`}>Belum mulai</span>;
}

/* ───────────────────────── main view ───────────────────────── */

export function TransactionJourneyView({ journey }: TransactionJourneyViewProps) {
  const uid = useId();
  const treeMap = useMemo(() => buildJourneyTreeMap(journey), [journey]);
  const [viewMode, setViewMode] = useState<"tree" | "timeline">("tree");

  const [openStages, setOpenStages] = useState<Record<string, boolean>>(() => {
    const state: Record<string, boolean> = {};
    let hasActive = false;
    journey.macroStages.forEach((s) => {
      const open = s.isActive || s.status === "IN_PROGRESS";
      state[s.key] = open;
      if (open) hasActive = true;
    });
    if (!hasActive && journey.macroStages.length > 0) state[journey.macroStages[journey.macroStages.length - 1].key] = true;
    return state;
  });

  const toggleStage = (key: string) => setOpenStages((p) => ({ ...p, [key]: !p[key] }));
  const d = journey.durationSummary;

  const modeBtn = (active: boolean) =>
    `flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${active ? "bg-white text-carbon-ink shadow-2xs border border-mist/80" : "text-slate hover:text-carbon-ink"
    }`;

  const allOpen =
    journey.macroStages.length > 0 && journey.macroStages.every((s) => openStages[s.key]);

  const toggleAll = () => {
    const next: Record<string, boolean> = {};
    journey.macroStages.forEach((s) => {
      next[s.key] = !allOpen;
    });
    setOpenStages(next);
  };

  return (
    <div className="space-y-4">
      {/* ─── HEADER & SUMMARY ─── */}
      <section className="bg-white p-3.5 sm:p-5 rounded-xl border border-mist shadow-subtle">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4 text-teal-700" />
            </div>
            <h2 className="text-sm font-bold text-carbon-ink">Perjalanan Transaksi</h2>
          </div>

          <div className="flex p-1 gap-1 rounded-xl bg-bone border border-mist w-full sm:w-auto">
            <button onClick={() => setViewMode("tree")} className={modeBtn(viewMode === "tree")}>
              <GitFork className="w-3.5 h-3.5" /> Peta Alur
            </button>
            <button onClick={() => setViewMode("timeline")} className={modeBtn(viewMode === "timeline")}>
              <ListOrdered className="w-3.5 h-3.5" /> Kronologi
            </button>
          </div>
        </div>

        {/* Dense Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-4 pt-3 border-t border-mist">
          <div className="p-2.5 rounded-lg bg-bone/40 border border-mist/60 text-xs">
            <span className="text-[10px] text-slate uppercase block mb-0.5">Total Durasi</span>
            <span className="font-bold text-carbon-ink text-sm block">{d.totalTransactionDaysLabel}</span>
            <span className="text-[10px] text-fog block truncate">Sejak {d.itjDateFormatted}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-blue-50/40 border border-blue-100 text-xs">
            <span className="text-[10px] text-blue-600 uppercase block mb-0.5">Durasi Lead</span>
            <span className="font-bold text-blue-900 text-sm block">{d.leadDaysLabel}</span>
            <span className="text-[10px] text-blue-500 block truncate">Sblm ITJ</span>
          </div>
          <div className="p-2.5 rounded-lg bg-emerald-50/40 border border-emerald-100 text-xs">
            <span className="text-[10px] text-emerald-600 uppercase block mb-0.5">Rencana Akad</span>
            <span className="font-bold text-emerald-900 text-sm block">{journey.milestones.akad.rencanaFormatted || "-"}</span>
            <span className="text-[10px] text-emerald-600 font-semibold block truncate">Metode: {journey.transaksi.metodeBayar}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-amber-50/40 border border-amber-100 text-xs">
            <span className="text-[10px] text-amber-600 uppercase block mb-0.5">Rencana BAST</span>
            <span className="font-bold text-amber-900 text-sm block">{journey.milestones.bast.rencanaFormatted || "-"}</span>
            <span className="text-[10px] text-amber-600 font-semibold block truncate">Serah Terima</span>
          </div>
        </div>
      </section>

      {/* ─── KONTEN VIEW ─── */}
      {viewMode === "tree" ? (
        <JourneyFlowTreeView treeMap={treeMap} />
      ) : (
        /* (Bagian Kronologi tetap sama, hanya dipadatkan paddingnya) */
        <section className="bg-white p-4 sm:p-6 rounded-xl border border-mist shadow-2xs space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-mist">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-carbon-ink flex items-center gap-2">
                <ListOrdered className="w-4 h-4 text-teal-600 shrink-0" />
                Kronologi transaksi
              </h3>
              <p className="text-xs text-slate mt-0.5 leading-snug">
                Kejadian dikelompokkan per tahap.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleAll}
              className="shrink-0 px-3 py-1.5 text-xs rounded-lg border border-mist bg-bone text-carbon-ink hover:bg-mist transition-colors font-medium"
            >
              {allOpen ? "Tutup semua" : "Buka semua"}
            </button>
          </div>

          <div className="space-y-3">
            {journey.macroStages.map((stage, idx) => {
              const isOpen = Boolean(openStages[stage.key]);
              const isBankStage = stage.key === "PROSES_BANK";
              const panelId = `${uid}-${stage.key}`;

              return (
                <div
                  key={stage.key}
                  className={`rounded-xl border ${stage.isActive ? "border-teal-500 shadow-xs" : "border-mist"
                    }`}
                >
                  {/* Header */}
                  <button
                    type="button"
                    onClick={() => toggleStage(stage.key)}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    className={`w-full p-3 sm:p-4 rounded-xl flex items-start gap-3 text-left transition-colors ${isOpen ? (stage.isActive ? "bg-teal-50/40" : "bg-bone/40") : "hover:bg-bone/40"
                      }`}
                  >
                    <span className="w-6 h-6 mt-0.5 rounded-lg bg-carbon-ink text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-x-2 gap-y-1 flex-wrap">
                        <h4 className="text-sm font-bold text-carbon-ink">{stage.label}</h4>
                        <StageStatusBadge status={stage.status} isActive={stage.isActive} />
                      </div>
                      <p className="text-xs text-slate mt-1 leading-snug line-clamp-2 sm:line-clamp-1">
                        {stage.description}
                      </p>
                      <p className="text-[11px] text-slate mt-1.5">
                        <span className="font-semibold text-carbon-ink">{stage.durationLabel}</span>
                        <span className="mx-1.5 text-fog">•</span>
                        {stage.events.length} event
                      </p>
                    </div>

                    <ChevronDown
                      className={`w-4 h-4 mt-1 shrink-0 text-slate transition-transform ${isOpen ? "rotate-180 text-carbon-ink" : ""
                        }`}
                    />
                  </button>

                  {/* Body */}
                  {isOpen && (
                    <div id={panelId} className="p-3 sm:p-5 border-t border-mist space-y-5">
                      {isBankStage && stage.bankBranches && stage.bankBranches.length > 0 && (
                        <div className="space-y-3 pb-5 border-b border-mist">
                          <h5 className="text-xs font-bold text-carbon-ink flex items-center gap-1.5">
                            <Building2 className="w-4 h-4 text-teal-600" />
                            Perkembangan tiap pengajuan bank
                          </h5>
                          <div className="space-y-3">
                            {stage.bankBranches.map((b) => (
                              <BankBranchCard key={b.pengajuanId} b={b} />
                            ))}
                          </div>
                        </div>
                      )}

                      {stage.events.length === 0 ? (
                        <p className="py-6 text-center text-slate text-xs">
                          Belum ada kejadian tercatat pada tahap ini.
                        </p>
                      ) : (
                        <ol className="relative ml-3 pl-6 sm:pl-7 border-l-2 border-mist space-y-3">
                          {stage.events.map((evt) => (
                            <EventItem key={evt.id} evt={evt} />
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}


function EventItem({ evt }: { evt: JourneyEvent }) {
  const isBridge = evt.category === "ITJ_CLOSING";
  const meta = evt.metadata ?? {};
  const chip =
    "inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-bone border border-mist font-medium max-w-full";

  return (
    <li className="relative">
      {/* node */}
      <div
        className={`absolute -left-[37px] sm:-left-[41px] top-2 w-6 h-6 rounded-full border flex items-center justify-center ${isBridge ? "bg-emerald-600 border-emerald-700" : "bg-white border-mist"
          }`}
      >
        {isBridge ? <Home className="w-3.5 h-3.5 text-white" /> : <EventIcon category={evt.category} />}
      </div>

      <div
        className={`p-3 rounded-xl border ${isBridge ? "border-emerald-200 bg-emerald-50/40" : "border-mist bg-white"
          }`}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate">
            <Clock className="w-3 h-3 text-fog" />
            {evt.timestampWIB}
          </span>
          {evt.badge && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-bone text-carbon-ink border-mist">
              {evt.badge.label}
            </span>
          )}
        </div>

        <h5 className="text-[13px] font-bold text-carbon-ink mt-1.5 leading-snug">{evt.title}</h5>
        <p className="text-xs text-graphite leading-relaxed mt-1 break-words">{evt.description}</p>

        {evt.actor && (
          <p className="mt-2 flex items-center gap-1 text-[11px] text-slate">
            <UserCheck className="w-3 h-3 text-teal-600 shrink-0" />
            <span className="font-semibold text-carbon-ink truncate">{evt.actor.nama}</span>
            {evt.actor.role && <span className="text-fog shrink-0">({evt.actor.role})</span>}
          </p>
        )}

        {Object.keys(meta).length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-mist/60 text-[11px] text-slate">
            {Boolean(meta.bankName) && (
              <span className={chip}>
                <Building2 className="w-3 h-3 text-slate shrink-0" />
                <span className="truncate">{String(meta.bankName)}</span>
              </span>
            )}
            {Boolean(meta.noKwitansi) && (
              <span className={`${chip} font-mono`}>Kwitansi {String(meta.noKwitansi)}</span>
            )}
            {Boolean(meta.nominal) && (
              <span className={`${chip} font-mono text-emerald-800`}>
                Rp {Number(meta.nominal).toLocaleString("id-ID")}
              </span>
            )}
            {Boolean(meta.applicantName) && (
              <span className={chip}>Pemohon: {String(meta.applicantName)}</span>
            )}
          </div>
        )}
      </div>
    </li>
  );
}


function BankBranchCard({ b }: { b: MacroStageBranchBank }) {
  return (
    <div className="p-3 sm:p-4 rounded-xl border border-mist bg-bone/30 space-y-3">
      {/* Header */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-sm text-carbon-ink truncate">{b.bankName}</span>
          <span
            className={`px-2 py-0.5 rounded text-[11px] font-semibold border shrink-0 ${BANK_BADGE[b.statusVariant] ?? BANK_BADGE_DEFAULT
              }`}
          >
            {b.statusLabel}
          </span>
        </div>
        <p className="text-xs text-slate">
          Pemohon: <span className="font-semibold text-carbon-ink">{b.applicantName}</span>
        </p>
        <p className="text-xs text-slate">
          <span className="font-semibold text-carbon-ink">{b.durationLabel}</span>
          <span className="mx-1.5 text-fog">•</span>
          {b.startDateFormatted} s/d {b.endDateFormatted || "sekarang"}
        </p>
      </div>

      {/* Applicant history */}
      {b.riwayatPemohon.length > 0 && (
        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
          <p className="font-bold">Riwayat pergantian pemohon</p>
          {b.riwayatPemohon.map((r) => (
            <p key={r.id} className="text-[11px] leading-snug">
              <span className="font-mono">{r.tanggal}</span> — <span className="line-through">{r.pemohonLamaNama}</span>{" "}
              diganti <span className="font-semibold">{r.pemohonBaruNama}</span>. Alasan: &quot;{r.alasan}&quot;
            </p>
          ))}
        </div>
      )}

      {/* Step logs */}
      {b.stepLogs.length > 0 && (
        <div className="pt-3 border-t border-mist/80">
          <p className="text-[11px] font-semibold text-slate mb-2">Riwayat status pengajuan</p>
          <ol className="space-y-2.5 ml-1 pl-3 border-l-2 border-mist">
            {b.stepLogs.map((l) => (
              <li key={l.id} className="text-xs leading-snug">
                <span className="block font-mono text-[10px] text-fog">{l.tanggal}</span>
                <span className="font-semibold text-carbon-ink">{l.statusSesudah}</span>
                {l.catatan && <span className="text-graphite"> — &quot;{l.catatan}&quot;</span>}
                {l.actorNama && <span className="block text-[10px] text-fog mt-0.5">oleh {l.actorNama}</span>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
