"use client";

import React, { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Home, AlertTriangle, ArrowRight, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { gantiUnitTransaksi, getAvailableUnitsForChange } from "@/actions/unit-change.action";

export interface GantiUnitSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  transaksiId: number;
  currentUnit: {
    id: number;
    blok: string;
    tipe?: {
      nama?: string;
      kategori?: string;
    } | null;
  };
  hasSp3k?: boolean;
  hasActiveSpr?: boolean;
  onSuccess?: () => void;
}

interface AvailableUnitItem {
  id: number;
  blok: string;
  blok_nomor?: number;
  tipe: {
    nama_tipe: string;
    kategori: string;
  };
}

export function GantiUnitSheet({
  isOpen,
  onOpenChange,
  transaksiId,
  currentUnit,
  hasSp3k = false,
  hasActiveSpr = false,
  onSuccess,
}: GantiUnitSheetProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [availableUnits, setAvailableUnits] = useState<AvailableUnitItem[]>([]);
  const [isLoadingUnits, setIsLoadingUnits] = useState(false);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [alasan, setAlasan] = useState("");

  useEffect(() => {
    if (isOpen) {
      setIsLoadingUnits(true);
      getAvailableUnitsForChange()
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setAvailableUnits(res.data as AvailableUnitItem[]);
          }
        })
        .finally(() => {
          setIsLoadingUnits(false);
        });
    } else {
      setSelectedUnitId("");
      setAlasan("");
    }
  }, [isOpen]);

  const selectedUnit = availableUnits.find((u) => String(u.id) === selectedUnitId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (hasSp3k) {
      toast.error("Transaksi ini telah memiliki persetujuan SP3K. Pergantian unit dilarang.");
      return;
    }

    const unitBaruId = parseInt(selectedUnitId, 10);
    if (!unitBaruId || isNaN(unitBaruId)) {
      toast.error("Silakan pilih unit baru tujuan.");
      return;
    }

    if (!alasan.trim() || alasan.trim().length < 5) {
      toast.error("Alasan pergantian unit wajib diisi minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      const res = await gantiUnitTransaksi({
        transaksiId,
        unitBaruId,
        alasan: alasan.trim(),
      });

      if (res.success) {
        toast.success(res.message || "Pergantian unit berhasil diproses.");
        onOpenChange(false);
        if (onSuccess) onSuccess();
        router.refresh();
      } else {
        toast.error(res.error || "Gagal mengganti unit transaksi.");
      }
    });
  };

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto flex flex-col p-0">
        <SheetHeader className="p-5 border-b border-mist bg-bone/30">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-deep-teal flex items-center justify-center shrink-0">
              <Home className="w-4 h-4" />
            </div>
            <div>
              <SheetTitle className="text-base font-bold text-carbon-ink">
                Pergantian Unit Transaksi
              </SheetTitle>
              <SheetDescription className="text-xs text-slate">
                Pindahkan transaksi ke unit lain yang masih berstatus Available.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col justify-between p-5 space-y-5">
          <div className="space-y-4">
            {/* SP3K Hard Guard Warning */}
            {hasSp3k && (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 leading-relaxed">
                  <span className="font-bold block">Pergantian Unit Terkunci</span>
                  Transaksi ini telah memiliki persetujuan bank (SP3K). Pergantian unit tidak diizinkan sebelum SP3K dibatalkan.
                </div>
              </div>
            )}

            {/* SPR Warning */}
            {hasActiveSpr && (
              <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div className="text-xs text-blue-900 leading-relaxed">
                  <span className="font-bold block">Surat Pemesanan Rumah (SPR) Aktif</span>
                  SPR saat ini akan otomatis ditandai <strong>DIGANTIKAN</strong> dan dokumen SPR baru bernomor resmi akan diterbitkan dengan rincian unit baru.
                </div>
              </div>
            )}

            {/* Perbandingan Unit Lama vs Unit Baru */}
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-bone/60 border border-mist">
              <div>
                <span className="text-[11px] text-slate block mb-1">Unit Saat Ini</span>
                <span className="font-mono font-bold text-sm text-carbon-ink block">
                  {currentUnit.blok}
                </span>
                <span className="text-[11px] text-graphite block truncate">
                  {currentUnit.tipe?.nama || "-"}
                </span>
              </div>

              <div className="border-l border-mist pl-3">
                <span className="text-[11px] text-slate block mb-1">Unit Tujuan</span>
                {selectedUnit ? (
                  <>
                    <span className="font-mono font-bold text-sm text-deep-teal block">
                      {selectedUnit.blok}
                    </span>
                    <span className="text-[11px] text-graphite block truncate">
                      {selectedUnit.tipe.nama_tipe} ({selectedUnit.tipe.kategori})
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-slate italic block mt-1">Pilih unit...</span>
                )}
              </div>
            </div>

            {/* Select Unit Baru */}
            <div className="space-y-1.5">
              <label htmlFor="pilih-unit-baru" className="text-xs font-semibold text-carbon-ink block">
                Pilih Unit Baru yang Tersedia <span className="text-red-500">*</span>
              </label>

              {isLoadingUnits ? (
                <div className="h-10 flex items-center justify-center border border-mist rounded-md bg-bone/20 text-xs text-slate">
                  <Loader2 className="w-3.5 h-3.5 animate-spin mr-2 text-deep-teal" /> Memuat unit tersedia...
                </div>
              ) : availableUnits.length === 0 ? (
                <div className="p-3 text-xs text-amber-800 bg-amber-50 rounded-md border border-amber-200">
                  Tidak ada unit berstatus Available saat ini.
                </div>
              ) : (
                <Select
                  value={selectedUnitId}
                  onValueChange={(val) => setSelectedUnitId(val ?? "")}
                  disabled={hasSp3k || isPending}
                >
                  <SelectTrigger id="pilih-unit-baru" className="w-full text-xs">
                    <SelectValue placeholder="-- Pilih Unit Baru --" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableUnits.map((u) => (
                      <SelectItem key={u.id} value={String(u.id)} className="text-xs">
                        <span className="font-mono font-bold">{u.blok}</span> — {u.tipe.nama_tipe} ({u.tipe.kategori})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Alasan Pergantian */}
            <div className="space-y-1.5">
              <label htmlFor="alasan-ganti-unit" className="text-xs font-semibold text-carbon-ink block">
                Alasan Pergantian Unit <span className="text-red-500">*</span>
              </label>
              <textarea
                id="alasan-ganti-unit"
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Contoh: Konsumen menginginkan tipe yang lebih besar / posisi hook..."
                rows={3}
                disabled={hasSp3k || isPending}
                className="w-full rounded-md border border-mist p-2.5 text-xs text-carbon-ink focus:outline-none focus:ring-1 focus:ring-deep-teal"
              />
              <span className="text-[10px] text-slate block">Minimal 5 karakter. Wajib diisi untuk audit trail.</span>
            </div>
          </div>

          <SheetFooter className="pt-4 border-t border-mist flex flex-row items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Batal
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={hasSp3k || isPending || !selectedUnitId || alasan.trim().length < 5}
              className="text-xs bg-deep-teal hover:bg-deep-teal/90 text-white"
            >
              {isPending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                  Memproses...
                </>
              ) : (
                <>
                  Ganti Unit <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                </>
              )}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
