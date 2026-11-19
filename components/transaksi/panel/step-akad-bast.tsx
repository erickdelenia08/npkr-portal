"use client";

import React, { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Home,
  CheckCircle2,
  Calendar,
  SlidersHorizontal,
  Loader2,
  ArrowRight,
  Award,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StickyActionBar } from "./sticky-action-bar";
import {
  updateTransactionStatus,
  simpanJadwalTransaksi,
} from "@/actions/transaksi.action";
import { updateChecklistBAST } from "@/actions/bast.action";
import { todayWIB, toWibDay } from "@/lib/date/wib";
import type {
  TahapDetail,
  MetodeBayar,
  ItemBAST,
  StatusBAST,
} from "@/generated/prisma";
import type { PengajuanKPRItem } from "@/components/forms/kpr-submission-section";
import type { ChecklistBastPropItem } from "@/components/forms/dynamic-action-panel";

export interface BastItemDef {
  key: ItemBAST;
  title: string;
  description: string;
}

export const MASTER_BAST_ITEMS: BastItemDef[] = [
  {
    key: "PINTU",
    title: "Pintu",
    description:
      "Engsel, handle, dan kunci berfungsi normal, daun pintu menutup rapat dan presisi.",
  },
  {
    key: "JENDELA",
    title: "Jendela",
    description:
      "Kusen dan daun jendela terpasang rapi, menutup presisi, pengunci dan engsel berfungsi normal.",
  },
  {
    key: "DINDING",
    title: "Dinding",
    description:
      "Kerapihan hasil pengecatan (cat) rata, bebas retak rambut, serta pemasangan roster rapi dan presisi.",
  },
  {
    key: "LANTAI",
    title: "Lantai",
    description:
      "Permukaan terpasang rata, nat terisi penuh, tidak ada material yang kopong atau pecah.",
  },
  {
    key: "DAPUR",
    title: "Dapur",
    description:
      "Kondisi meja dapur (zink/bak cuci piring), kran air dapur, dan saluran pembuangan berfungsi baik.",
  },
  {
    key: "KAMAR_MANDI_WC",
    title: "Kamar Mandi / WC",
    description:
      "Closet, kran air, shower, dan floor drain berfungsi normal, kemiringan lantai pas sehingga air tidak menggenang.",
  },
  {
    key: "PLAFON",
    title: "Plafon",
    description:
      "Terpasang rapi, rata, tidak ada retak, pengecatan rata, dan bebas dari noda/bekas rembesan air.",
  },
  {
    key: "ATAP",
    title: "Atap",
    description:
      "Rangka kuat, penutup atap terpasang rapi, presisi, dan sudah dipastikan bebas dari kebocoran.",
  },
  {
    key: "LISTRIK",
    title: "Listrik",
    description:
      "Semua stop kontak, saklar, dan fiting lampu berfungsi normal, serta instalasi MCB aman.",
  },
  {
    key: "AIR",
    title: "Air",
    description:
      "Aliran dan debit air lancar, fungsi pompa air normal, instalasi pipa aman dan bebas dari kebocoran.",
  },
];

export interface StepAkadBastProps {
  transaksiId: number;
  leadId: number;
  version: number;
  metodeBayar: MetodeBayar;
  kategoriUnit: "SUBSIDI" | "KOMERSIL" | "KAVLING";
  currentTahapDetail: TahapDetail | string;
  isViewStepActive: boolean;
  canEdit?: boolean;
  initialNotaris?: string | null;
  initialTglAkad?: string | null;
  initialTglAjb?: string | null;
  initialTglBast?: string | null;
  initialRencanaBast?: string | null;
  initialPengajuanTerpilihId?: number | null;
  initialPengajuanKpr?: PengajuanKPRItem[];
  initialChecklistBast?: ChecklistBastPropItem[];
  onOpenOtherOptions: () => void;
  onReturnToActive: () => void;
}

/* ───────────────────────── small blocks ───────────────────────── */

const CARD = "bg-white rounded-xl border border-mist shadow-xs";
const INPUT =
  "w-full h-10 rounded-lg border border-mist bg-white px-3 md:text-md text-[12px] text-carbon-ink focus:border-deep-teal focus:outline-none disabled:bg-bone disabled:text-slate disabled:cursor-not-allowed";

function SummaryRow({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 sm:block sm:py-0">
      <dt className="md:text-xs text-[12px] text-slate shrink-0">{label}</dt>
      <dd
        className={`md:text-sm text-[11px] font-medium text-carbon-ink text-right sm:text-left sm:mt-0.5 wrap-break-word ${mono ? "font-mono" : ""
          }`}
      >
        {value}
      </dd>
    </div>
  );
}

