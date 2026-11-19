"use client";

import React, { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, AlertTriangle, Loader2, CheckCircle2 } from "lucide-react";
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
import { swapUnitTransaksi, getEligibleTransactionsForSwap } from "@/actions/unit-change.action";

export interface SwapUnitSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  currentTransaksi: {
    id: number;
    customerName: string;
    unit: {
      id: number;
      blok: string;
      tipe?: {
        nama?: string;
        kategori?: string;
      } | null;
    };
  };
  hasSp3k?: boolean;
  hasActiveSpr?: boolean;
  onSuccess?: () => void;
}

interface EligibleTransactionItem {
  id: number;
  tahap_detail: string;
  customer: {
    id: number;
    nama_ktp: string;
    nik: string;
  };
  unit: {
    id: number;
    blok: string;
    blok_nomor?: number;
    tipe?: {
      nama_tipe?: string;
      kategori?: string;
    };
  };
}

export function SwapUnitSheet({
  isOpen,
  onOpenChange,
  currentTransaksi,
  hasSp3k = false,
  hasActiveSpr = false,
  onSuccess,
}: SwapUnitSheetProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [eligibleList, setEligibleList] = useState<EligibleTransactionItem[]>([]);
  const [isLoadingEligible, setIsLoadingEligible] = useState(false);
  const [selectedTargetId, setSelectedTargetId] = useState<string>("");
  const [alasan, setAlasan] = useState("");

  useEffect(() => {
    if (isOpen) {
      setIsLoadingEligible(true);
      getEligibleTransactionsForSwap(currentTransaksi.id)
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setEligibleList(res.data as EligibleTransactionItem[]);
          }
        })
        .finally(() => {
          setIsLoadingEligible(false);
        });
    } else {
      setSelectedTargetId("");
      setAlasan("");
    }
  }, [isOpen, currentTransaksi.id]);

  const targetTrx = eligibleList.find((t) => String(t.id) === selectedTargetId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (hasSp3k) {
      toast.error("Transaksi ini telah memiliki persetujuan SP3K. Swap unit dilarang.");
      return;
    }

    const transaksiBId = parseInt(selectedTargetId, 10);
    if (!transaksiBId || isNaN(transaksiBId)) {
      toast.error("Silakan pilih transaksi target penukaran.");
      return;
    }

    if (!alasan.trim() || alasan.trim().length < 5) {
      toast.error("Alasan swap unit wajib diisi minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      const res = await swapUnitTransaksi({
        transaksiAId: currentTransaksi.id,
        transaksiBId,
        alasan: alasan.trim(),
      });

      if (res.success) {
        toast.success(res.message || "Swap unit antar transaksi berhasil diproses.");
        onOpenChange(false);
        if (onSuccess) onSuccess();
        router.refresh();
      } else {
        toast.error(res.error || "Gagal melakukan swap unit.");
      }
    });
  };

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto flex flex-col p-0">
        <SheetHeader className="p-5 border-b border-mist bg-bone/30">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div>
              <SheetTitle className="text-base font-bold text-carbon-ink">
                Swap Unit Antar Transaksi
              </SheetTitle>
              <SheetDescription className="text-xs text-slate">
                Tukar unit antara transaksi ini dengan transaksi aktif lain secara atomik.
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
                  <span className="font-bold block">Swap Unit Terkunci</span>
                  Transaksi ini telah memiliki persetujuan bank (SP3K). Swap unit tidak diizinkan.
                </div>
              </div>
            )}

            {/* SPR Warning */}
            <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="text-xs text-blue-900 leading-relaxed">
                <span className="font-bold block">Penomoran Dokumen SPR Baru</span>
                Jika salah satu atau kedua transaksi telah memiliki SPR aktif, SPR lama akan ditandai <strong>DIGANTIKAN</strong> dan SPR baru akan diterbitkan secara otomatis dengan rincian unit yang telah tertukar.
              </div>
            </div>

            {/* Perbandingan Pertukaran */}
            <div className="p-3.5 rounded-lg bg-bone/60 border border-mist space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-mist/80">
                <span className="text-[11px] font-bold text-carbon-ink uppercase tracking-wider">
                  Rincian Penukaran
                </span>
                <span className="text-[10px] text-slate font-mono">Bebas Tabrakan (2-Phase Lock)</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] text-slate block mb-0.5">Transaksi A (Saat Ini)</span>
                  <span className="font-mono font-bold text-sm text-carbon-ink block">
                    {currentTransaksi.unit.blok}
                  </span>
                  <span className="text-[11px] text-graphite block truncate font-medium">
                    {currentTransaksi.customerName}
                  </span>
                  <span className="text-[10px] text-slate block">
                    {currentTransaksi.unit.tipe?.nama || "-"}
                  </span>
                </div>

                <div className="border-l border-mist pl-3">
                  <span className="text-[10px] text-slate block mb-0.5">Transaksi B (Target Swap)</span>
                  {targetTrx ? (
                    <>
                      <span className="font-mono font-bold text-sm text-indigo-600 block">
                        {targetTrx.unit.blok}
                      </span>
                      <span className="text-[11px] text-graphite block truncate font-medium">
                        {targetTrx.customer.nama_ktp}
                      </span>
                      <span className="text-[10px] text-slate block">
                        {targetTrx.unit.tipe?.nama_tipe || "-"} ({targetTrx.unit.tipe?.kategori || "-"})
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-slate italic block mt-1">Pilih transaksi target...</span>
                  )}
                </div>
              </div>
            </div>

            {/* Select Transaksi Target */}
            <div className="space-y-1.5">
              <label htmlFor="pilih-target-swap" className="text-xs font-semibold text-carbon-ink block">
                Pilih Transaksi Target yang Akan Ditukar <span className="text-red-500">*</span>
              </label>

              {isLoadingEligible ? (
                <div className="h-10 flex items-center justify-center border border-mist rounded-md bg-bone/20 text-xs text-slate">
                  <Loader2 className="w-3.5 h-3.5 animate-spin mr-2 text-indigo-600" /> Memuat daftar transaksi...
                </div>
              ) : eligibleList.length === 0 ? (
                <div className="p-3 text-xs text-amber-800 bg-amber-50 rounded-md border border-amber-200">
                  Tidak ada transaksi lain yang memenuhi syarat (aktif dan belum memiliki SP3K) untuk di-swap.
                </div>
              ) : (
                <Select
                  value={selectedTargetId}
                  onValueChange={(val) => setSelectedTargetId(val ?? "")}
                  disabled={hasSp3k || isPending}
                >
                  <SelectTrigger id="pilih-target-swap" className="w-full text-xs">
                    <SelectValue placeholder="-- Pilih Transaksi Target --" />
                  </SelectTrigger>
                  <SelectContent>
                    {eligibleList.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)} className="text-xs">
                        <span className="font-mono font-bold">{t.unit.blok}</span> — {t.customer.nama_ktp} ({t.tahap_detail})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Alasan Swap */}
            <div className="space-y-1.5">
              <label htmlFor="alasan-swap-unit" className="text-xs font-semibold text-carbon-ink block">
                Alasan Penukaran Unit (Swap) <span className="text-red-500">*</span>
              </label>
              <textarea
                id="alasan-swap-unit"
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Contoh: Kesepakatan kedua konsumen untuk bertukar posisi kavling/blok..."
                rows={3}
                disabled={hasSp3k || isPending}
                className="w-full rounded-md border border-mist p-2.5 text-xs text-carbon-ink focus:outline-none focus:ring-1 focus:ring-indigo-600"
              />
              <span className="text-[10px] text-slate block">Minimal 5 karakter. Wajib dicatat untuk audit trail.</span>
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
              disabled={hasSp3k || isPending || !selectedTargetId || alasan.trim().length < 5}
              className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {isPending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                  Memproses Swap...
                </>
              ) : (
                <>
                  Swap Unit Sekarang <ArrowLeftRight className="w-3.5 h-3.5 ml-1.5" />
                </>
              )}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
