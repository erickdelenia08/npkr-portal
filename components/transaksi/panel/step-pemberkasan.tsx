"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Building2,
  MoreHorizontal,
  UserCircle2,
  AlertCircle,
  Files
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocumentChecklist, type DokumenInfoItem } from "./document-checklist";
import { ProfileSheet } from "./profile-sheet";
import { GantiPemohonSheet } from "./ganti-pemohon-sheet";
import { AjukanKprSheet, type ActiveApplicantOption } from "./ajukan-kpr-sheet";
import { StickyActionBar } from "./sticky-action-bar";
import {
  type DocumentRuleItem,
  type DocumentsSummary,
  getRequiredDocuments,
  summarizeDocuments,
} from "@/lib/transaksi/document-rules";
import type {
  TahapDetail,
  MetodeBayar,
  StatusPernikahan,
  StatusPekerjaan,
} from "@/generated/prisma";
import type {
  BankItem,
  PengajuanKPRItem,
} from "@/components/forms/kpr-submission-section";

type Kategori = "SUBSIDI" | "KOMERSIL" | "KAVLING";

export interface StepPemberkasanProps {
  transaksiId: number;
  leadId: number;
  version: number;
  metodeBayar: MetodeBayar;
  kategoriUnit: Kategori;
  currentTahapDetail: TahapDetail | string;
  isViewStepActive: boolean;
  canEdit?: boolean;
  statusPernikahan?: StatusPernikahan | null;
  statusPekerjaan?: StatusPekerjaan | null;
  documents: DocumentRuleItem[];
  verifiedDocs: string[];
  dokumenInfo?: DokumenInfoItem[];
  docsSummary: DocumentsSummary;
  masterBanks?: BankItem[];
  pengajuanKprList?: PengajuanKPRItem[];
  applicants?: ActiveApplicantOption[];
  onOpenOtherOptions: () => void;
  onReturnToActive: () => void;
  onAdvanceCashToPayment?: () => void;
  isSubmittingAdvance?: boolean;
}

const PERNIKAHAN_LABEL: Record<StatusPernikahan, string> = {
  MENIKAH: "Menikah",
  BELUM_MENIKAH: "Belum menikah",
  CERAI: "Cerai",
};

const PEKERJAAN_LABEL: Record<StatusPekerjaan, string> = {
  TETAP: "Pegawai tetap",
  TIDAK_TETAP: "Wiraswasta / tidak tetap",
};