/* ───────────────────────── main ───────────────────────── */

export function StepAkadBast({
  transaksiId,
  leadId,
  version,
  metodeBayar,
  kategoriUnit,
  currentTahapDetail,
  isViewStepActive,
  canEdit = true,
  initialNotaris,
  initialTglAkad,
  initialTglAjb,
  initialTglBast,
  initialRencanaBast,
  initialPengajuanTerpilihId,
  initialPengajuanKpr = [],
  initialChecklistBast = [],
  onOpenOtherOptions,
  onReturnToActive,
}: StepAkadBastProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isSavingJadwal, startJadwalTransition] = useTransition();

  const isCompleted = currentTahapDetail === "BAST";
  const isCancelled = currentTahapDetail === "BATAL";
  const isKavling = kategoriUnit === "KAVLING";
  const locked = !canEdit || isCompleted || isCancelled;
  const today = todayWIB();

  const [tglBast, setTglBast] = useState(
    initialTglBast ? toWibDay(initialTglBast) : today
  );
  const [rencanaBastAt, setRencanaBastAt] = useState(
    initialRencanaBast ? toWibDay(initialRencanaBast) : ""
  );
  const [lahanChecked, setLahanChecked] = useState(isCompleted);

  const [checklistMap, setChecklistMap] = useState<
    Record<ItemBAST, { status: StatusBAST }>
  >(() => {
    const map = {} as Record<ItemBAST, { status: StatusBAST }>;
    MASTER_BAST_ITEMS.forEach((def) => {
      const found = initialChecklistBast.find((x) => x.item === def.key);
      map[def.key] = { status: found?.status ?? "BELUM_LENGKAP" };
    });
    return map;
  });

  const [savingItems, setSavingItems] = useState<
    Partial<Record<ItemBAST, boolean>>
  >({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const bankTerpilih = useMemo(() => {
    if (initialPengajuanTerpilihId) {
      return initialPengajuanKpr.find((p) => p.id === initialPengajuanTerpilihId);
    }
    return initialPengajuanKpr.find((p) => p.status === "SP3K");
  }, [initialPengajuanKpr, initialPengajuanTerpilihId]);

  const tglAkadDisplay = initialTglAkad
    ? toWibDay(initialTglAkad)
    : initialTglAjb
      ? toWibDay(initialTglAjb)
      : "-";

  const total = MASTER_BAST_ITEMS.length;
  const lengkapCount = useMemo(
    () =>
      MASTER_BAST_ITEMS.filter((i) => checklistMap[i.key]?.status === "LENGKAP")
        .length,
    [checklistMap]
  );

  const isFormComplete = isKavling ? lahanChecked : lengkapCount === total;

  /* ── handlers ── */

  const handleToggleItem = async (key: ItemBAST) => {
    if (locked || isPending || savingItems[key]) return;

    const prevItem = checklistMap[key] || { status: "BELUM_LENGKAP" as StatusBAST };
    const newStatus: StatusBAST =
      prevItem.status === "LENGKAP" ? "BELUM_LENGKAP" : "LENGKAP";

    // optimistic
    setChecklistMap((p) => ({ ...p, [key]: { status: newStatus } }));
    setSavingItems((p) => ({ ...p, [key]: true }));

    try {
      const res = await updateChecklistBAST({
        transaksiId,
        item: key,
        status: newStatus,
      });
      if (!res.success) {
        setChecklistMap((p) => ({ ...p, [key]: prevItem }));
        toast.error(res.error || "Gagal memperbarui checklist serah terima.");
      }
      // sukses: tanpa toast, indikator per baris sudah cukup
    } catch (err: unknown) {
      setChecklistMap((p) => ({ ...p, [key]: prevItem }));
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setSavingItems((p) => ({ ...p, [key]: false }));
    }
  };

  const handleSaveRencana = () => {
    if (!canEdit) return;
    startJadwalTransition(async () => {
      try {
        const res = await simpanJadwalTransaksi({
          transaksiId,
          version,
          rencanaBastAt: rencanaBastAt || null,
        });
        if (!res.success) {
          toast.error(res.error || "Gagal menyimpan rencana BAST.");
          return;
        }
        toast.success(res.message || "Rencana tanggal BAST disimpan.");
        router.refresh();
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  };

  const handleExecuteBast = () => {
    setConfirmOpen(false);
    startTransition(async () => {
      try {
        const res = await updateTransactionStatus({
          transaksiId,
          leadId,
          tahapDetail: "BAST",
          fromDetail: currentTahapDetail as TahapDetail,
          version,
          tglBast: tglBast || null,
          lahanConfirmed: isKavling ? lahanChecked : null,
        });
        if (!res.success) {
          toast.error(res.error || "Gagal menyelesaikan serah terima (BAST).");
          return;
        }
        toast.success(
          res.message || "Serah terima (BAST) selesai. Transaksi tuntas."
        );
        router.refresh();
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  };

  /* ── render ── */

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Banner selesai */}
      {isCompleted && (
        <div className="flex items-start gap-3 p-3.5 sm:p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-950">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold">Transaksi selesai</h3>
            <p className="text-xs text-emerald-900 mt-0.5 leading-relaxed">
              Unit sudah diserahterimakan kepada konsumen. Semua tahapan transaksi tuntas.
            </p>
          </div>
        </div>
      )}

      {/* Realisasi Akad */}
      <section className={`${CARD} p-4 sm:p-5`}>
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-mist/70">
          <h3 className="text-sm font-bold text-carbon-ink flex items-center gap-2 min-w-0">
            <Award className="w-4 h-4 text-deep-teal shrink-0" />
            <span className="truncate">Realisasi Akad</span>
          </h3>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Terlaksana
          </span>
        </div>

        <dl className="mt-1 sm:mt-3 divide-y divide-mist/60 sm:divide-y-0 sm:grid sm:grid-cols-3 sm:gap-4">
          <SummaryRow label="Tanggal" value={tglAkadDisplay} />
          <SummaryRow label="Notaris / PPAT" value={initialNotaris || "-"} />
          <SummaryRow
            label={metodeBayar === "KPR" ? "Bank pembiaya" : "Skema"}
            value={
              metodeBayar === "KPR"
                ? bankTerpilih?.bank.nama || "Bank SP3K"
                : metodeBayar
            }
          />
        </dl>
      </section>

      {/* Verifikasi fisik */}
      <section className={`${CARD} p-4 sm:p-5 space-y-4`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-carbon-ink flex items-center gap-2">
              <Home className="w-4 h-4 text-deep-teal shrink-0" />
              Verifikasi fisik unit
            </h3>
            <p className="text-xs text-slate mt-1 leading-snug">
              {isKavling
                ? "Konfirmasi patok batas dan akses kavling."
                : "Centang tiap item setelah diperiksa. Semua harus lengkap sebelum BAST."}
            </p>
          </div>
          <span
            className={`px-2 py-1 rounded-md text-xs font-bold border shrink-0 tabular-nums ${isFormComplete
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-bone text-graphite border-mist"
              }`}
          >
            {isKavling
              ? lahanChecked
                ? "Terkonfirmasi"
                : "Belum"
              : `${lengkapCount}/${total}`}
          </span>
        </div>

        {isKavling ? (
          <label
            htmlFor="bast-kavling-check"
            className={`flex items-start gap-3 p-3.5 rounded-xl border min-h-14 transition-colors ${lahanChecked ? "border-emerald-200 bg-emerald-50/40" : "border-mist bg-white"
              } ${locked ? "cursor-default" : "cursor-pointer hover:bg-bone/40"}`}
          >
            <input
              id="bast-kavling-check"
              type="checkbox"
              checked={lahanChecked}
              disabled={locked || isPending}
              onChange={(e) => setLahanChecked(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 rounded text-deep-teal focus:ring-deep-teal disabled:opacity-60"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-carbon-ink">
                Serah terima fisik lahan kavling
              </span>
              <span className="block text-xs text-slate leading-snug mt-0.5">
                Patok batas sudah diverifikasi di lapangan bersama konsumen.
              </span>
            </span>
          </label>
        ) : (
          <div className="space-y-3">
            <div
              role="progressbar"
              aria-label="Progres verifikasi fisik"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={lengkapCount}
              className="h-1.5 rounded-full bg-mist overflow-hidden"
            >
              <div
                className="h-full bg-emerald-600 transition-all"
                style={{ width: `${(lengkapCount / total) * 100}%` }}
              />
            </div>

            <ul className="divide-y divide-mist rounded-xl border border-mist overflow-hidden">
              {MASTER_BAST_ITEMS.map((item) => {
                const isLengkap = checklistMap[item.key]?.status === "LENGKAP";
                const isSavingThis = Boolean(savingItems[item.key]);

                return (
                  <li key={item.key}>
                    <label
                      className={`flex items-start gap-3 px-3.5 py-3 min-h-14 transition-colors ${isLengkap ? "bg-emerald-50/40" : "bg-white"
                        } ${locked ? "cursor-default" : "cursor-pointer hover:bg-bone/40"}`}
                    >
                      <input
                        type="checkbox"
                        checked={isLengkap}
                        disabled={locked || isPending || isSavingThis}
                        onChange={() => handleToggleItem(item.key)}
                        className="mt-0.5 size-5 shrink-0 rounded text-deep-teal focus:ring-deep-teal disabled:opacity-60"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs md:text-sm font-semibold text-carbon-ink">
                          {item.title}
                        </span>
                        <span className="block text-[11px] md:text-xs text-slate leading-snug mt-0.5">
                          {item.description}
                        </span>
                      </span>
                      {isSavingThis && (
                        <Loader2 className="w-4 h-4 mt-0.5 animate-spin text-steel shrink-0" />
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Jadwal */}
      {!isCompleted && (
        <section className={`${CARD} p-4 sm:p-5 space-y-4`}>
          <h3 className="text-sm font-bold text-carbon-ink flex items-center gap-2">
            <Calendar className="w-4 h-4 text-deep-teal" />
            Jadwal serah terima
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 max-w-xl">
            {/* Rencana */}
            <div className="space-y-1.5">
              <label htmlFor="fld-rencanaBast" className="block text-xs font-semibold text-carbon-ink">
                Rencana tanggal BAST
              </label>
              <div className="flex gap-2">
                <input
                  id="fld-rencanaBast"
                  type="date"
                  value={rencanaBastAt}
                  disabled={!canEdit || isPending || isSavingJadwal}
                  onChange={(e) => setRencanaBastAt(e.target.value)}
                  className={INPUT}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!canEdit || isPending || isSavingJadwal}
                  onClick={handleSaveRencana}
                  className="h-10 px-3 text-xs border-mist text-graphite shrink-0"
                >
                  {isSavingJadwal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Simpan"}
                </Button>
              </div>
            </div>

            {/* Aktual */}
            <div className="space-y-1.5">
              <label htmlFor="fld-tglBast" className="block text-xs font-semibold text-carbon-ink">
                Tanggal BAST aktual <span className="text-rose-600">*</span>
              </label>
              <input
                id="fld-tglBast"
                type="date"
                max={today}
                value={tglBast}
                disabled={!canEdit || isPending || !isFormComplete}
                onChange={(e) => setTglBast(e.target.value)}
                className={INPUT}
              />
              {!isFormComplete && (
                <p className="text-[11px] text-slate">
                  Aktif setelah verifikasi fisik lengkap.
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={confirmOpen}
        pending={isPending}
        title="Selesaikan serah terima (BAST)?"
        description={
          <div className="space-y-2 text-xs text-graphite">
            <p>
              Setelah BAST disimpan, transaksi berstatus{" "}
              <strong className="text-carbon-ink font-bold">SELESAI</strong> dan tidak bisa diubah lagi.
            </p>
            <p>
              Pastikan serah terima fisik dan penandatanganan Berita Acara sudah dilakukan bersama konsumen.
            </p>
          </div>
        }
        confirmLabel="Ya, selesaikan BAST"
        tone="default"
        onConfirm={handleExecuteBast}
        onCancel={() => setConfirmOpen(false)}
      />

      <StickyActionBar
        statusText={
          isCompleted ? (
            <span className="text-emerald-700 font-medium">✓ Transaksi selesai</span>
          ) : isFormComplete ? (
            <span className="text-emerald-700 font-medium">
              ✓ Verifikasi lengkap{isKavling ? "" : ` (${lengkapCount}/${total})`}
            </span>
          ) : (
            <span className="text-amber-700 font-medium">
              {isKavling
                ? "Konfirmasi lahan belum dicentang"
                : `${total - lengkapCount} item belum lengkap`}
            </span>
          )
        }
        secondaryAction={
          canEdit && !isCompleted && !isCancelled ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Opsi lain"
              onClick={onOpenOtherOptions}
              className="h-9 w-9 p-0 text-graphite border-mist"
            >
              <SlidersHorizontal className="w-4 h-4 text-steel" />
            </Button>
          ) : null
        }
      >
        {isViewStepActive ? (
          canEdit && !isCompleted && !isCancelled ? (
            <Button
              type="button"
              size="sm"
              disabled={!isFormComplete || !tglBast || isPending}
              onClick={() => setConfirmOpen(true)}
              className="bg-deep-teal hover:bg-teal-900 text-white text-xs h-9 font-semibold gap-1.5 shadow-2xs disabled:opacity-50"
            >
              {isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Home className="w-3.5 h-3.5" />
              )}
              <span>Selesaikan BAST</span>
            </Button>
          ) : null
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={onReturnToActive}
            className="bg-deep-teal hover:bg-teal-900 text-white text-xs h-9 font-semibold gap-1.5 shadow-2xs"
          >
            <span>Kembali ke tahap aktif</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        )}
      </StickyActionBar>
    </div>
  );
}