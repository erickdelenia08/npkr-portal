"use client";

import React, { useState, useMemo } from "react";
import {
  Building2,
  Plus,
  Calendar,
  SlidersHorizontal,
  CheckCircle2,
  FileText,
  AlertTriangle,
  ArrowRight,
  Award,
  History,
  UserCheck,
  AlertCircle,
  FileCheck2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { KprBankCard } from "./kpr-bank-card";
import { AjukanKprSheet, type ActiveApplicantOption } from "./ajukan-kpr-sheet";
import { CatatAkadSheet } from "./catat-akad-sheet";
import { RencanaJadwalSheet } from "./rencana-jadwal-sheet";
import { StickyActionBar } from "./sticky-action-bar";
import { GantiPemohonSheet } from "./ganti-pemohon-sheet";
import { formatTimestampWIB } from "@/lib/date/wib";
import type { DocumentsSummary } from "@/lib/transaksi/document-rules";
import type { BankItem, PengajuanKPRItem } from "@/components/forms/kpr-submission-section";
import type { TahapDetail, MetodeBayar } from "@/generated/prisma";

export interface RiwayatPemohonItem {
  id: number;
  transaksi_id: number;
  pemohon_lama_id: number;
  pemohon_baru_id: number;
  bank_id?: number | null;
  pengajuan_lama_id?: number | null;
  pengajuan_baru_id?: number | null;
  alasan: string;
  actor_id: number;
  created_at: string | Date;
  bank?: { nama: string; kode?: string | null } | null;
  pemohon_lama?: { id: number; nama: string; nik: string } | null;
  pemohon_baru?: { id: number; nama: string; nik: string } | null;
  pengajuan_lama?: { id: number; nomor_pengajuan: number; status: string } | null;
  pengajuan_baru?: { id: number; nomor_pengajuan: number; status: string } | null;
  actor?: { id: number; nama: string } | null;
}

export interface StepProsesBankProps {
  transaksiId: number;
  leadId: number;
  version: number;
  metodeBayar: MetodeBayar;
  currentTahapDetail: TahapDetail | string;
  isViewStepActive: boolean;
  canEdit?: boolean;
  docsSummary: DocumentsSummary;
  masterBanks?: BankItem[];
  pengajuanKprList?: PengajuanKPRItem[];
  applicants?: ActiveApplicantOption[];
  riwayatPemohon?: RiwayatPemohonItem[];
  initialNotaris?: string | null;
  initialRencanaAkad?: string | null;
  onOpenOtherOptions: () => void;
  onGoToPemberkasan: () => void;
  onReturnToActive: () => void;
}

export function StepProsesBank({
  transaksiId,
  leadId,
  version,
  metodeBayar,
  currentTahapDetail,
  isViewStepActive,
  canEdit = true,
  docsSummary,
  masterBanks = [],
  pengajuanKprList = [],
  applicants = [],
  riwayatPemohon = [],
  initialNotaris,
  initialRencanaAkad,
  onOpenOtherOptions,
  onGoToPemberkasan,
  onReturnToActive,
}: StepProsesBankProps) {
  const [isAjukanKprOpen, setIsAjukanKprOpen] = useState(false);
  const [isCatatAkadOpen, setIsCatatAkadOpen] = useState(false);
  const [isJadwalOpen, setIsJadwalOpen] = useState(false);
  const [isGantiPemohonOpen, setIsGantiPemohonOpen] = useState(false);

  // Active applicant
  const activeApplicant = useMemo(() => {
    return (
      applicants.find((a) => a.is_primary && a.status === "AKTIF") ??
      applicants.find((a) => a.status === "AKTIF") ??
      applicants[0] ??
      null
    );
  }, [applicants]);

  // Submissions of the active applicant
  const activeApplicantSubmissions = useMemo(() => {
    if (!activeApplicant) return [];
    return pengajuanKprList.filter(
      (p) =>
        p.pemohon_transaksi_id === activeApplicant.id ||
        p.pemohon_transaksi?.id === activeApplicant.id
    );
  }, [pengajuanKprList, activeApplicant]);

  // Check if all submissions for the active applicant are terminal
  const allSubmissionsTerminal = useMemo(() => {
    return (
      activeApplicantSubmissions.length > 0 &&
      activeApplicantSubmissions.every(
        (p: PengajuanKPRItem) => p.status === "DITOLAK" || p.status === "DIBATALKAN"
      )
    );
  }, [activeApplicantSubmissions]);

  const isReadOnlyState =
    currentTahapDetail === "BATAL" || currentTahapDetail === "BAST";

  const sp3kBanks = activeApplicantSubmissions.filter((p) => p.status === "SP3K");
  const hasSp3k = sp3kBanks.length > 0;

  const totalDocsCount =
    docsSummary.pengajuan.total + docsSummary.akad.total;
  const verifiedDocsCount =
    docsSummary.pengajuan.done + docsSummary.akad.done;
  const missingAkadCount = docsSummary.missingForAkad.length;
  const missingPengajuanCount = docsSummary.missingForPengajuan.length;

  const canAkad = hasSp3k && missingAkadCount === 0 && missingPengajuanCount === 0;

  let akadDisabledReason = "";
  if (!hasSp3k) {
    akadDisabledReason = "Membutuhkan minimal 1 pengajuan dengan status SP3K.";
  } else if (missingPengajuanCount > 0) {
    akadDisabledReason = `${missingPengajuanCount} dokumen wajib pengajuan belum diverifikasi.`;
  } else if (missingAkadCount > 0) {
    akadDisabledReason = `${missingAkadCount} dokumen susulan wajib akad belum diverifikasi.`;
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ─── Document Summary Chip ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 sm:p-4 rounded-xl border border-mist bg-white shadow-subtle">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-bone flex items-center justify-center shrink-0">
            <FileCheck2 className="w-5 h-5 text-slate" />
          </div>
          <div className="min-w-0 space-y-1 sm:space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate">Status Berkas:</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-bone text-graphite border border-mist shrink-0">
                {verifiedDocsCount}/{totalDocsCount} Tuntas
              </span>

              {missingAkadCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  {missingAkadCount} menyusul Akad
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  Siap Akad
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-slate max-w-[280px] sm:max-w-none leading-relaxed">
              Berkas dapat diverifikasi kapan saja tanpa mengunci layar ini.
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onGoToPemberkasan}
          className="text-[11px] sm:text-xs h-9 sm:h-10 shrink-0 border-mist hover:bg-bone"
        >
          Lihat Berkas
        </Button>
      </div>

      {/* ─── SP3K Callout Alert ─── */}
      {/* {hasSp3k && (
        <div className="p-3.5 sm:p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 shadow-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="space-y-0.5">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                Persetujuan SP3K Terbit
              </h4>
              <p className="text-sm font-bold text-emerald-950 truncate">
                Disetujui oleh: {sp3kBanks.map((s) => s.bank.nama).join(", ")}
              </p>
              {!canAkad && (
                <p className="text-[11px] text-amber-700 font-medium flex items-center gap-1 mt-1">
                  <AlertTriangle className="w-3 h-3" /> Lengkapi {missingPengajuanCount + missingAkadCount} berkas lagi untuk mencatat Akad.
                </p>
              )}
            </div>
          </div>

          {canAkad && (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-white text-emerald-700 border border-emerald-200 shadow-2xs self-start sm:self-auto shrink-0">
              Siap Akad Kredit
            </span>
          )}
        </div>
      )} */}

      {/* ─── Bank Applications Section ─── */}
      <section className="bg-white rounded-xl border border-mist shadow-subtle overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 sm:p-5 border-b border-mist/70 bg-bone/20">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-carbon-ink tracking-tight">
              Pengajuan ke Bank
            </h3>
            <p className="text-[11px] sm:text-xs text-slate mt-0.5">
              Kelola status pengajuan KPR ke bank rekanan (bisa multipel).
            </p>
          </div>

          {canEdit && !isReadOnlyState && pengajuanKprList.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAjukanKprOpen(true)}
              className="text-[11px] sm:text-xs h-8 sm:h-9 shrink-0 border-mist hover:border-deep-teal hover:text-deep-teal transition-colors"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Bank Lain
            </Button>
          )}
        </div>

        <div className="p-4 sm:p-5">
          {pengajuanKprList.length === 0 ? (
            // Modern Empty State
            <div className="flex flex-col items-center justify-center text-center py-8 sm:py-10 px-4 rounded-xl border border-dashed border-mist bg-bone/40 space-y-3">
              <div className="w-12 h-12 rounded-full bg-teal-50 flex items-center justify-center">
                <Building2 className="w-6 h-6 text-deep-teal" />
              </div>
              <div>
                <p className="text-sm font-bold text-carbon-ink">Belum Ada Pengajuan</p>
                <p className="text-[11px] sm:text-xs text-slate max-w-[280px] mx-auto mt-1 leading-relaxed">
                  Ajukan berkas konsumen ke bank rekanan untuk memulai proses analisis KPR dan wawancara.
                </p>
              </div>
              {canEdit && !isReadOnlyState && (
                <Button
                  type="button"
                  onClick={() => setIsAjukanKprOpen(true)}
                  className="h-9 sm:h-10 mt-2 px-4 bg-deep-teal text-white hover:bg-teal-700 text-xs font-semibold shadow-2xs"
                >
                  Ajukan ke Bank Pertama
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Banner: Seluruh Peluang Pengajuan Ditolak */}
              {/* {allSubmissionsTerminal && (
                <div className="p-3.5 sm:p-4 rounded-xl border border-amber-300 bg-amber-50 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-subtle">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                      <AlertCircle className="w-4 h-4 text-amber-600" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-bold text-amber-900">Seluruh Pengajuan Pemohon Berakhir</h4>
                      <p className="text-[11px] sm:text-xs text-amber-800 leading-relaxed max-w-[400px]">
                        Semua pengajuan KPR atas nama <span className="font-bold">{activeApplicant?.nama}</span> telah Ditolak atau Dibatalkan. Ganti pemohon KPR untuk memulai proses baru.
                      </p>
                    </div>
                  </div>
                  {canEdit && !isReadOnlyState && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setIsGantiPemohonOpen(true)}
                      className="bg-deep-teal hover:bg-teal-700 text-white text-[11px] sm:text-xs h-8 sm:h-9 shrink-0 shadow-2xs self-start sm:self-auto"
                    >
                      <UserCheck className="w-3.5 h-3.5 mr-1.5" /> Ganti Pemohon
                    </Button>
                  )}
                </div>
              )} */}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
                {pengajuanKprList.map((submission) => (
                  <KprBankCard
                    key={submission.id}
                    submission={submission}
                    canEdit={canEdit}
                    isReadOnly={isReadOnlyState}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ─── Riwayat Penggantian Pemohon Bank ─── */}
      {riwayatPemohon && riwayatPemohon.length > 0 && (
        <section className="bg-white rounded-xl border border-mist shadow-subtle overflow-hidden">
          <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-mist/70 bg-bone/20 flex items-center gap-2">
            <History className="w-4 h-4 text-deep-teal" />
            <h4 className="text-xs sm:text-sm font-bold text-carbon-ink tracking-tight uppercase tracking-wider">
              Riwayat Penggantian Pemohon ({riwayatPemohon.length})
            </h4>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] sm:text-xs">
              <thead className="bg-white text-slate font-bold border-b border-mist">
                <tr>
                  <th className="px-4 py-3 font-semibold">Bank & Waktu</th>
                  <th className="px-4 py-3 font-semibold">Perubahan Pemohon</th>
                  <th className="px-4 py-3 font-semibold">Alasan & Aktor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist text-graphite">
                {riwayatPemohon.map((item) => (
                  <tr key={item.id} className="hover:bg-bone/30 transition-colors">
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <span className="font-bold text-carbon-ink block">
                        {item.bank?.nama || "-"}
                      </span>
                      <span className="text-slate font-mono text-[10px] mt-0.5 block">
                        {formatTimestampWIB(item.created_at)}
                      </span>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="flex items-center gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="block font-medium text-slate line-through truncate max-w-[120px] sm:max-w-[150px]">
                            {item.pemohon_lama?.nama || "-"}
                          </span>
                        </div>
                        <ArrowRight className="w-3 h-3 text-slate shrink-0" />
                        <div className="min-w-0">
                          <span className="block font-bold text-deep-teal truncate max-w-[120px] sm:max-w-[150px]">
                            {item.pemohon_baru?.nama || "-"}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <p className="line-clamp-2 max-w-[200px] sm:max-w-[250px] leading-relaxed">
                        {item.alasan}
                      </p>
                      <p className="text-[10px] text-slate font-medium mt-1">
                        Oleh: {item.actor?.nama || "Sistem"}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ─── Sticky Action Bar ─── */}
      <StickyActionBar
        statusText={
          isViewStepActive ? (
            hasSp3k ? (
              canAkad ? (
                <span className="text-emerald-700 font-semibold text-xs sm:text-sm">
                  ✓ Siap Akad Kredit ({sp3kBanks.length} Bank SP3K)
                </span>
              ) : (
                <span className="text-amber-700 font-medium text-xs sm:text-sm flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {missingAkadCount + missingPengajuanCount} berkas belum lengkap
                </span>
              )
            ) : (
              <span className="text-slate font-medium text-xs sm:text-sm">
                {pengajuanKprList.length} bank diproses
              </span>
            )
          ) : (
            <span className="text-slate font-medium text-xs sm:text-sm">
              Melihat Langkah 2 (Posisi Aktif Berbeda)
            </span>
          )
        }
        secondaryAction={
          <>
            {canEdit && !isReadOnlyState && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenOtherOptions}
                className="h-9 sm:h-10 w-9 sm:w-10 p-0 border-mist hover:bg-bone shrink-0"
              >
                <SlidersHorizontal className="size-4 sm:size-5 text-slate" aria-hidden />
              </Button>
            )}

            {canEdit && !isReadOnlyState && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsJadwalOpen(true)}
                className="h-9 sm:h-10 px-3 text-[11px] sm:text-xs text-graphite border-mist hover:bg-bone shrink-0"
              >
                <Calendar className="w-3.5 h-3.5 mr-1.5 text-deep-teal" />
                Rencana Akad
              </Button>
            )}
          </>
        }
      >
        {isViewStepActive ? (
          canEdit && !isReadOnlyState ? (
            <Button
              type="button"
              disabled={!canAkad}
              onClick={() => setIsCatatAkadOpen(true)}
              title={!canAkad ? akadDisabledReason : undefined}
              className="h-9 sm:h-10 bg-deep-teal hover:bg-teal-900 text-white text-[11px] sm:text-xs font-semibold shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto"
            >
              <Award className="w-3.5 h-3.5 mr-1.5" />
              Catat Akad Kredit
            </Button>
          ) : null
        ) : (
          <Button
            type="button"
            onClick={onReturnToActive}
            className="h-9 sm:h-10 bg-deep-teal hover:bg-teal-900 text-white text-[11px] sm:text-xs font-semibold shadow-2xs w-full sm:w-auto"
          >
            Kembali ke Aktif
            <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
          </Button>
        )}
      </StickyActionBar>

      {/* ─── Sheets / Dialogs ─── */}
      <AjukanKprSheet
        isOpen={isAjukanKprOpen}
        onOpenChange={setIsAjukanKprOpen}
        transaksiId={transaksiId}
        masterBanks={masterBanks}
        existingSubmissions={pengajuanKprList}
        applicants={applicants}
        canEdit={canEdit}
      />

      <CatatAkadSheet
        isOpen={isCatatAkadOpen}
        onOpenChange={setIsCatatAkadOpen}
        transaksiId={transaksiId}
        leadId={leadId}
        version={version}
        metodeBayar={metodeBayar}
        currentTahapDetail={currentTahapDetail}
        sp3kBanks={sp3kBanks}
        initialNotaris={initialNotaris}
        canEdit={canEdit}
      />

      <RencanaJadwalSheet
        isOpen={isJadwalOpen}
        onOpenChange={setIsJadwalOpen}
        transaksiId={transaksiId}
        version={version}
        initialNotaris={initialNotaris}
        initialRencanaAkad={initialRencanaAkad}
        canEdit={canEdit}
      />

      <GantiPemohonSheet
        isOpen={isGantiPemohonOpen}
        onOpenChange={setIsGantiPemohonOpen}
        transaksiId={transaksiId}
        currentApplicant={activeApplicant}
        existingSubmissions={pengajuanKprList}
      />
    </div>
  );
}