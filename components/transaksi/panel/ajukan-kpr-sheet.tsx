"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Building2, Loader2, ArrowRight } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ajukanKPR } from "@/actions/kpr.action";
import type { BankItem, PengajuanKPRItem } from "@/components/forms/kpr-submission-section";
import type { StatusPernikahan, StatusPekerjaan } from "@/generated/prisma";

export interface ActiveApplicantOption {
  id: number;
  nama: string;
  nik: string;
  is_primary: boolean;
  status: string;
  status_pernikahan?: StatusPernikahan | null;
  status_pekerjaan?: StatusPekerjaan | null;
  dokumen_pemohon?: Array<{ jenis: string; status: string; diterima_at?: string | Date | null }>;
}

export interface AjukanKprSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  transaksiId: number;
  masterBanks: BankItem[];
  existingSubmissions: PengajuanKPRItem[];
  applicants?: ActiveApplicantOption[];
  canEdit?: boolean;
}

export function AjukanKprSheet({
  isOpen,
  onOpenChange,
  transaksiId,
  masterBanks,
  existingSubmissions,
  applicants = [],
  canEdit = true,
}: AjukanKprSheetProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [selectedBankId, setSelectedBankId] = useState<string>("");
  const [catatan, setCatatan] = useState("");

  // Otomatis mengikat ke pemohon aktif saat ini (tidak menggunakan dropdown)
  const activeApplicant = React.useMemo(() => {
    const list = applicants || [];
    return list.find((a) => a.status === "AKTIF" && a.is_primary) ?? list.find((a) => a.status === "AKTIF") ?? null;
  }, [applicants]);

  // Bank IDs yang tidak tersedia:
  // 1. Sudah pernah diajukan oleh pemohon aktif saat ini (termasuk status DITOLAK & DIBATALKAN - tidak boleh diulang)
  // 2. Sedang aktif berjalan pada bank tersebut
  const unavailableBankIds = React.useMemo(() => {
    const set = new Set<number>();
    for (const s of existingSubmissions) {
      if (
        activeApplicant &&
        (s.pemohon_transaksi_id === activeApplicant.id ||
          s.pemohon_transaksi?.id === activeApplicant.id)
      ) {
        set.add(s.bank_id);
      }
      if (s.status !== "DITOLAK" && s.status !== "DIBATALKAN") {
        set.add(s.bank_id);
      }
    }
    return set;
  }, [existingSubmissions, activeApplicant]);

  const availableBanks = masterBanks.filter((b) => !unavailableBankIds.has(b.id));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;

    if (!activeApplicant || activeApplicant.status !== "AKTIF") {
      toast.error("Tidak ada pemohon KPR aktif yang terdaftar.");
      return;
    }

    const bankIdNum = Number(selectedBankId);
    if (!bankIdNum || bankIdNum <= 0) {
      toast.error("Silakan pilih bank tujuan pengajuan.");
      return;
    }

    startTransition(async () => {
      const res = await ajukanKPR({
        transaksiId,
        pemohonTransaksiId: activeApplicant.id,
        bankId: bankIdNum,
        catatan: catatan.trim() || undefined,
      });

      if (res.success) {
        toast.success(res.message || "Pengajuan KPR berhasil diajukan.");
        onOpenChange(false);
        setSelectedBankId("");
        setCatatan("");
        router.refresh();
      } else {
        toast.error(res.error || "Gagal mengajukan KPR.");
      }
    });
  };

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="sm:max-w-md sm:side-right sm:h-full">
        <SheetHeader>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-deep-teal flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <SheetTitle>Ajukan KPR ke Bank</SheetTitle>
              {/* <SheetDescription>
                Pilih bank rekanan untuk mengajukan permohonan KPR konsumen.
                Pengajuan dapat dilakukan ke beberapa bank secara paralel.
              </SheetDescription> */}
            </div>
          </div>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          {/* Informasi Pemohon KPR Aktif (Read-Only Badge) */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-carbon-ink">
              Pemohon KPR Aktif
            </label>
            {activeApplicant ? (
              <div className="p-3 rounded-lg border border-teal-200 bg-teal-50/40 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-carbon-ink">
                      {activeApplicant.nama}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-teal-100 text-teal-800">
                      Pemohon Utama Aktif
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate mt-0.5">
                    NIK: {activeApplicant.nik}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800">
                Belum ada pemohon KPR berstatus aktif pada transaksi ini.
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-carbon-ink">
              Pilih Bank Rekanan <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedBankId}
              onChange={(e) => setSelectedBankId(e.target.value)}
              disabled={isPending || !canEdit}
              className="w-full h-10 px-3 rounded-lg border border-mist bg-white text-xs font-medium text-carbon-ink focus:border-deep-teal focus:ring-1 focus:ring-deep-teal outline-none"
            >
              <option value="">-- Pilih Bank --</option>
              {availableBanks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nama} {b.kode ? `(${b.kode})` : ""}
                </option>
              ))}
            </select>
            {availableBanks.length === 0 && (
              <p className="text-[11px] text-amber-700">
                Semua bank aktif sudah memiliki pengajuan yang sedang berjalan.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-carbon-ink">
              Catatan Pengajuan (Opsional)
            </label>
            <textarea
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Contoh: Pengajuan melalui cabang BTN Harapan Indah..."
              disabled={isPending || !canEdit}
              className="w-full p-2.5 rounded-lg border border-mist bg-white text-xs font-medium text-carbon-ink focus:border-deep-teal focus:ring-1 focus:ring-deep-teal outline-none"
            />
          </div>

          <SheetFooter className="pt-4 border-t border-mist flex flex-col sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
              className="w-full sm:w-auto text-xs"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={isPending || !selectedBankId || !canEdit}
              className="w-full sm:w-auto bg-deep-teal hover:bg-teal-700 text-white text-xs font-semibold"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Mengajukan...
                </>
              ) : (
                <>
                  <ArrowRight className="mr-1.5 h-3.5 w-3.5" />
                  Kirim Pengajuan
                </>
              )}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

