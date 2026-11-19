"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Info, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { verifyDokumenTransaksi } from "@/actions/transaksi.action";
import {
  type DocumentRuleItem,
  summarizeDocuments,
} from "@/lib/transaksi/document-rules";
import { todayWIB } from "@/lib/date/wib";
import type { JenisDokumen } from "@/generated/prisma";

export interface DokumenInfoItem {
  jenis: string;
  diterima_at: string | null;
}

export interface DocumentChecklistProps {
  transaksiId: number;
  documents: DocumentRuleItem[];
  verifiedKeys: string[];
  dokumenInfo?: DokumenInfoItem[];
  canEdit?: boolean;
  isReadOnlyState?: boolean;
  pemohonTransaksiId?: number;
  pengajuanId?: number;
  onDocsChanged?: (verifiedKeys: string[]) => void;
  /** Lanjutan kalimat "sebelum ...", contoh: "diajukan ke bank". */
  nextStepPhrase?: string;
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

type Tier = "PEMOHON" | "BANK" | "TRANSAKSI";
type FlagMap = Record<string, boolean>;

const EMPTY_INFO: DokumenInfoItem[] = [];

const tierOf = (doc: DocumentRuleItem): Tier =>
  (doc.tier as Tier | undefined) || "TRANSAKSI";

const uniqueKeyOf = (doc: {
  key: string;
  uniqueKey?: string;
  pengajuanId?: number;
}) => doc.uniqueKey || (doc.pengajuanId ? `${doc.key}_${doc.pengajuanId}` : doc.key);

// Dokumen tier BANK hanya memakai key unik per pengajuan; tier lain juga memakai key biasa.
const keysOf = (doc: DocumentRuleItem): string[] => {
  const unique = uniqueKeyOf(doc);
  return tierOf(doc) === "BANK" ? [unique] : Array.from(new Set([unique, doc.key]));
};

const isDone = (doc: DocumentRuleItem, set: Set<string>): boolean =>
  tierOf(doc) === "BANK"
    ? set.has(uniqueKeyOf(doc))
    : set.has(uniqueKeyOf(doc)) || set.has(doc.key);

const buildDatesMap = (items: DokumenInfoItem[]) => {
  const map: Record<string, string | null> = {};
  for (const item of items) map[item.jenis] = item.diterima_at;
  return map;
};

const setFlag = (
  setter: React.Dispatch<React.SetStateAction<FlagMap>>,
  keys: string[],
  value: boolean
) =>
  setter((prev) => {
    const next = { ...prev };
    for (const k of keys) next[k] = value;
    return next;
  });

const formatDateId = (iso: string): string => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
};

const openDatePicker = (event: React.MouseEvent<HTMLInputElement>) => {
  const input = event.currentTarget as HTMLInputElement & {
    showPicker?: () => void;
  };
  try {
    input.showPicker?.();
  } catch {
    // Browser tanpa showPicker: input tetap bisa dipakai secara native.
  }
};

// --------------------------------------------------
// Row
// --------------------------------------------------

interface DocumentRowProps {
  doc: DocumentRuleItem;
  checked: boolean;
  saving: boolean;
  saved: boolean;
  date: string;
  interactive: boolean;
  infoOpen: boolean;
  today: string;
  onToggle: () => void;
  onToggleInfo: () => void;
  onDateChange: (value: string) => void;
}

