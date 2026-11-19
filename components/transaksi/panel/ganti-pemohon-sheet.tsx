"use client";

import React, { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import { UserCheck, AlertTriangle, CheckCircle2, Loader2, Info } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { gantiPemohonKPR } from "@/actions/pemohon.action";
import type { ActiveApplicantOption } from "@/components/transaksi/panel/ajukan-kpr-sheet";
import type { PengajuanKPRItem } from "@/components/forms/kpr-submission-section";
import type { StatusPernikahanType, StatusPekerjaanType } from "@/schemas/transaksi.schema";

interface GantiPemohonSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  transaksiId: number;
  currentApplicant: ActiveApplicantOption | null;
  existingSubmissions?: PengajuanKPRItem[];
  onSuccess?: () => void;
}

export function GantiPemohonSheet({
  isOpen,
  onOpenChange,
  transaksiId,
  currentApplicant,
  existingSubmissions = [],
  onSuccess,
}: GantiPemohonSheetProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [nama, setNama] = useState("");
  const [nik, setNik] = useState("");
  const [noHp, setNoHp] = useState("");
  const [email, setEmail] = useState("");
  const [alamat, setAlamat] = useState("");
  const [pekerjaan, setPekerjaan] = useState("");
  const [statusPernikahan, setStatusPernikahan] = useState<StatusPernikahanType | "">("");
  const [statusPekerjaan, setStatusPekerjaan] = useState<StatusPekerjaanType | "">("");

  // Submissions associated with the current applicant
  const applicantSubmissions = useMemo(() => {
    if (!currentApplicant) return [];
    return existingSubmissions.filter(
      (s) =>
        s.pemohon_transaksi_id === currentApplicant.id ||
        s.pemohon_transaksi?.id === currentApplicant.id
    );
  }, [existingSubmissions, currentApplicant]);

  // Check running submissions
  const runningSubmissions = useMemo(() => {
    return applicantSubmissions.filter(
      (s) => s.status !== "DITOLAK" && s.status !== "DIBATALKAN"
    );
  }, [applicantSubmissions]);

  // Penggantian diizinkan jika tidak ada pengajuan bank yang masih aktif berjalan
  const isEligible = runningSubmissions.length === 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentApplicant) {
      toast.error("Data pemohon saat ini tidak ditemukan.");
      return;
    }

    if (!isEligible) {
      toast.error("Masih ada pengajuan bank yang sedang berjalan. Penggantian belum diizinkan.");
      return;
    }

    if (!nama.trim() || nama.trim().length < 2) {
      toast.error("Nama pemohon baru minimal 2 karakter.");
      return;
    }

    if (!/^\d{16}$/.test(nik.trim())) {
      toast.error("NIK harus terdiri dari 16 digit angka.");
      return;
    }

    startTransition(async () => {
      const res = await gantiPemohonKPR({
        transaksiId,
        pemohonLamaId: currentApplicant.id,
        nama: nama.trim(),
        nik: nik.trim(),
        noHp: noHp.trim() || null,
        email: email.trim() || null,
        alamat: alamat.trim() || null,
        pekerjaan: pekerjaan.trim() || null,
        statusPernikahan: statusPernikahan || null,
        statusPekerjaan: statusPekerjaan || null,
      });

      if (res.success) {
        toast.success(res.message || "Pemohon KPR berhasil diganti.");
        onOpenChange(false);
        // Reset form
        setNama(""); setNik(""); setNoHp(""); setEmail("");
        setAlamat(""); setPekerjaan(""); setStatusPernikahan(""); setStatusPekerjaan("");

        router.refresh();
        onSuccess?.();
      } else {
        toast.error(res.error || "Gagal mengganti pemohon.");
      }
    });
  };

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-md p-0 flex flex-col h-[100dvh]"
      >
        <form onSubmit={handleSubmit} className="flex flex-col h-full overflow-hidden">

          {/* ─── HEADER ─── */}
          <SheetHeader className="p-4 sm:p-5 border-b border-mist bg-bone/30 shrink-0">
            <div className="flex items-center gap-1.5 text-deep-teal font-bold text-[10px] tracking-widest uppercase mb-1">
              <UserCheck className="w-3.5 h-3.5" />
              <span>Manajemen Pemohon</span>
            </div>
            <SheetTitle className="text-base sm:text-lg font-bold text-carbon-ink tracking-tight">
              Ganti Pemohon KPR
            </SheetTitle>
            <SheetDescription className="text-[11px] sm:text-xs text-slate leading-relaxed">
              Pemohon baru akan memulai proses KPR dari awal (pemberkasan ulang).
            </SheetDescription>
          </SheetHeader>

          {/* ─── SCROLLABLE BODY ─── */}
          <div className="p-4 sm:p-5 space-y-4 flex-1 overflow-y-auto overscroll-contain">

            {/* Info Pemohon Saat Ini & Status Kelayakan */}
            <div className={`p-3.5 rounded-xl border space-y-3 ${isEligible ? 'bg-emerald-50/30 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
              <div className="flex items-start justify-between gap-2 border-b border-mist/50 pb-2.5">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate block">Pemohon Aktif</span>
                  <span className="text-sm font-bold text-carbon-ink block mt-0.5">{currentApplicant?.nama || "-"}</span>
                  <span className="text-[10px] font-mono text-slate block mt-0.5">NIK: {currentApplicant?.nik || "-"}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate block">Pengajuan Bank</span>
                  <span className="text-sm font-bold text-carbon-ink block mt-0.5">{applicantSubmissions.length} Bank</span>
                </div>
              </div>

              {!isEligible ? (
                <div className="text-amber-900 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    <span>Pergantian Terkunci</span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] leading-relaxed opacity-90">
                    Selesaikan atau batalkan <strong>{runningSubmissions.length} pengajuan bank</strong> yang sedang berjalan sebelum mengganti nama pemohon.
                  </p>
                </div>
              ) : (
                <div className="text-emerald-900 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Pergantian Diizinkan</span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] leading-relaxed opacity-90">
                    Pemohon lama tidak memiliki pengajuan aktif. Anda dapat mendaftarkan identitas pemohon baru di bawah.
                  </p>
                </div>
              )}
            </div>

            {/* Form Input Pemohon Baru */}
            <div className={`space-y-3.5 pt-2 ${!isEligible ? "opacity-40 pointer-events-none grayscale-[50%]" : ""}`}>
              <div className="flex items-center gap-1.5 text-xs font-bold text-carbon-ink">
                <Info className="w-4 h-4 text-deep-teal" />
                <span>Identitas Pemohon Baru</span>
              </div>

              <div className="space-y-1">
                <label htmlFor="ganti-nama-baru" className="text-[11px] font-bold text-carbon-ink">
                  Nama Lengkap KTP <span className="text-rose-500">*</span>
                </label>
                <Input
                  id="ganti-nama-baru"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="text-xs h-10 bg-white"
                  required
                  disabled={!isEligible || isPending}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ganti-nik-baru" className="text-[11px] font-bold text-carbon-ink">
                  Nomor Induk Kependudukan (NIK) <span className="text-rose-500">*</span>
                </label>
                <Input
                  id="ganti-nik-baru"
                  value={nik}
                  onChange={(e) => setNik(e.target.value.replace(/\D/g, "").slice(0, 16))}
                  placeholder="16 Digit Angka"
                  maxLength={16}
                  inputMode="numeric"
                  className="text-xs h-10 font-mono bg-white"
                  required
                  disabled={!isEligible || isPending}
                />
              </div>

              {/* Grid 2 Kolom Responsif */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label htmlFor="ganti-nohp-baru" className="text-[11px] font-bold text-carbon-ink">No. WhatsApp</label>
                  <Input
                    id="ganti-nohp-baru"
                    value={noHp}
                    onChange={(e) => setNoHp(e.target.value.replace(/\D/g, ""))}
                    placeholder="0812..."
                    inputMode="tel"
                    className="text-xs h-10 font-mono bg-white"
                    disabled={!isEligible || isPending}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ganti-email-baru" className="text-[11px] font-bold text-carbon-ink">Email</label>
                  <Input
                    id="ganti-email-baru"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="text-xs h-10 bg-white"
                    disabled={!isEligible || isPending}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="ganti-pekerjaan-baru" className="text-[11px] font-bold text-carbon-ink">Profesi / Pekerjaan</label>
                <Input
                  id="ganti-pekerjaan-baru"
                  value={pekerjaan}
                  onChange={(e) => setPekerjaan(e.target.value)}
                  placeholder="Contoh: Karyawan BUMN"
                  className="text-xs h-10 bg-white"
                  disabled={!isEligible || isPending}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ganti-alamat-baru" className="text-[11px] font-bold text-carbon-ink">Alamat KTP</label>
                <Input
                  id="ganti-alamat-baru"
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  placeholder="Jl. Raya, RT/RW, Kelurahan..."
                  className="text-xs h-10 bg-white"
                  disabled={!isEligible || isPending}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 pb-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-carbon-ink">
                    Pernikahan <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={statusPernikahan}
                    onValueChange={(val) => setStatusPernikahan(val as StatusPernikahanType)}
                    disabled={!isEligible || isPending}
                  >
                    <SelectTrigger className="text-xs h-10 bg-white">
                      <SelectValue placeholder="Pilih..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MENIKAH">Menikah</SelectItem>
                      <SelectItem value="BELUM_MENIKAH">Belum Menikah</SelectItem>
                      <SelectItem value="CERAI">Cerai</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-carbon-ink">
                    Pekerjaan <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={statusPekerjaan}
                    onValueChange={(val) => setStatusPekerjaan(val as StatusPekerjaanType)}
                    disabled={!isEligible || isPending}
                  >
                    <SelectTrigger className="text-xs h-10 bg-white">
                      <SelectValue placeholder="Pilih..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TETAP">Pegawai Tetap</SelectItem>
                      <SelectItem value="TIDAK_TETAP">Wiraswasta/Kontrak</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

            </div>
          </div>

          {/* ─── STICKY FOOTER ─── */}
          <div className="p-4 border-t border-mist bg-white shrink-0 grid grid-cols-2 sm:flex sm:justify-end gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
              className="text-[13px] sm:text-xs h-10 sm:h-9 w-full sm:w-auto font-semibold border-mist text-graphite"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={isPending || !isEligible}
              className="bg-deep-teal hover:bg-teal-700 text-white text-[13px] sm:text-xs h-10 sm:h-9 font-bold shadow-2xs w-full sm:w-auto"
            >
              {isPending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Memproses
                </>
              ) : (
                "Simpan Pemohon"
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}