export function StepPemberkasan({
  transaksiId,
  leadId: _leadId,
  version: _version,
  metodeBayar,
  kategoriUnit,
  currentTahapDetail,
  isViewStepActive,
  canEdit = true,
  statusPernikahan,
  statusPekerjaan,
  documents,
  verifiedDocs,
  dokumenInfo = [],
  docsSummary: _docsSummary,
  masterBanks = [],
  pengajuanKprList = [],
  applicants = [],
  onOpenOtherOptions,
  onReturnToActive,
  onAdvanceCashToPayment,
  isSubmittingAdvance = false,
}: StepPemberkasanProps) {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAjukanKprOpen, setIsAjukanKprOpen] = useState(false);
  const [isGantiPemohonOpen, setIsGantiPemohonOpen] = useState(false);
  const [liveVerifiedKeys, setLiveVerifiedKeys] = useState<string[] | null>(null);

  const isKpr = metodeBayar === "KPR";
  const isReadOnlyState =
    currentTahapDetail === "BATAL" || currentTahapDetail === "BAST";
  const canModify = canEdit && !isReadOnlyState;

  const activeApplicant = useMemo(
    () =>
      applicants.find((a) => a.is_primary && a.status === "AKTIF") ??
      applicants.find((a) => a.status === "AKTIF") ??
      applicants[0] ??
      null,
    [applicants]
  );

  const activeMarriage = activeApplicant?.status_pernikahan ?? statusPernikahan;
  const activeEmployment = activeApplicant?.status_pekerjaan ?? statusPekerjaan;
  const profileIncomplete = isKpr && (!activeMarriage || !activeEmployment);

  const profileText = [
    activeMarriage ? PERNIKAHAN_LABEL[activeMarriage] : null,
    activeEmployment ? PEKERJAAN_LABEL[activeEmployment] : null,
  ]
    .filter(Boolean)
    .join(" • ");

  const applicantSubmissions = useMemo(() => {
    if (!activeApplicant) return [];
    return pengajuanKprList.filter(
      (p) =>
        (p.pemohon_transaksi_id === activeApplicant.id ||
          p.pemohon_transaksi?.id === activeApplicant.id) &&
        p.status !== "DITOLAK" &&
        p.status !== "DIBATALKAN"
    );
  }, [pengajuanKprList, activeApplicant]);

  const effectiveDocs = useMemo(() => {
    let baseList = documents;

    // console.log('ini baseelisttt : ', documents);


    if (activeMarriage && activeEmployment) {
      // const kategori: Kategori =
      //   kategoriUnit ??
      //   (documents[0] as unknown as { kategori?: Kategori } | undefined)?.kategori ??
      //   "KOMERSIL";

      const evaluated = getRequiredDocuments({
        metode: metodeBayar,
        kategori: kategoriUnit,
        statusPernikahan: activeMarriage,
        statusPekerjaan: activeEmployment,
      });
      // console.log('metode:', metodeBayar, 'kategori:',
      //   kategoriUnit,
      //   'statusPernikahan: ', activeMarriage,
      //   'statusPekerjaan:', activeEmployment,);

      // console.log(evaluated);

      if (evaluated.documents.length > 0) baseList = evaluated.documents;
    }

    if (!isKpr) return baseList;
    if (applicantSubmissions.length === 0) {
      return baseList.filter((d) => d.tier !== "BANK");
    }

    const result: DocumentRuleItem[] = [];
    for (const d of baseList) {
      if (d.tier === "BANK") {
        for (const sub of applicantSubmissions) {
          result.push({
            ...d,
            pengajuanId: sub.id,
            bankName: sub.bank.nama,
            uniqueKey: `${d.key}_${sub.id}`,
            label: `${d.label} (${sub.bank.nama})`,
            group: `Berkas bank: ${sub.bank.nama}`,
          });
        }
      } else {
        result.push(d);
      }
    }
    return result;
  }, [
    metodeBayar,
    kategoriUnit,
    activeMarriage,
    activeEmployment,
    documents,
    isKpr,
    applicantSubmissions,
  ]);

  const effectiveVerifiedKeys = useMemo(() => {
    const result = new Set<string>();
    for (const k of verifiedDocs) {
      const def = effectiveDocs.find((d) => d.key === k);
      if (!def || def.tier === "TRANSAKSI") result.add(k);
    }
    if (activeApplicant?.dokumen_pemohon) {
      for (const d of activeApplicant.dokumen_pemohon) {
        if (d.status === "SUDAH") result.add(d.jenis);
      }
    }
    for (const sub of applicantSubmissions) {
      for (const bd of sub.dokumen ?? []) {
        if (bd.status === "SUDAH") result.add(`${bd.jenis}_${sub.id}`);
      }
    }
    return Array.from(result);
  }, [activeApplicant, verifiedDocs, effectiveDocs, applicantSubmissions]);

  const effectiveDokumenInfo = useMemo(() => {
    const result: DokumenInfoItem[] = [];
    for (const item of dokumenInfo) {
      const def = effectiveDocs.find((d) => d.key === item.jenis);
      if (!def || def.tier === "TRANSAKSI") result.push(item);
    }
    for (const d of activeApplicant?.dokumen_pemohon ?? []) {
      if (d.diterima_at) {
        result.push({ jenis: d.jenis, diterima_at: String(d.diterima_at) });
      }
    }
    for (const sub of applicantSubmissions) {
      for (const bd of sub.dokumen ?? []) {
        if (bd.diterima_at) {
          result.push({
            jenis: `${bd.jenis}_${sub.id}`,
            diterima_at: String(bd.diterima_at),
          });
        }
      }
    }
    return result;
  }, [activeApplicant, dokumenInfo, effectiveDocs, applicantSubmissions]);

  const summaryKeys = profileIncomplete
    ? effectiveVerifiedKeys
    : (liveVerifiedKeys ?? effectiveVerifiedKeys);

  const effectiveSummary = useMemo(
    () => summarizeDocuments(effectiveDocs, summaryKeys),
    [effectiveDocs, summaryKeys]
  );

  const missingCount = effectiveSummary.missingForPengajuan.length;
  const canAdvance = !profileIncomplete && missingCount === 0;
  const nextStepPhrase = isKpr ? "diajukan ke bank" : "lanjut ke pembayaran";

  // Teks status di bar bawah
  let statusText: React.ReactNode;
  if (!isViewStepActive) {
    statusText = <span className="text-slate text-xs sm:text-sm">Berada di tahap berikutnya</span>;
  } else if (profileIncomplete) {
    statusText = (
      <span className="text-amber-700 font-medium text-xs sm:text-sm flex items-center gap-1.5">
        <AlertCircle className="w-3.5 h-3.5" /> Lengkapi data pemohon
      </span>
    );
  } else if (canAdvance) {
    statusText = (
      <span className="font-semibold text-emerald-700 text-xs sm:text-sm">
        {isKpr ? "Siap diajukan ke bank" : "Berkas lengkap"}
      </span>
    );
  } else {
    statusText = (
      <span className="text-slate text-xs sm:text-sm font-medium">Kurang {missingCount} berkas wajib</span>
    );
  }

  return (
    <div className="space-y-5">
      {/* ─── Card Profil & Metadata Pemohon ─── */}
      <section className="rounded-xl border border-mist bg-white shadow-subtle overflow-hidden">

        {/* Row 1: Informasi Pemohon Utama (Hanya KPR) */}
        {isKpr && (
          <div className="flex items-center justify-between gap-3 p-3.5 sm:p-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-bone flex items-center justify-center shrink-0">
                <UserCircle2 className="w-5 h-5 text-slate" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate">
                  Pemohon KPR
                </p>
                <p className="truncate text-sm font-bold text-carbon-ink mt-0.5">
                  {activeApplicant?.nama ?? "Belum ada pemohon"}
                </p>
                {activeApplicant?.nik && (
                  <p className="truncate font-mono text-[11px] text-slate mt-0.5">
                    NIK {activeApplicant.nik}
                  </p>
                )}
              </div>
            </div>
            {canModify && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsGantiPemohonOpen(true)}
                className="h-8 shrink-0 px-2.5 text-[11px] font-semibold border-mist hover:bg-bone"
              >
                Ganti
              </Button>
            )}
          </div>
        )}

        {/* Row 2: Status Pernikahan & Pekerjaan */}
        {/* <div className={`flex items-start justify-between gap-3 p-3.5 sm:p-4 bg-bone/20 ${isKpr ? "border-t border-mist/60" : ""}`}>
          <div className="min-w-0 space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate">
              Data Daftar Berkas
            </p>
            {profileText ? (
              <p className="text-sm font-medium text-carbon-ink truncate">{profileText}</p>
            ) : (
              <div className="flex items-center gap-1.5 text-sm font-medium text-amber-700">
                <AlertCircle className="w-4 h-4" />
                <p>{isKpr ? "Belum dilengkapi" : "Opsional (Belum diisi)"}</p>
              </div>
            )}
            <p className="text-[11px] leading-relaxed text-slate max-w-[250px] sm:max-w-none">
              Menentukan daftar berkas yang wajib diunggah.
            </p>
          </div>
          {canModify && (
            <Button
              type="button"
              variant={profileIncomplete ? "default" : "outline"}
              size="sm"
              onClick={() => setIsProfileOpen(true)}
              className={`h-8 shrink-0 px-3 text-[11px] font-semibold transition-colors mt-1 ${profileIncomplete
                ? "bg-amber-100 text-amber-800 hover:bg-amber-200 border-amber-200"
                : "border-mist hover:bg-bone"
                }`}
            >
              {profileIncomplete ? "Lengkapi" : "Ubah Data"}
            </Button>
          )}
        </div> */}
      </section>

      {/* ─── Daftar Berkas ─── */}
      <section className="space-y-3">
        {/* <div className="px-1">
          <h3 className="text-base font-bold text-carbon-ink tracking-tight">Berkas Persyaratan</h3>
          <p className="mt-0.5 text-[11px] sm:text-xs leading-relaxed text-slate">
            Centang berkas yang sudah diterima fisik/digitalnya dari konsumen.
          </p>
        </div> */}

        {profileIncomplete ? (
          // Modern Empty State untuk Profile Incomplete
          <div className="flex flex-col items-center justify-center text-center p-8 rounded-xl border border-dashed border-mist bg-bone/40 space-y-3">
            <div className="w-12 h-12 rounded-full bg-amber-50 flex items-center justify-center mb-1">
              <Files className="w-6 h-6 text-amber-500" />
            </div>
            <div>
              <p className="text-sm font-bold text-carbon-ink">Daftar Berkas Belum Tersedia</p>
              <p className="text-[11px] sm:text-xs text-slate max-w-[260px] mx-auto mt-1">
                Sistem perlu mengetahui status pernikahan dan pekerjaan pemohon untuk menyusun daftar berkas yang tepat.
              </p>
            </div>
            {canModify && (
              <Button
                type="button"
                onClick={() => setIsProfileOpen(true)}
                className="h-9 mt-2 px-4 bg-deep-teal text-white hover:bg-teal-700 text-xs font-semibold shadow-2xs"
              >
                Lengkapi Data Pemohon
              </Button>
            )}
          </div>
        ) : (
          <DocumentChecklist
            key={activeApplicant?.id ?? "transaksi"}
            transaksiId={transaksiId}
            documents={effectiveDocs}
            verifiedKeys={effectiveVerifiedKeys}
            dokumenInfo={effectiveDokumenInfo}
            canEdit={canEdit}
            isReadOnlyState={isReadOnlyState}
            pemohonTransaksiId={activeApplicant?.id}
            onDocsChanged={setLiveVerifiedKeys}
            nextStepPhrase={nextStepPhrase}
          />
        )}
      </section>

      {/* ─── Sticky Action Bar Bawah ─── */}
      <StickyActionBar
        statusText={statusText}
        secondaryAction={
          canModify ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenOtherOptions}
              aria-label="Opsi lainnya"
              className="h-9 sm:h-10 w-9 sm:w-10 p-0 border-mist hover:bg-bone shrink-0"
            >
              <MoreHorizontal className="size-4 sm:size-5 text-slate" aria-hidden />
            </Button>
          ) : null
        }
      >
        {isViewStepActive ? (
          isKpr ? (
            <Button
              type="button"
              disabled={!canAdvance || !canModify}
              onClick={() => setIsAjukanKprOpen(true)}
              className="h-9 sm:h-10 bg-deep-teal text-[11px] sm:text-xs font-semibold text-white shadow-2xs hover:bg-teal-700 w-full sm:w-auto"
            >
              <Building2 className="mr-1.5 size-3.5 sm:size-4" aria-hidden />
              Ajukan ke Bank
            </Button>
          ) : (
            <Button
              type="button"
              disabled={!canAdvance || !canModify || isSubmittingAdvance}
              onClick={onAdvanceCashToPayment}
              className="h-9 sm:h-10 bg-deep-teal text-[11px] sm:text-xs font-semibold text-white shadow-2xs hover:bg-teal-700 w-full sm:w-auto"
            >
              {isSubmittingAdvance ? "Memproses..." : "Lanjut Pembayaran"}
              <ArrowRight className="ml-1.5 size-3.5 sm:size-4" aria-hidden />
            </Button>
          )
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={onReturnToActive}
            className="h-9 sm:h-10 gap-1.5 bg-deep-teal text-[11px] sm:text-xs font-semibold text-white shadow-2xs hover:bg-teal-700 w-full sm:w-auto"
          >
            Kembali ke Aktif
            <ArrowRight className="size-3.5 sm:size-4" aria-hidden />
          </Button>
        )}
      </StickyActionBar>

      {/* ─── Sheets ─── */}
      <ProfileSheet
        isOpen={isProfileOpen}
        onOpenChange={setIsProfileOpen}
        transaksiId={transaksiId}
        pemohonId={activeApplicant?.id}
        pemohonNama={activeApplicant?.nama}
        initialStatusPernikahan={activeMarriage}
        initialStatusPekerjaan={activeEmployment}
        canEdit={canEdit}
        isReadOnly={isReadOnlyState}
      />

      {isKpr && (
        <AjukanKprSheet
          isOpen={isAjukanKprOpen}
          onOpenChange={setIsAjukanKprOpen}
          transaksiId={transaksiId}
          masterBanks={masterBanks}
          existingSubmissions={pengajuanKprList}
          applicants={applicants}
          canEdit={canEdit}
        />
      )}

      {isKpr && (
        <GantiPemohonSheet
          isOpen={isGantiPemohonOpen}
          onOpenChange={setIsGantiPemohonOpen}
          transaksiId={transaksiId}
          currentApplicant={activeApplicant}
          existingSubmissions={pengajuanKprList}
        />
      )}
    </div>
  );
}