function DocumentRow({
  doc,
  checked,
  saving,
  saved,
  date,
  interactive,
  infoOpen,
  today,
  onToggle,
  onToggleInfo,
  onDateChange,
}: DocumentRowProps) {
  const inputId = `doc-${uniqueKeyOf(doc)}`;

  // Berkas wajib tidak diberi label; hanya pengecualian yang ditandai.
  const note = checked
    ? null
    : doc.gate === "AKAD"
      ? "Boleh menyusul, wajib sebelum akad"
      : doc.gate === "PENGAJUAN"
        ? null
        : "Tidak wajib";

  return (
    <li>
      <div className="flex items-start">
        <label
          htmlFor={inputId}
          className={`flex min-w-0 flex-1 items-start gap-3 pl-4 pr-2 pt-3.5 ${checked ? "pb-1" : "pb-3.5"
            } ${interactive ? "cursor-pointer" : "cursor-not-allowed"}`}
        >
          <input
            id={inputId}
            type="checkbox"
            checked={checked}
            disabled={!interactive || saving}
            onChange={onToggle}
            className="mt-0.5 size-5 shrink-0 rounded border-mist accent-deep-teal disabled:cursor-not-allowed"
          />
          <span className="min-w-0">
            <span
              className={`block text-xs md:text-sm leading-snug ${checked ? "text-slate" : "text-carbon-ink"
                }`}
            >
              {doc.label}
            </span>
            {note && (
              <span
                className={`mt-0.5 block text-[10px] md:text-xs ${doc.gate === "AKAD" ? "text-amber-700" : "text-slate"
                  }`}
              >
                {note}
              </span>
            )}
          </span>
        </label>

        <div className="flex shrink-0 items-center gap-1 pr-2 pt-1.5">
          {saving && (
            <Loader2
              role="status"
              aria-label="Menyimpan"
              className="size-4 animate-spin text-slate"
            />
          )}
          {saved && !saving && (
            <span
              role="status"
              className="inline-flex items-center gap-1 text-xs text-emerald-700"
            >
              <Check className="size-3.5" aria-hidden />
              <span className="sr-only sm:not-sr-only">Tersimpan</span>
            </span>
          )}
          {doc.description && (
            <button
              type="button"
              onClick={onToggleInfo}
              aria-expanded={infoOpen}
              aria-label={`Keterangan: ${doc.label}`}
              className="flex size-10 items-center justify-center rounded-lg text-slate hover:bg-bone hover:text-deep-teal focus-visible:outline-2 focus-visible:outline-deep-teal"
            >
              <Info className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </div>
      {/* 
      {checked && (
        <div className="flex items-center gap-1 pb-3 pl-12 pr-4 text-xs text-slate">
          <span>Diterima {formatDateId(date)}</span>
          {interactive && (
            <label className="relative inline-flex min-h-8 cursor-pointer items-center px-1.5 font-medium text-deep-teal underline underline-offset-2">
              Ubah
              <input
                type="date"
                max={today}
                value={date}
                disabled={saving}
                aria-label={`Tanggal ${doc.label} diterima`}
                onChange={(e) => onDateChange(e.target.value)}
                onClick={openDatePicker}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
            </label>
          )}
        </div>
      )} */}

      {infoOpen && doc.description && (
        <p className="mb-3 ml-12 mr-4 rounded-lg bg-bone px-3 py-2 text-xs leading-relaxed text-graphite">
          {doc.description}
        </p>
      )}
    </li>
  );
}

// --------------------------------------------------
// Checklist
// --------------------------------------------------

export function DocumentChecklist({
  transaksiId,
  documents,
  verifiedKeys: initialVerifiedKeys,
  dokumenInfo = EMPTY_INFO,
  canEdit = true,
  isReadOnlyState = false,
  pemohonTransaksiId,
  onDocsChanged,
  nextStepPhrase = "lanjut ke tahap berikutnya",
}: DocumentChecklistProps) {
  const router = useRouter();
  const baseId = useId();
  const today = todayWIB();
  const isInteractive = canEdit && !isReadOnlyState;

  const [verifiedSet, setVerifiedSet] = useState<Set<string>>(
    () => new Set(initialVerifiedKeys)
  );
  const [datesMap, setDatesMap] = useState<Record<string, string | null>>(() =>
    buildDatesMap(dokumenInfo)
  );
  const [savingKeys, setSavingKeys] = useState<FlagMap>({});
  const [savedKeys, setSavedKeys] = useState<FlagMap>({});
  const [filter, setFilter] = useState<"ALL" | "UNVERIFIED">("ALL");
  const [infoOpen, setInfoOpen] = useState<FlagMap>({});

  const pendingRef = useRef(0);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDocsChangedRef = useRef(onDocsChanged);
  const verifiedRef = useRef(verifiedSet);

  useEffect(() => {
    onDocsChangedRef.current = onDocsChanged;
    verifiedRef.current = verifiedSet;
  });

  // Sinkron dari server hanya saat tidak ada simpanan yang masih berjalan,
  // supaya centang yang baru diketuk tidak "berkedip" kembali.
  useEffect(() => {
    if (pendingRef.current > 0) return;
    setVerifiedSet(new Set(initialVerifiedKeys));
  }, [initialVerifiedKeys]);

  useEffect(() => {
    if (pendingRef.current > 0) return;
    setDatesMap(buildDatesMap(dokumenInfo));
  }, [dokumenInfo]);

  // Beri tahu induk (di effect, bukan di dalam state updater).
  useEffect(() => {
    onDocsChangedRef.current?.(Array.from(verifiedSet));
  }, [verifiedSet]);

  // ── Grup ──
  const groups = useMemo(() => {
    const map = new Map<string, DocumentRuleItem[]>();
    for (const doc of documents) {
      const name = doc.group || "Dokumen Lainnya";
      if (!map.has(name)) map.set(name, []);
      map.get(name)!.push(doc);
    }
    return Array.from(map, ([name, items]) => ({ name, items }));
  }, [documents]);

  // Grup yang masih ada berkas wajib kosong terbuka di awal. Nilainya dibekukan
  // supaya grup tidak menutup sendiri saat berkas terakhir dicentang.
  const [openGroups, setOpenGroups] = useState<FlagMap>(() => {
    const initial: FlagMap = {};
    const set = new Set(initialVerifiedKeys);
    for (const g of groups) {
      initial[g.name] = g.items.some((d) => d.required && !isDone(d, set));
    }
    return initial;
  });

  useEffect(() => {
    setOpenGroups((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const g of groups) {
        if (!(g.name in next)) {
          next[g.name] = g.items.some(
            (d) => d.required && !isDone(d, verifiedRef.current)
          );
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [groups]);

  // ── Penyimpanan ──
  const updateVerified = (keys: string[], checked: boolean) =>
    setVerifiedSet((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (checked) next.add(k);
        else next.delete(k);
      }
      return next;
    });

  const updateDates = (keys: string[], value: string | null) =>
    setDatesMap((prev) => {
      const next = { ...prev };
      for (const k of keys) next[k] = value;
      return next;
    });

  const scheduleRefresh = () => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => router.refresh(), 1200);
  };

  const persist = (
    doc: DocumentRuleItem,
    payload: { checked: boolean; date: string | null },
    rollback: () => void,
    fallbackMessage: string
  ) => {
    const tier = tierOf(doc);
    const keys = keysOf(doc);

    pendingRef.current += 1;
    queueRef.current = queueRef.current.then(async () => {
      try {
        const res = await verifyDokumenTransaksi({
          transaksiId,
          jenis: doc.key as JenisDokumen,
          status: payload.checked ? "SUDAH" : "BELUM",
          tier,
          pemohonId: tier === "PEMOHON" ? pemohonTransaksiId : undefined,
          pengajuanId: tier === "BANK" ? doc.pengajuanId : undefined,
          diterimaAt: payload.date,
        });
        if (!res.success) throw new Error(res.error || fallbackMessage);

        setFlag(setSavingKeys, keys, false);
        setFlag(setSavedKeys, keys, true);
        window.setTimeout(() => setFlag(setSavedKeys, keys, false), 1800);
        scheduleRefresh();
      } catch (err) {
        rollback();
        setFlag(setSavingKeys, keys, false);
        toast.error(err instanceof Error ? err.message : fallbackMessage);
      } finally {
        pendingRef.current -= 1;
      }
    });
  };

  const guardBankDoc = (doc: DocumentRuleItem): boolean => {
    if (tierOf(doc) === "BANK" && !doc.pengajuanId) {
      toast.error("Berkas bank baru bisa dicentang setelah pengajuan ke bank dibuat.");
      return false;
    }
    return true;
  };

  const toggleDoc = (doc: DocumentRuleItem) => {
    if (!isInteractive || !guardBankDoc(doc)) return;

    const keys = keysOf(doc);
    const itemKey = uniqueKeyOf(doc);
    const wasChecked = isDone(doc, verifiedSet);
    const nextChecked = !wasChecked;
    const previousDate =
      datesMap[itemKey] ||
      (tierOf(doc) !== "BANK" ? datesMap[doc.key] : null) ||
      null;
    const nextDate = nextChecked ? previousDate || today : null;

    updateVerified(keys, nextChecked);
    updateDates(keys, nextDate);
    setFlag(setSavingKeys, keys, true);

    persist(
      doc,
      { checked: nextChecked, date: nextDate },
      () => {
        updateVerified(keys, wasChecked);
        updateDates(keys, wasChecked ? previousDate : null);
      },
      "Gagal menyimpan perubahan berkas."
    );
  };

  const changeDate = (doc: DocumentRuleItem, newDate: string) => {
    if (!isInteractive || !newDate || !guardBankDoc(doc)) return;
    if (!isDone(doc, verifiedSet)) return;

    const keys = keysOf(doc);
    const itemKey = uniqueKeyOf(doc);
    const previousDate =
      datesMap[itemKey] ||
      (tierOf(doc) !== "BANK" ? datesMap[doc.key] : null) ||
      null;

    updateDates(keys, newDate);
    setFlag(setSavingKeys, keys, true);

    persist(
      doc,
      { checked: true, date: newDate },
      () => updateDates(keys, previousDate),
      "Gagal menyimpan tanggal diterima."
    );
  };

  // ── Ringkasan ──
  const summary = useMemo(
    () => summarizeDocuments(documents, Array.from(verifiedSet)),
    [documents, verifiedSet]
  );
  const notDoneCount = documents.filter((d) => !isDone(d, verifiedSet)).length;

  const wajibDone = summary.pengajuan.done;
  const wajibTotal = summary.pengajuan.total;
  const wajibComplete = wajibDone >= wajibTotal;
  const percent = wajibTotal === 0 ? 100 : Math.round((wajibDone / wajibTotal) * 100);

  if (documents.length === 0) {
    return (
      <p className="rounded-xl border border-mist bg-white p-4 text-sm text-slate">
        Belum ada daftar berkas untuk transaksi ini.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-mist bg-white">
      {/* Ringkasan */}
      <div className="space-y-3 p-4">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <h4 className="text-sm font-semibold text-carbon-ink">Berkas wajib</h4>
            <span className="text-xs md:text-sm text-carbon-ink">
              {wajibDone} dari {wajibTotal}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Kelengkapan berkas wajib"
            aria-valuemin={0}
            aria-valuemax={wajibTotal}
            aria-valuenow={wajibDone}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-bone"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${wajibComplete ? "bg-emerald-600" : "bg-deep-teal"
                }`}
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate">
            {wajibComplete
              ? "Semua berkas wajib sudah lengkap."
              : `Lengkapi ${wajibTotal - wajibDone} berkas lagi sebelum ${nextStepPhrase}.`}
          </p>
        </div>

        {summary.akad.total > 0 && (
          <p className="text-xs leading-relaxed text-slate">
            <span className="font-medium text-carbon-ink">Boleh menyusul:</span>{" "}
            {summary.akad.done} dari {summary.akad.total} lengkap. Wajib lengkap sebelum akad.
          </p>
        )}
      </div>

      {!isInteractive && (
        <div className="flex items-center gap-2 border-t border-mist bg-bone px-4 py-2.5 text-xs text-slate">
          <Lock className="size-3.5 shrink-0" aria-hidden />
          <span>
            {isReadOnlyState
              ? "Berkas terkunci karena transaksi sudah selesai atau dibatalkan."
              : "Anda hanya bisa melihat berkas. Hanya PIC atau admin yang bisa mengubahnya."}
          </span>
        </div>
      )}

      {/* Filter */}
      <div className="border-t border-mist px-4 py-2.5">
        <div
          role="group"
          aria-label="Filter berkas"
          className="inline-flex rounded-lg bg-bone p-0.5 text-xs font-medium"
        >
          {(
            [
              { id: "ALL", label: "Semua" },
              {
                id: "UNVERIFIED",
                label: `Belum lengkap${notDoneCount > 0 ? ` (${notDoneCount})` : ""}`,
              },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={filter === option.id}
              onClick={() => setFilter(option.id)}
              className={`min-h-9 rounded-md px-3 transition-colors focus-visible:outline-2 focus-visible:outline-deep-teal ${filter === option.id
                ? "bg-white text-carbon-ink shadow-2xs"
                : "text-slate hover:text-carbon-ink"
                }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grup */}
      {filter === "UNVERIFIED" && notDoneCount === 0 && (
        <p className="border-t border-mist px-4 py-6 text-center text-sm text-slate">
          Semua berkas sudah lengkap.
        </p>
      )}

      {groups.map((group, index) => {
        const done = group.items.filter((d) => isDone(d, verifiedSet)).length;
        const total = group.items.length;
        const complete = total > 0 && done === total;

        const visible =
          filter === "UNVERIFIED"
            ? group.items.filter((d) => !isDone(d, verifiedSet))
            : group.items;
        if (visible.length === 0) return null;

        // Saat memfilter "Belum lengkap", semua grup dibuka agar tidak terlihat kosong.
        const isOpen = filter === "UNVERIFIED" ? true : Boolean(openGroups[group.name]);
        const panelId = `${baseId}-grp-${index}`;

        return (
          <section key={group.name} className="border-t border-mist">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() =>
                setOpenGroups((prev) => ({ ...prev, [group.name]: !prev[group.name] }))
              }
              className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-bone/50 focus-visible:outline-2 focus-visible:outline-deep-teal"
            >
              <span className="min-w-0 truncate text-sm font-semibold text-carbon-ink">
                {group.name}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 text-xs ${complete ? "font-medium text-emerald-700" : "text-slate"
                    }`}
                >
                  {complete && <Check className="size-3.5" aria-hidden />}
                  {done} dari {total}
                </span>
                <ChevronDown
                  aria-hidden
                  className={`size-4 text-slate transition-transform ${isOpen ? "rotate-180" : ""
                    }`}
                />
              </span>
            </button>

            {isOpen && (
              <ul id={panelId} className="divide-y divide-mist/70 border-t border-mist/70">
                {visible.map((doc) => {
                  const itemKey = uniqueKeyOf(doc);
                  const checked = isDone(doc, verifiedSet);
                  const date =
                    datesMap[itemKey] ||
                    (tierOf(doc) !== "BANK" ? datesMap[doc.key] : null) ||
                    today;

                  return (
                    <DocumentRow
                      key={itemKey}
                      doc={doc}
                      checked={checked}
                      saving={Boolean(savingKeys[itemKey])}
                      saved={Boolean(savedKeys[itemKey])}
                      date={date}
                      interactive={isInteractive}
                      infoOpen={Boolean(infoOpen[itemKey])}
                      today={today}
                      onToggle={() => toggleDoc(doc)}
                      onToggleInfo={() =>
                        setInfoOpen((prev) => ({ ...prev, [itemKey]: !prev[itemKey] }))
                      }
                      onDateChange={(value) => changeDate(doc, value)}
                    />
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}