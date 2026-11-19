import { prisma } from "@/lib/prisma";
import {
  JourneyEvent,
  JourneyEventCategory,
  MilestoneInfo,
  TransactionJourneyData,
  MacroStageItem,
  MacroStageBranchBank,
  MacroStageKey,
  MacroStageStatus,
  DurationSummary,
} from "./types";
import {
  toWibDay,
  todayWIB,
  formatDateOnly,
  formatTimestampWIB,
  dayDiff,
} from "@/lib/date/wib";
import { MAKRO_OF } from "@/lib/transaksi/stage-map";

/**
 * Calculates calendar day difference between two dates safely in WIB.
 * Returns null if either date is missing or invalid.
 */
export function computeCalendarDays(
  start: Date | string | null | undefined,
  end: Date | string | null | undefined
): number | null {
  if (!start || !end) return null;
  const startDay = toWibDay(start);
  const endDay = toWibDay(end);
  if (!startDay || !endDay) return null;
  return Math.max(0, dayDiff(startDay, endDay));
}

/**
 * Formats calendar day count into human-readable Indonesian label.
 */
export function formatDurationLabel(days: number | null): string {
  if (days === null) return "-";
  if (days === 0) return "Hari yang sama (0 hari)";
  return `${days} hari`;
}

/**
 * Evaluates planned vs actual dates for milestone events (Akad & BAST)
 * according to business rules.
 */
export function evaluateMilestone(
  plannedDate: Date | null,
  actualDate: Date | null,
  label: "Akad / AJB" | "Serah Terima (BAST)",
  extraDetails?: Record<string, string | number | null | undefined>
): MilestoneInfo {
  const rencanaStr = plannedDate ? toWibDay(plannedDate) : null;
  const actualStr = actualDate ? toWibDay(actualDate) : null;
  const todayStr = todayWIB();

  const rencanaFormatted = plannedDate ? formatDateOnly(plannedDate) : null;
  const actualFormatted = actualDate ? formatDateOnly(actualDate) : null;

  if (actualDate) {
    const title = plannedDate
      ? `${label} — Terlaksana ${actualFormatted} (rencana: ${rencanaFormatted})`
      : `${label} — Terlaksana ${actualFormatted}`;
    return {
      state: "TERLAKSANA",
      rencanaDate: rencanaStr,
      actualDate: actualStr,
      rencanaFormatted,
      actualFormatted,
      displayTitle: title,
      badgeText: "Terlaksana",
      badgeVariant: "success",
      details: extraDetails,
    };
  }

  if (plannedDate) {
    const isOverdue = rencanaStr! < todayStr;
    if (isOverdue) {
      return {
        state: "TERLEWAT",
        rencanaDate: rencanaStr,
        actualDate: null,
        rencanaFormatted,
        actualFormatted: null,
        displayTitle: `${label} — Jadwal terlewat, rencana ${rencanaFormatted}`,
        badgeText: "Jadwal Terlewat",
        badgeVariant: "warning",
        details: extraDetails,
      };
    }

    return {
      state: "DIJADWALKAN",
      rencanaDate: rencanaStr,
      actualDate: null,
      rencanaFormatted,
      actualFormatted: null,
      displayTitle: `${label} — Dijadwalkan ${rencanaFormatted}`,
      badgeText: "Dijadwalkan",
      badgeVariant: "info",
      details: extraDetails,
    };
  }

  return {
    state: "BELUM_DIJADWALKAN",
    rencanaDate: null,
    actualDate: null,
    rencanaFormatted: null,
    actualFormatted: null,
    displayTitle: `${label} — Belum dijadwalkan`,
    badgeText: "Belum Dijadwalkan",
    badgeVariant: "neutral",
    details: extraDetails,
  };
}

const CATEGORY_PRIORITY: Record<JourneyEventCategory, number> = {
  LEAD_ORIGIN: 1,
  FOLLOW_UP: 2,
  SURVEY: 3,
  HANDOVER: 4,
  STATUS_CHANGE: 5,
  ITJ_CLOSING: 6,
  BUYER_CHANGE: 7,
  PEMOHON: 8,
  PEMBERKASAN: 9,
  BANK_SUBMISSION: 10,
  BANK_STAGE: 11,
  PAYMENT: 12,
  CONSTRUCTION: 13,
  AKAD: 14,
  BAST: 15,
  CANCELLATION: 16,
  OTHER: 99,
};

/**
 * Fetches and assembles a unified, deduplicated Transaction Journey
 * spanning from Lead creation through Closing and final BAST.
 *
 * Strict Domain Classification Rules:
 * - Lead Phase (before closing):
 *   - Lead Dibuat -> Model Lead (LEAD_ORIGIN)
 *   - Follow Up -> Model Aktivitas (FOLLOW_UP), strictly pre-closing only
 *   - Survey -> Lead survey dates (SURVEY)
 *   - Lead Handover -> ActivityLog LEAD_HANDOVER (HANDOVER)
 *   - Lead Lost -> Model Lead (STATUS_CHANGE)
 * - Bridge Milestone:
 *   - ITJ / Closing -> Model Itj (ITJ_CLOSING), exactly once
 * - Transaksi Phase (after closing):
 *   - Pengalihan Pembeli -> Model RiwayatPembeliTransaksi (BUYER_CHANGE)
 *   - Pemohon Transaksi & Pergantian Pemohon -> Model PemohonTransaksi & RiwayatPemohonTransaksi (PEMOHON)
 *   - Pengajuan KPR & Tahapannya -> Model PengajuanKPR & PengajuanKPRLog (BANK_SUBMISSION / BANK_STAGE), only for KPR
 *   - Perubahan Tahap Transaksi -> Model TransaksiTahapLog (STATUS_CHANGE / CANCELLATION)
 *   - Pembayaran -> Model Pembayaran (PAYMENT)
 *   - Oper PIC Transaksi -> ActivityLog TRANSAKSI_HANDOVER (HANDOVER)
 *   - Milestone Akad & BAST -> Model Transaksi (AKAD / BAST)
 */
export async function buildTransactionJourney(
  transaksiId: number
): Promise<TransactionJourneyData | null> {
  const trx = await prisma.transaksi.findUnique({
    where: { id: transaksiId },
    include: {
      customer: true,
      unit: {
        include: {
          tipe: true,
        },
      },
      pic: {
        select: {
          id: true,
          nama: true,
          role: true,
        },
      },
      itj: {
        include: {
          closer: {
            select: {
              id: true,
              nama: true,
              role: true,
            },
          },
          lead: {
            include: {
              marketing: {
                select: {
                  id: true,
                  nama: true,
                  role: true,
                },
              },
              aktivitas: {
                include: {
                  user: {
                    select: {
                      id: true,
                      nama: true,
                      role: true,
                    },
                  },
                },
                orderBy: { created_at: "asc" },
              },
              activity_logs: {
                where: { action: "LEAD_HANDOVER" },
                include: {
                  actor: {
                    select: {
                      id: true,
                      nama: true,
                      role: true,
                    },
                  },
                },
                orderBy: { created_at: "asc" },
              },
            },
          },
        },
      },
      logs: {
        include: {
          actor: {
            select: {
              id: true,
              nama: true,
              role: true,
            },
          },
        },
        orderBy: { created_at: "asc" },
      },
      riwayat_pembeli: {
        include: {
          pembeli_lama: true,
          pembeli_baru: true,
          actor: {
            select: {
              id: true,
              nama: true,
              role: true,
            },
          },
        },
        orderBy: { created_at: "asc" },
      },
      pemohon_transaksi: {
        include: {
          created_by: {
            select: {
              id: true,
              nama: true,
              role: true,
            },
          },
        },
        orderBy: [{ urutan: "asc" }, { created_at: "asc" }],
      },
      riwayat_pemohon: {
        include: {
          pemohon_lama: true,
          pemohon_baru: true,
          bank: true,
          pengajuan_lama: true,
          pengajuan_baru: true,
          actor: {
            select: {
              id: true,
              nama: true,
              role: true,
            },
          },
        },
        orderBy: { created_at: "asc" },
      },
      pengajuan_kpr: {
        include: {
          bank: true,
          pemohon_transaksi: true,
          logs: {
            include: {
              actor: {
                select: {
                  id: true,
                  nama: true,
                  role: true,
                },
              },
            },
            orderBy: { created_at: "asc" },
          },
        },
        orderBy: { nomor_pengajuan: "asc" },
      },
      pembayaran: {
        include: {
          penerima: {
            select: {
              id: true,
              nama: true,
              role: true,
            },
          },
          voider: {
            select: {
              id: true,
              nama: true,
              role: true,
            },
          },
        },
        orderBy: { created_at: "asc" },
      },
      checklist_bast: {
        orderBy: { item: "asc" },
      },
      activity_logs: {
        where: { action: "TRANSAKSI_HANDOVER" },
        include: {
          actor: {
            select: {
              id: true,
              nama: true,
              role: true,
            },
          },
        },
        orderBy: { created_at: "asc" },
      },
      spr: {
        include: {
          created_by: {
            select: { id: true, nama: true, role: true },
          },
        },
        orderBy: { created_at: "asc" },
      },
      riwayat_unit: {
        include: {
          unit_lama: { include: { tipe: true } },
          unit_baru: { include: { tipe: true } },
          actor: {
            select: { id: true, nama: true, role: true },
          },
        },
        orderBy: { created_at: "asc" },
      },
    },
  });

  if (!trx) return null;

  const lead = trx.itj?.lead ?? null;
  const itj = trx.itj;
  const itjDate = itj ? (itj.diajukan_at || itj.created_at || trx.created_at) : trx.created_at;
  const itjTime = new Date(itjDate).getTime();
  const events: JourneyEvent[] = [];

  // =========================================================================
  // 1. FASE LEAD (Riwayat Sebelum Closing ITJ)
  // =========================================================================
  if (lead) {
    // 1.1 Lead Didaftarkan (Model Lead)
    events.push({
      id: `lead-created-${lead.id}`,
      phase: "LEAD",
      category: "LEAD_ORIGIN",
      timestamp: lead.created_at.toISOString(),
      timestampWIB: formatTimestampWIB(lead.created_at),
      dateDayWIB: toWibDay(lead.created_at),
      title: "Lead Didaftarkan",
      description: `Lead konsumen ${lead.nama} terdaftar di sistem dari sumber ${lead.sumber}.${lead.minat_tipe ? ` Minat tipe unit: ${lead.minat_tipe}.` : ""
        }${lead.marketing ? ` Ditugaskan ke Marketing: ${lead.marketing.nama}.` : ""}`,
      actor: lead.marketing
        ? {
          id: lead.marketing.id,
          nama: lead.marketing.nama,
          role: lead.marketing.role,
        }
        : null,
      dataSource: "DOMAIN",
      badge: {
        label: "Lead Baru",
        variant: "blue",
      },
      metadata: {
        sumber: lead.sumber,
        minatTipe: lead.minat_tipe,
      },
    });

    // 1.2 Follow-up Activities (Model Aktivitas strictly pre-closing)
    for (const act of lead.aktivitas) {
      const note = (act.catatan || "").trim().toUpperCase();

      // Exclude any post-ITJ transaction operations that might have been mistakenly recorded in Aktivitas
      const isTransactionMarker =
        note.startsWith("[STATUS TRANSAKSI]") ||
        note.startsWith("[PROFIL PEMBERKASAN") ||
        note.startsWith("[HANDOVER PIC TRANSAKSI]") ||
        note.startsWith("[BATAL TRANSAKSI]") ||
        note.startsWith("[TRANSAKSI ITJ BERHASIL]");

      if (isTransactionMarker) {
        continue;
      }

      // Ensure activity occurred prior to or at ITJ closing
      if (new Date(act.created_at).getTime() > itjTime) {
        continue;
      }

      let outcomeLabel = act.hasil as string;
      if (act.hasil === "TERTARIK") outcomeLabel = "Tertarik / Positif";
      else if (act.hasil === "MASIH_MIKIR") outcomeLabel = "Masih Pikir-pikir";
      else if (act.hasil === "TIDAK_DIJAWAB") outcomeLabel = "Tidak Dijawab";
      else if (act.hasil === "MINTA_INFO_LAGI") outcomeLabel = "Minta Info Tambahan";
      else if (act.hasil === "TIDAK_JADI") outcomeLabel = "Tidak Jadi";

      events.push({
        id: `lead-act-${act.id}`,
        phase: "LEAD",
        category: "FOLLOW_UP",
        timestamp: act.created_at.toISOString(),
        timestampWIB: formatTimestampWIB(act.created_at),
        dateDayWIB: toWibDay(act.created_at),
        title: `Follow Up: ${act.jenis}`,
        description: `Hasil: ${outcomeLabel}.${act.catatan ? ` Catatan: "${act.catatan}".` : ""}${act.tgl_follow_up
          ? ` Jadwal follow-up berikutnya: ${formatDateOnly(act.tgl_follow_up)}.`
          : ""
          }`,
        actor: {
          id: act.user.id,
          nama: act.user.nama,
          role: act.user.role,
        },
        dataSource: "DOMAIN",
        badge: {
          label: act.jenis,
          variant: "teal",
        },
        metadata: {
          jenisAktivitas: act.jenis,
          hasilAktivitas: act.hasil,
        },
      });
    }

    // 1.3 Survey (Model Lead survey fields)
    if (lead.survei_jadwal_at) {
      events.push({
        id: `lead-survey-schedule-${lead.id}`,
        phase: "LEAD",
        category: "SURVEY",
        timestamp: lead.survei_jadwal_at.toISOString(),
        timestampWIB: formatTimestampWIB(lead.survei_jadwal_at),
        dateDayWIB: toWibDay(lead.survei_jadwal_at),
        title: "Survei Lokasi Dijadwalkan",
        description: `Kunjungan survei lokasi dijadwalkan pada ${formatDateOnly(
          lead.survei_jadwal_at
        )}.`,
        actor: lead.marketing
          ? {
            id: lead.marketing.id,
            nama: lead.marketing.nama,
            role: lead.marketing.role,
          }
          : null,
        dataSource: "DOMAIN",
        badge: {
          label: "Survei",
          variant: "amber",
        },
      });
    }

    if (lead.survei_selesai_at) {
      events.push({
        id: `lead-survey-complete-${lead.id}`,
        phase: "LEAD",
        category: "SURVEY",
        timestamp: lead.survei_selesai_at.toISOString(),
        timestampWIB: formatTimestampWIB(lead.survei_selesai_at),
        dateDayWIB: toWibDay(lead.survei_selesai_at),
        title: "Survei Lokasi Terlaksana",
        description: `Survei lokasi telah selesai dilaksanakan pada ${formatDateOnly(
          lead.survei_selesai_at
        )}.`,
        actor: lead.marketing
          ? {
            id: lead.marketing.id,
            nama: lead.marketing.nama,
            role: lead.marketing.role,
          }
          : null,
        dataSource: "DOMAIN",
        badge: {
          label: "Survei Selesai",
          variant: "emerald",
        },
      });
    }

    // 1.4 Lead Handover (ActivityLog LEAD_HANDOVER)
    for (const log of lead.activity_logs || []) {
      if (log.action === "LEAD_HANDOVER") {
        events.push({
          id: `lead-handover-${log.id}`,
          phase: "LEAD",
          category: "HANDOVER",
          timestamp: log.created_at.toISOString(),
          timestampWIB: formatTimestampWIB(log.created_at),
          dateDayWIB: toWibDay(log.created_at),
          title: "Oper PIC Lead",
          description: log.summary,
          actor: log.actor
            ? {
              id: log.actor.id,
              nama: log.actor.nama,
              role: log.actor.role,
            }
            : null,
          dataSource: "ACTIVITY_LOG",
          badge: {
            label: "Oper PIC",
            variant: "purple",
          },
        });
      }
    }

    // 1.5 Lead Lost (Model Lead lost fields)
    if (lead.lost_at) {
      events.push({
        id: `lead-lost-${lead.id}`,
        phase: "LEAD",
        category: "STATUS_CHANGE",
        timestamp: lead.lost_at.toISOString(),
        timestampWIB: formatTimestampWIB(lead.lost_at),
        dateDayWIB: toWibDay(lead.lost_at),
        title: "Lead Sempat Ditandai Lost",
        description: `Alasan: ${lead.lost_reason || "Tidak ada keterangan."}`,
        actor: null,
        dataSource: "DOMAIN",
        badge: {
          label: "Lost",
          variant: "rose",
        },
      });
    }
  }

  // =========================================================================
  // 2. BRIDGE EVENT: ITJ CLOSING & PEMBENTUKAN TRANSAKSI
  // (Deduplicated single event from Model Itj connecting Lead to Transaksi)
  // =========================================================================
  if (itj) {
    const nominalItjFmt = Number(itj.nominal).toLocaleString("id-ID");
    const hargaDealFmt = Number(trx.harga_deal).toLocaleString("id-ID");

    events.push({
      id: `itj-closing-${itj.id}`,
      phase: "TRANSAKSI",
      category: "ITJ_CLOSING",
      timestamp: itjDate.toISOString(),
      timestampWIB: formatTimestampWIB(itjDate),
      dateDayWIB: toWibDay(itjDate),
      title: "Closing ITJ & Pembentukan Transaksi",
      description: `Konsumen ${trx.customer.nama_ktp} resmi melakukan Ikatan Tanda Jadi (ITJ) senilai Rp ${nominalItjFmt} untuk Unit Blok ${trx.unit.blok} (${trx.unit.tipe.nama_tipe}). Kesepakatan harga deal: Rp ${hargaDealFmt} dengan metode ${trx.metode_bayar}. Transaksi resmi dibentuk.${itj.closer ? ` Closer ITJ: ${itj.closer.nama}.` : ""
        }`,
      actor: itj.closer
        ? {
          id: itj.closer.id,
          nama: itj.closer.nama,
          role: itj.closer.role,
        }
        : {
          id: trx.pic.id,
          nama: trx.pic.nama,
          role: trx.pic.role,
        },
      dataSource: "DOMAIN",
      badge: {
        label: "Closing ITJ",
        variant: "emerald",
      },
      metadata: {
        itjId: itj.id,
        nominal: Number(itj.nominal),
        blok: trx.unit.blok,
        hargaDeal: Number(trx.harga_deal),
        metodeBayar: trx.metode_bayar,
      },
    });
  }

  // =========================================================================
  // 3. FASE TRANSAKSI (Seluruh Event Operasional Transaksi)
  // =========================================================================

  // 3.1 Pengalihan Nama Pembeli (Model RiwayatPembeliTransaksi)
  for (const r of trx.riwayat_pembeli) {
    events.push({
      id: `buyer-change-${r.id}`,
      phase: "TRANSAKSI",
      category: "BUYER_CHANGE",
      timestamp: r.created_at.toISOString(),
      timestampWIB: formatTimestampWIB(r.created_at),
      dateDayWIB: toWibDay(r.created_at),
      title: "Pengalihan Nama Pembeli",
      description: `Nama pembeli dialihkan dari ${r.pembeli_lama.nama_ktp} (NIK: ${r.pembeli_lama.nik}) ke ${r.pembeli_baru.nama_ktp} (NIK: ${r.pembeli_baru.nik}). Alasan: "${r.alasan}".`,
      actor: {
        id: r.actor.id,
        nama: r.actor.nama,
        role: r.actor.role,
      },
      dataSource: "DOMAIN",
      badge: {
        label: "Ganti Pembeli",
        variant: "amber",
      },
      metadata: {
        pembeliLama: r.pembeli_lama.nama_ktp,
        pembeliBaru: r.pembeli_baru.nama_ktp,
        alasan: r.alasan,
      },
    });
  }

  // 3.2 Pemohon Transaksi Registration (Model PemohonTransaksi)
  for (const p of trx.pemohon_transaksi) {
    events.push({
      id: `pemohon-reg-${p.id}`,
      phase: "TRANSAKSI",
      category: "PEMOHON",
      timestamp: p.created_at.toISOString(),
      timestampWIB: formatTimestampWIB(p.created_at),
      dateDayWIB: toWibDay(p.created_at),
      title: p.is_primary ? "Pemohon Utama Terdaftar" : "Pemohon Tambahan Ditambahkan",
      description: `Pemohon KPR: ${p.nama} (NIK: ${p.nik}, Status: ${p.status_pernikahan || "Belum Menikah"}, Pekerjaan: ${p.status_pekerjaan || "Tetap"}). Status: ${p.status}.`,
      actor: p.created_by
        ? {
          id: p.created_by.id,
          nama: p.created_by.nama,
          role: p.created_by.role,
        }
        : null,
      dataSource: "DOMAIN",
      badge: {
        label: p.is_primary ? "Pemohon Utama" : "Pemohon Tambahan",
        variant: p.is_primary ? "blue" : "purple",
      },
      metadata: {
        pemohonId: p.id,
        namaPemohon: p.nama,
        isPrimary: p.is_primary,
      },
    });
  }

  // 3.3 Pemohon Replacement History (Model RiwayatPemohonTransaksi - Ganti Nama per Bank)
  for (const r of trx.riwayat_pemohon) {
    const bankDesc = r.bank ? ` khusus pada pengajuan Bank ${r.bank.nama}` : "";
    events.push({
      id: `pemohon-replace-${r.id}`,
      phase: "TRANSAKSI",
      category: "PEMOHON",
      timestamp: r.created_at.toISOString(),
      timestampWIB: formatTimestampWIB(r.created_at),
      dateDayWIB: toWibDay(r.created_at),
      title: r.bank
        ? `Penggantian Pemohon: Bank ${r.bank.nama}`
        : "Penggantian Pemohon KPR",
      description: `Pengajuan pemohon lama (${r.pemohon_lama.nama}) dialihkan ke pemohon baru (${r.pemohon_baru.nama})${bankDesc}. Alasan: "${r.alasan}".`,
      actor: {
        id: r.actor.id,
        nama: r.actor.nama,
        role: r.actor.role,
      },
      dataSource: "DOMAIN",
      badge: {
        label: "Ganti Pemohon",
        variant: "amber",
      },
      metadata: {
        riwayatId: r.id,
        bankName: r.bank?.nama,
        pemohonLamaId: r.pemohon_lama_id,
        pemohonBaruId: r.pemohon_baru_id,
        pemohonLama: r.pemohon_lama.nama,
        pemohonBaru: r.pemohon_baru.nama,
        alasan: r.alasan,
      },
    });
  }

  // 3.4 Multi-Bank Submissions & Step Progression (Model PengajuanKPR & PengajuanKPRLog)
  // Strictly evaluated ONLY if payment method is KPR (CASH transactions must have NO KPR events)
  if (trx.metode_bayar === "KPR") {
    for (const sub of trx.pengajuan_kpr) {
      const bankName = sub.bank.nama;
      const bankKode = sub.bank.kode || sub.bank.nama;
      const applicantName = sub.pemohon_transaksi.nama;

      if (sub.logs && sub.logs.length > 0) {
        for (const log of sub.logs) {
          let stageTitle = `Bank ${bankName}: Status ${log.status_sesudah}`;
          let variant: "blue" | "teal" | "amber" | "emerald" | "rose" = "teal";

          if (log.status_sesudah === "DIAJUKAN") {
            stageTitle = `Pengajuan Berkas ke Bank ${bankName}`;
            variant = "blue";
          } else if (log.status_sesudah === "WAWANCARA") {
            stageTitle = `Bank ${bankName}: Wawancara Pemohon`;
            variant = "teal";
          } else if (log.status_sesudah === "OTS") {
            stageTitle = `Bank ${bankName}: On The Spot (OTS) Lokasi`;
            variant = "teal";
          } else if (log.status_sesudah === "VERIFIKASI") {
            stageTitle = `Bank ${bankName}: Verifikasi & Analisa Kredit`;
            variant = "teal";
          } else if (log.status_sesudah === "SP3K") {
            stageTitle = `Bank ${bankName}: SP3K Terbit (Persetujuan Kredit)`;
            variant = "emerald";
          } else if (log.status_sesudah === "DITOLAK") {
            stageTitle = `Bank ${bankName}: Pengajuan Ditolak`;
            variant = "rose";
          } else if (log.status_sesudah === "DIBATALKAN") {
            stageTitle = `Bank ${bankName}: Pengajuan Dibatalkan`;
            variant = "rose";
          }

          const isRejection = log.status_sesudah === "DITOLAK";
          const reasonText = isRejection && sub.alasan_penolakan ? ` Alasan penolakan: "${sub.alasan_penolakan}".` : "";
          const noteText = log.catatan ? ` Catatan: "${log.catatan}".` : "";

          events.push({
            id: `kpr-log-${log.id}`,
            phase: "TRANSAKSI",
            category: log.status_sesudah === "DIAJUKAN" ? "BANK_SUBMISSION" : "BANK_STAGE",
            timestamp: log.created_at.toISOString(),
            timestampWIB: formatTimestampWIB(log.created_at),
            dateDayWIB: toWibDay(log.created_at),
            title: stageTitle,
            description: `Pengajuan KPR #${sub.nomor_pengajuan} atas nama pemohon ${applicantName}.${noteText}${reasonText}`,
            actor: {
              id: log.actor.id,
              nama: log.actor.nama,
              role: log.actor.role,
            },
            dataSource: "DOMAIN",
            badge: {
              label: bankKode,
              variant,
            },
            metadata: {
              bankName,
              bankKode,
              pengajuanId: sub.id,
              nomorPengajuan: sub.nomor_pengajuan,
              applicantName,
              status: log.status_sesudah,
            },
          });
        }
      } else {
        // Fallback if logs were empty
        events.push({
          id: `kpr-sub-${sub.id}`,
          phase: "TRANSAKSI",
          category: "BANK_SUBMISSION",
          timestamp: sub.tanggal_ajukan.toISOString(),
          timestampWIB: formatTimestampWIB(sub.tanggal_ajukan),
          dateDayWIB: toWibDay(sub.tanggal_ajukan),
          title: `Pengajuan Berkas ke Bank ${bankName}`,
          description: `Pengajuan KPR #${sub.nomor_pengajuan} atas nama ${applicantName}. Status terkini: ${sub.status}.`,
          actor: null,
          dataSource: "DOMAIN",
          badge: {
            label: bankKode,
            variant: "blue",
          },
          metadata: {
            bankName,
            bankKode,
            pengajuanId: sub.id,
            nomorPengajuan: sub.nomor_pengajuan,
            applicantName,
            status: sub.status,
          },
        });
      }
    }
  }

  // 3.5 Stage Transitions (Model TransaksiTahapLog)
  for (const log of trx.logs) {
    if (log.detail_sesudah === "BATAL") {
      events.push({
        id: `stage-log-${log.id}`,
        phase: "TRANSAKSI",
        category: "CANCELLATION",
        timestamp: log.created_at.toISOString(),
        timestampWIB: formatTimestampWIB(log.created_at),
        dateDayWIB: toWibDay(log.created_at),
        title: "Transaksi Dibatalkan",
        description: `Transaksi dibatalkan.${log.catatan ? ` Alasan/Catatan: "${log.catatan}".` : ""}`,
        actor: {
          id: log.actor.id,
          nama: log.actor.nama,
          role: log.actor.role,
        },
        dataSource: "DOMAIN",
        badge: {
          label: "BATAL",
          variant: "rose",
        },
      });
    } else if (log.detail_sesudah !== "AKAD" && log.detail_sesudah !== "BAST") {
      // AKAD and BAST are represented by their specific milestone events
      const stageName = MAKRO_OF[log.detail_sesudah] || log.detail_sesudah;
      events.push({
        id: `stage-log-${log.id}`,
        phase: "TRANSAKSI",
        category: "STATUS_CHANGE",
        timestamp: log.created_at.toISOString(),
        timestampWIB: formatTimestampWIB(log.created_at),
        dateDayWIB: toWibDay(log.created_at),
        title: `Tahap Transaksi: ${stageName}`,
        description: `Perpindahan status transaksi dari ${log.detail_sebelum || "Awal"} ke ${log.detail_sesudah}.${log.catatan ? ` Catatan: "${log.catatan}".` : ""
          }`,
        actor: {
          id: log.actor.id,
          nama: log.actor.nama,
          role: log.actor.role,
        },
        dataSource: "DOMAIN",
        badge: {
          label: stageName,
          variant: "teal",
        },
        metadata: {
          detailSebelum: log.detail_sebelum,
          detailSesudah: log.detail_sesudah,
        },
      });
    }
  }

  // 3.6 Payments & Voids (Model Pembayaran)
  for (const pay of trx.pembayaran) {
    const nominalFmt = Number(pay.nominal).toLocaleString("id-ID");
    if (pay.is_void) {
      events.push({
        id: `pay-void-${pay.id}`,
        phase: "TRANSAKSI",
        category: "PAYMENT",
        timestamp: (pay.void_at || pay.updated_at).toISOString(),
        timestampWIB: formatTimestampWIB(pay.void_at || pay.updated_at),
        dateDayWIB: toWibDay(pay.void_at || pay.updated_at),
        title: `Pembayaran Void: ${pay.jenis_pembayaran}`,
        description: `Pembayaran Rp ${nominalFmt} (Kwitansi: ${pay.no_kwitansi}) dibatalkan (void). Alasan: "${pay.void_reason || "-"}".`,
        actor: pay.voider
          ? {
            id: pay.voider.id,
            nama: pay.voider.nama,
            role: pay.voider.role,
          }
          : null,
        dataSource: "DOMAIN",
        badge: {
          label: "VOID",
          variant: "rose",
        },
        metadata: {
          nominal: Number(pay.nominal),
          noKwitansi: pay.no_kwitansi,
          jenisPembayaran: pay.jenis_pembayaran,
        },
      });
    } else {
      const payDate = pay.tgl_bayar ? pay.tgl_bayar.toISOString() : pay.created_at.toISOString();
      events.push({
        id: `pay-rec-${pay.id}`,
        phase: "TRANSAKSI",
        category: "PAYMENT",
        timestamp: payDate,
        timestampWIB: formatTimestampWIB(pay.tgl_bayar || pay.created_at),
        dateDayWIB: toWibDay(pay.tgl_bayar || pay.created_at),
        title: `Pembayaran: ${pay.jenis_pembayaran}`,
        description: `Diterima pembayaran ${pay.jenis_pembayaran} senilai Rp ${nominalFmt} via ${pay.cara_bayar} (Kwitansi: ${pay.no_kwitansi}).${pay.catatan ? ` Catatan: "${pay.catatan}".` : ""
          }`,
        actor: pay.penerima
          ? {
            id: pay.penerima.id,
            nama: pay.penerima.nama,
            role: pay.penerima.role,
          }
          : null,
        dataSource: "DOMAIN",
        badge: {
          label: pay.jenis_pembayaran,
          variant: "emerald",
        },
        metadata: {
          nominal: Number(pay.nominal),
          noKwitansi: pay.no_kwitansi,
          jenisPembayaran: pay.jenis_pembayaran,
        },
      });
    }
  }

  // 3.7 Akad / AJB Milestone Event (Model Transaksi)
  if (trx.tgl_akad) {
    events.push({
      id: `milestone-akad-${trx.id}`,
      phase: "TRANSAKSI",
      category: "AKAD",
      timestamp: trx.tgl_akad.toISOString(),
      timestampWIB: formatTimestampWIB(trx.tgl_akad),
      dateDayWIB: toWibDay(trx.tgl_akad),
      title: "Akad / AJB Terlaksana",
      description: `Akad ${trx.jenis_akad || "AJB/PPJB"} telah resmi terlaksana pada ${formatDateOnly(
        trx.tgl_akad
      )} bersama Notaris ${trx.nama_notaris || "-"}.${trx.rencana_akad_at
        ? ` (Sesuai rencana awal: ${formatDateOnly(trx.rencana_akad_at)})`
        : ""
        }`,
      actor: null,
      dataSource: "DOMAIN",
      badge: {
        label: "Akad Selesai",
        variant: "emerald",
      },
      metadata: {
        jenisAkad: trx.jenis_akad,
        namaNotaris: trx.nama_notaris,
        rencanaAkadAt: trx.rencana_akad_at ? toWibDay(trx.rencana_akad_at) : null,
        tglAkad: toWibDay(trx.tgl_akad),
      },
    });
  }

  // 3.8 BAST Milestone Event (Model Transaksi)
  if (trx.tgl_bast) {
    events.push({
      id: `milestone-bast-${trx.id}`,
      phase: "TRANSAKSI",
      category: "BAST",
      timestamp: trx.tgl_bast.toISOString(),
      timestampWIB: formatTimestampWIB(trx.tgl_bast),
      dateDayWIB: toWibDay(trx.tgl_bast),
      title: "Serah Terima Bangunan (BAST) Terlaksana",
      description: `Serah terima kunci dan unit bangunan Blok ${trx.unit.blok} resmi terlaksana pada ${formatDateOnly(
        trx.tgl_bast
      )}.${trx.rencana_bast_at
        ? ` (Sesuai rencana awal: ${formatDateOnly(trx.rencana_bast_at)})`
        : ""
        }`,
      actor: null,
      dataSource: "DOMAIN",
      badge: {
        label: "BAST Selesai",
        variant: "emerald",
      },
      metadata: {
        rencanaBastAt: trx.rencana_bast_at ? toWibDay(trx.rencana_bast_at) : null,
        tglBast: toWibDay(trx.tgl_bast),
      },
    });
  }

  // 3.9 Complementary Handover Events from ActivityLog (Model ActivityLog)
  for (const log of trx.activity_logs || []) {
    if (log.action === "TRANSAKSI_HANDOVER") {
      events.push({
        id: `activity-log-${log.id}`,
        phase: "TRANSAKSI",
        category: "HANDOVER",
        timestamp: log.created_at.toISOString(),
        timestampWIB: formatTimestampWIB(log.created_at),
        dateDayWIB: toWibDay(log.created_at),
        title: "Oper PIC Transaksi",
        description: log.summary,
        actor: log.actor
          ? {
            id: log.actor.id,
            nama: log.actor.nama,
            role: log.actor.role,
          }
          : null,
        dataSource: "ACTIVITY_LOG",
        badge: {
          label: "Oper PIC",
          variant: "purple",
        },
      });
    }
  }

  // =========================================================================
  // 4. SORTING & TIE-BREAKING
  // =========================================================================
  events.sort((a, b) => {
    const timeA = new Date(a.timestamp).getTime();
    const timeB = new Date(b.timestamp).getTime();
    if (timeA !== timeB) return timeA - timeB;

    const prioA = CATEGORY_PRIORITY[a.category] ?? 50;
    const prioB = CATEGORY_PRIORITY[b.category] ?? 50;
    if (prioA !== prioB) return prioA - prioB;

    return a.id.localeCompare(b.id);
  });

  // =========================================================================
  // 5. EVALUATE MILESTONES (Akad & BAST with Planned vs Actual)
  // =========================================================================
  const akadMilestone = evaluateMilestone(
    trx.rencana_akad_at,
    trx.tgl_akad,
    "Akad / AJB",
    {
      namaNotaris: trx.nama_notaris,
      jenisAkad: trx.jenis_akad,
    }
  );

  const bastMilestone = evaluateMilestone(
    trx.rencana_bast_at,
    trx.tgl_bast,
    "Serah Terima (BAST)",
    {
      blok: trx.unit.blok,
      tipe: trx.unit.tipe.nama_tipe,
    }
  );

  // =========================================================================
  // 6. ASSEMBLE UNIFIED MACRO STAGES & DURATION SUMMARY
  // =========================================================================
  const isCancelled = trx.tahap_detail === "BATAL" || trx.cancelled_at !== null;
  const isCompleted = trx.tgl_bast !== null;
  const todayStr = todayWIB();

  const macroStages: MacroStageItem[] = [];

  // --- Stage 1: LEAD_FOLLOWUP ---
  const leadStart = lead ? toWibDay(lead.created_at) : toWibDay(trx.closing_at);
  const itjDay = toWibDay(trx.closing_at);
  const leadDuration = computeCalendarDays(leadStart, itjDay);
  const leadStageEvents = events.filter(
    (e) => e.phase === "LEAD" || e.category === "ITJ_CLOSING"
  );

  macroStages.push({
    key: "LEAD_FOLLOWUP",
    label: "Lead & Follow Up",
    description: "Proses prospek awal, interaksi survei, hingga kesepakatan closing ITJ",
    status: "COMPLETED",
    statusLabel: "Selesai",
    isActive: false,
    startDate: leadStart,
    endDate: itjDay,
    startDateFormatted: formatDateOnly(leadStart),
    endDateFormatted: formatDateOnly(itjDay),
    durationDays: leadDuration,
    durationLabel: formatDurationLabel(leadDuration),
    summaryText: lead
      ? `Sumber: ${lead.sumber} • Marketing: ${lead.marketing?.nama || "-"} • Closing ITJ`
      : "Closing ITJ langsung",
    events: leadStageEvents,
  });

  // Helper to extract detail_sesudah safely from log (supports both schema and legacy mock)
  const getLogDetailSesudah = (l: typeof trx.logs[number]): string | null => {
    const lAny = l as unknown as { detail_sesudah?: string; tahap_detail?: string };
    return lAny.detail_sesudah || lAny.tahap_detail || null;
  };

  // --- Stage 2: PEMBERKASAN ---
  const pemberkasanStart = itjDay;
  let pemberkasanStatus: MacroStageStatus = "NOT_STARTED";
  let pemberkasanIsActive = false;
  let pemberkasanEnd: string | null = null;

  if (trx.tahap_detail === "PEMBERKASAN") {
    pemberkasanStatus = isCancelled ? "CANCELLED" : "IN_PROGRESS";
    pemberkasanIsActive = !isCancelled;
    pemberkasanEnd = isCancelled ? toWibDay(trx.cancelled_at || trx.updated_at) : null;
  } else if (isCancelled) {
    const movedPast =
      trx.logs.some((l) => {
        const sesudah = getLogDetailSesudah(l);
        return Boolean(sesudah && sesudah !== "PEMBERKASAN" && sesudah !== "BATAL");
      }) || trx.pengajuan_kpr.length > 0;
    pemberkasanStatus = movedPast ? "COMPLETED" : "CANCELLED";
    pemberkasanIsActive = false;
    const leaveLog = trx.logs.find((l) => {
      const sesudah = getLogDetailSesudah(l);
      return Boolean(sesudah && sesudah !== "PEMBERKASAN" && sesudah !== "BATAL");
    });
    pemberkasanEnd = movedPast
      ? toWibDay(leaveLog?.created_at || trx.closing_at)
      : toWibDay(trx.cancelled_at || trx.updated_at);
  } else {
    // Current stage is past PEMBERKASAN
    pemberkasanStatus = "COMPLETED";
    pemberkasanIsActive = false;
    const leaveLog = trx.logs.find((l) => {
      const sesudah = getLogDetailSesudah(l);
      return Boolean(sesudah && sesudah !== "PEMBERKASAN" && sesudah !== "BATAL");
    });
    if (leaveLog) {
      pemberkasanEnd = toWibDay(leaveLog.created_at);
    } else if (trx.pengajuan_kpr.length > 0) {
      pemberkasanEnd = toWibDay(trx.pengajuan_kpr[trx.pengajuan_kpr.length - 1].created_at);
    } else if (trx.pembayaran.length > 0) {
      pemberkasanEnd = toWibDay(trx.pembayaran[0].tgl_bayar || trx.pembayaran[0].created_at);
    } else {
      pemberkasanEnd = itjDay;
    }
  }

  const pemberkasanDuration = computeCalendarDays(
    pemberkasanStart,
    pemberkasanEnd || todayStr
  );
  const pemberkasanEvents = events.filter(
    (e) =>
      e.phase === "TRANSAKSI" &&
      (e.category === "PEMBERKASAN" ||
        e.category === "PEMOHON" ||
        e.category === "BUYER_CHANGE" ||
        (e.category === "STATUS_CHANGE" &&
          (e.metadata?.detailSesudah === "PEMBERKASAN" ||
            e.metadata?.detailSebelum === "PEMBERKASAN")))
  );

  macroStages.push({
    key: "PEMBERKASAN",
    label: "Pemberkasan",
    description: "Pengumpulan kelengkapan dokumen identitas, legalitas unit, & profil pemohon",
    status: pemberkasanStatus,
    statusLabel:
      pemberkasanStatus === "COMPLETED"
        ? "Selesai"
        : pemberkasanStatus === "IN_PROGRESS"
          ? "Sedang Berjalan"
          : pemberkasanStatus === "CANCELLED"
            ? "Dibatalkan"
            : "Belum Mulai",
    isActive: pemberkasanIsActive,
    startDate: pemberkasanStart,
    endDate: pemberkasanEnd,
    startDateFormatted: formatDateOnly(pemberkasanStart),
    endDateFormatted: pemberkasanEnd ? formatDateOnly(pemberkasanEnd) : null,
    durationDays: pemberkasanDuration,
    durationLabel: formatDurationLabel(pemberkasanDuration),
    summaryText: `${trx.pemohon_transaksi.length} Pemohon terdaftar • ${trx.customer.nama_ktp} (Konsumen)`,
    events: pemberkasanEvents,
  });

  // --- Stage 3: PROSES_BANK (Only if KPR) ---
  if (trx.metode_bayar === "KPR") {
    let bankStatus: MacroStageStatus = "NOT_STARTED";
    let bankIsActive = false;
    let bankStart: string | null = null;
    let bankEnd: string | null = null;

    const getBankStart = (p: typeof trx.pengajuan_kpr[number]): Date => {
      const pAny = p as unknown as { tanggal_ajukan?: Date | string; created_at?: Date | string };
      if (pAny.tanggal_ajukan) return new Date(pAny.tanggal_ajukan);
      if (pAny.created_at) return new Date(pAny.created_at);
      if (p.logs && p.logs.length > 0 && p.logs[0].created_at) return new Date(p.logs[0].created_at);
      return new Date(trx.closing_at);
    };

    const earliestBankDate =
      trx.pengajuan_kpr.length > 0
        ? toWibDay(
          [...trx.pengajuan_kpr].sort(
            (a, b) => getBankStart(a).getTime() - getBankStart(b).getTime()
          )[0] ? getBankStart([...trx.pengajuan_kpr].sort((a, b) => getBankStart(a).getTime() - getBankStart(b).getTime())[0]) : null
        )
        : null;
    const enterBankLog = trx.logs.find((l) => getLogDetailSesudah(l) === "PROSES_BANK");

    if (trx.tahap_detail === "AKAD" || trx.tahap_detail === "BAST") {
      bankStatus = "COMPLETED";
      bankIsActive = false;
      bankStart = earliestBankDate || (enterBankLog ? toWibDay(enterBankLog.created_at) : itjDay);
      const leaveBankLog = trx.logs.find(
        (l) => getLogDetailSesudah(l) === "AKAD" || getLogDetailSesudah(l) === "BAST"
      );
      bankEnd = leaveBankLog
        ? toWibDay(leaveBankLog.created_at)
        : (trx.tgl_akad ? toWibDay(trx.tgl_akad) : todayStr);
    } else if (trx.tahap_detail === "PROSES_BANK") {
      bankStatus = isCancelled ? "CANCELLED" : "IN_PROGRESS";
      bankIsActive = !isCancelled;
      bankStart = earliestBankDate || (enterBankLog ? toWibDay(enterBankLog.created_at) : itjDay);
      bankEnd = isCancelled ? toWibDay(trx.cancelled_at || trx.updated_at) : null;
    } else if (isCancelled) {
      const reachedBank =
        trx.logs.some((l) => getLogDetailSesudah(l) === "PROSES_BANK") ||
        trx.pengajuan_kpr.length > 0;
      bankStatus = reachedBank ? "CANCELLED" : "NOT_STARTED";
      bankIsActive = false;
      bankStart = reachedBank ? earliestBankDate || itjDay : null;
      bankEnd = reachedBank ? toWibDay(trx.cancelled_at || trx.updated_at) : null;
    } else if (trx.tahap_detail === "PEMBERKASAN") {
      if (trx.pengajuan_kpr.length > 0) {
        bankStatus = "IN_PROGRESS";
        bankStart = earliestBankDate;
      } else {
        bankStatus = "NOT_STARTED";
      }
      bankIsActive = false;
    }

    const bankDuration = bankStart
      ? computeCalendarDays(bankStart, bankEnd || todayStr)
      : null;

    // Build branch cards per bank submission
    const bankBranches: MacroStageBranchBank[] = trx.pengajuan_kpr.map((p) => {
      let bStatusVariant: "emerald" | "blue" | "amber" | "rose" | "slate" | "purple" = "slate";
      let bStatusLabel = String(p.status);
      if (p.status === "SP3K") {
        bStatusVariant = "emerald";
        bStatusLabel = "Disetujui (SP3K)";
      } else if (p.status === "VERIFIKASI") {
        bStatusVariant = "blue";
        bStatusLabel = "Verifikasi Bank";
      } else if (p.status === "OTS") {
        bStatusVariant = "blue";
        bStatusLabel = "Survey OTS";
      } else if (p.status === "WAWANCARA") {
        bStatusVariant = "blue";
        bStatusLabel = "Wawancara";
      } else if (p.status === "DIAJUKAN") {
        bStatusVariant = "blue";
        bStatusLabel = "Diajukan ke Bank";
      } else if (p.status === "DITOLAK") {
        bStatusVariant = "rose";
        bStatusLabel = "Ditolak";
      } else if (p.status === "DIBATALKAN") {
        bStatusVariant = "slate";
        bStatusLabel = "Dibatalkan";
      }

      const pAny = p as unknown as {
        tanggal_ajukan?: Date | string;
        tanggal_keputusan?: Date | string | null;
        created_at?: Date | string;
        updated_at?: Date | string;
        nik_pemohon_snapshot?: string;
        nama_pemohon_snapshot?: string;
      };

      const bStartDate = pAny.tanggal_ajukan || pAny.created_at || (p.logs?.[0]?.created_at) || new Date();
      const bStart = toWibDay(bStartDate);
      let bEnd: string | null = null;
      if (p.status === "SP3K" || p.status === "DITOLAK" || p.status === "DIBATALKAN") {
        if (pAny.tanggal_keputusan) {
          bEnd = toWibDay(pAny.tanggal_keputusan);
        } else {
          const terminalLog = p.logs?.find((l) => l.status_sesudah === p.status);
          bEnd = terminalLog
            ? toWibDay(terminalLog.created_at)
            : pAny.updated_at
              ? toWibDay(pAny.updated_at)
              : bStart;
        }
      }
      const bDuration = computeCalendarDays(bStart, bEnd || todayStr);

      const riwayatPemohon = (trx.riwayat_pemohon || [])
        .filter(
          (r) =>
            r.bank_id === p.bank_id ||
            r.pengajuan_lama_id === p.id ||
            r.pengajuan_baru_id === p.id ||
            r.pemohon_lama_id === p.pemohon_transaksi_id ||
            r.pemohon_baru_id === p.pemohon_transaksi_id
        )
        .map((r) => ({
          id: r.id,
          tanggal: toWibDay(r.created_at),
          alasan: r.alasan,
          pemohonLamaNama: r.pemohon_lama?.nama || "-",
          pemohonBaruNama: r.pemohon_baru?.nama || "-",
          actorNama: r.actor?.nama || null,
        }));

      const stepLogs = (p.logs || []).map((l) => ({
        id: l.id,
        statusSebelum: l.status_sebelum,
        statusSesudah: l.status_sesudah,
        catatan: l.catatan,
        tanggal: formatTimestampWIB(l.created_at),
        actorNama: l.actor?.nama || null,
      }));

      const applicantName = p.pemohon_transaksi?.nama || pAny.nama_pemohon_snapshot || "-";
      const applicantNik = (p.pemohon_transaksi as { nik?: string } | undefined)?.nik || pAny.nik_pemohon_snapshot || "-";
      const isPrimaryApplicant = Boolean((p.pemohon_transaksi as { is_primary?: boolean } | undefined)?.is_primary);

      return {
        pengajuanId: p.id,
        nomorPengajuan: p.nomor_pengajuan,
        bankId: p.bank_id,
        bankName: p.bank.nama,
        bankKode: p.bank.kode,
        status: p.status,
        statusLabel: bStatusLabel,
        statusVariant: bStatusVariant,
        applicantId: p.pemohon_transaksi?.id || 0,
        applicantName,
        applicantNik,
        isPrimaryApplicant,
        startDate: bStart,
        endDate: bEnd,
        startDateFormatted: formatDateOnly(bStart),
        endDateFormatted: bEnd ? formatDateOnly(bEnd) : null,
        durationDays: bDuration,
        durationLabel: formatDurationLabel(bDuration),
        riwayatPemohon,
        stepLogs,
      };
    });

    const bankEvents = events.filter(
      (e) =>
        e.category === "BANK_SUBMISSION" ||
        e.category === "BANK_STAGE" ||
        (e.category === "STATUS_CHANGE" &&
          (e.metadata?.detailSesudah === "PROSES_BANK" ||
            e.metadata?.detailSebelum === "PROSES_BANK"))
    );

    macroStages.push({
      key: "PROSES_BANK",
      label: "Proses Bank",
      description: "Pengajuan KPR, analisa perbankan, wawancara, OTS, hingga persetujuan (SP3K)",
      status: bankStatus,
      statusLabel:
        bankStatus === "COMPLETED"
          ? "Selesai"
          : bankStatus === "IN_PROGRESS"
            ? "Sedang Berjalan"
            : bankStatus === "CANCELLED"
              ? "Dibatalkan"
              : "Belum Mulai",
      isActive: bankIsActive,
      startDate: bankStart,
      endDate: bankEnd,
      startDateFormatted: bankStart ? formatDateOnly(bankStart) : null,
      endDateFormatted: bankEnd ? formatDateOnly(bankEnd) : null,
      durationDays: bankDuration,
      durationLabel: formatDurationLabel(bankDuration),
      summaryText:
        bankBranches.length > 0
          ? `${bankBranches.length} Pengajuan Bank • ${bankBranches.filter((b) => b.status === "SP3K").length
          } Disetujui (SP3K)`
          : "Belum ada pengajuan ke bank",
      bankBranches,
      events: bankEvents,
    });
  }

  // --- Stage 4: PEMBAYARAN ---
  const validPayments = trx.pembayaran.filter((p) => !p.is_void);
  const totalPaid = validPayments.reduce((acc, p) => acc + Number(p.nominal), 0);
  const hargaDeal = Number(trx.harga_deal);
  const isPaidOff = trx.lunas_at !== null || (totalPaid >= hargaDeal && hargaDeal > 0);

  let payStatus: MacroStageStatus = "NOT_STARTED";
  let payIsActive = false;
  let payStart: string | null = null;
  let payEnd: string | null = null;

  if (
    isPaidOff ||
    trx.tahap_detail === "BAST" ||
    (trx.metode_bayar === "KPR" && (trx.tahap_detail === "AKAD" || trx.tgl_akad !== null))
  ) {
    payStatus = "COMPLETED";
    payIsActive = false;
    payStart =
      validPayments.length > 0
        ? toWibDay(validPayments[0].tgl_bayar || validPayments[0].created_at)
        : itjDay;
    payEnd = trx.lunas_at
      ? toWibDay(trx.lunas_at)
      : validPayments.length > 0
        ? toWibDay(
          validPayments[validPayments.length - 1].tgl_bayar ||
          validPayments[validPayments.length - 1].created_at
        )
        : todayStr;
  } else if (isCancelled) {
    payStatus = validPayments.length > 0 ? "CANCELLED" : "NOT_STARTED";
    payIsActive = false;
    payStart =
      validPayments.length > 0
        ? toWibDay(validPayments[0].tgl_bayar || validPayments[0].created_at)
        : null;
    payEnd = validPayments.length > 0 ? toWibDay(trx.cancelled_at || trx.updated_at) : null;
  } else if (
    validPayments.length > 0 ||
    trx.tahap_detail === "PEMBAYARAN_BERTAHAP" ||
    trx.tahap_detail === "PELUNASAN"
  ) {
    payStatus = "IN_PROGRESS";
    payIsActive =
      trx.metode_bayar !== "KPR" &&
      (trx.tahap_detail === "PEMBAYARAN_BERTAHAP" || trx.tahap_detail === "PELUNASAN");
    payStart =
      validPayments.length > 0
        ? toWibDay(validPayments[0].tgl_bayar || validPayments[0].created_at)
        : itjDay;
    payEnd = null;
  }

  const payDuration = payStart ? computeCalendarDays(payStart, payEnd || todayStr) : null;
  const payEvents = events.filter(
    (e) =>
      e.category === "PAYMENT" ||
      (e.category === "STATUS_CHANGE" &&
        (e.metadata?.detailSesudah === "PEMBAYARAN_BERTAHAP" ||
          e.metadata?.detailSesudah === "PELUNASAN"))
  );

  macroStages.push({
    key: "PEMBAYARAN",
    label: "Pembayaran",
    description:
      trx.metode_bayar === "KPR"
        ? "Pembayaran ITJ & Uang Muka (DP) ke Pengembang"
        : "Pembayaran bertahap hingga pelunasan unit ke Pengembang",
    status: payStatus,
    statusLabel:
      payStatus === "COMPLETED"
        ? "Selesai"
        : payStatus === "IN_PROGRESS"
          ? "Sedang Berjalan"
          : payStatus === "CANCELLED"
            ? "Dibatalkan"
            : "Belum Mulai",
    isActive: payIsActive,
    startDate: payStart,
    endDate: payEnd,
    startDateFormatted: payStart ? formatDateOnly(payStart) : null,
    endDateFormatted: payEnd ? formatDateOnly(payEnd) : null,
    durationDays: payDuration,
    durationLabel: formatDurationLabel(payDuration),
    summaryText: `Terbayar Rp ${totalPaid.toLocaleString("id-ID")} dari Rp ${hargaDeal.toLocaleString("id-ID")} (${validPayments.length} transaksi)`,
    events: payEvents,
  });

  // --- Stage 5: AKAD ---
  let akadStatus: MacroStageStatus = "NOT_STARTED";
  let akadIsActive = false;
  let akadStart: string | null = null;
  let akadEnd: string | null = null;

  if (trx.tgl_akad !== null) {
    akadStatus = "COMPLETED";
    akadIsActive = false;
    const enterAkadLog = trx.logs.find((l) => getLogDetailSesudah(l) === "AKAD");
    akadStart = enterAkadLog
      ? toWibDay(enterAkadLog.created_at)
      : (trx.rencana_akad_at ? toWibDay(trx.rencana_akad_at) : toWibDay(trx.tgl_akad));
    akadEnd = toWibDay(trx.tgl_akad);
  } else if (isCancelled) {
    const reachedAkad =
      trx.logs.some((l) => getLogDetailSesudah(l) === "AKAD") || trx.tahap_detail === "AKAD";
    akadStatus = reachedAkad ? "CANCELLED" : "NOT_STARTED";
    akadIsActive = false;
    akadStart = reachedAkad ? toWibDay(trx.rencana_akad_at || trx.closing_at) : null;
    akadEnd = reachedAkad ? toWibDay(trx.cancelled_at || trx.updated_at) : null;
  } else if (trx.tahap_detail === "AKAD" || trx.rencana_akad_at !== null) {
    akadStatus = "IN_PROGRESS";
    akadIsActive = trx.tahap_detail === "AKAD";
    const enterAkadLog = trx.logs.find((l) => getLogDetailSesudah(l) === "AKAD");
    akadStart = enterAkadLog
      ? toWibDay(enterAkadLog.created_at)
      : (trx.rencana_akad_at ? toWibDay(trx.rencana_akad_at) : null);
    akadEnd = null;
  }

  const akadDuration = akadStart ? computeCalendarDays(akadStart, akadEnd || todayStr) : null;
  const akadEvents = events.filter(
    (e) =>
      e.category === "AKAD" ||
      (e.category === "STATUS_CHANGE" &&
        (e.metadata?.detailSesudah === "AKAD" ||
          e.metadata?.detailSesudah === "AKAD_KREDIT" ||
          e.metadata?.detailSesudah === "AJB"))
  );

  macroStages.push({
    key: "AKAD",
    label: "Akad & AJB",
    description: "Penandatanganan Akta Jual Beli (AJB) atau Perjanjian Kredit dengan Notaris",
    status: akadStatus,
    statusLabel:
      akadStatus === "COMPLETED"
        ? "Selesai"
        : akadStatus === "IN_PROGRESS"
          ? "Sedang Berjalan"
          : akadStatus === "CANCELLED"
            ? "Dibatalkan"
            : "Belum Mulai",
    isActive: akadIsActive,
    startDate: akadStart,
    endDate: akadEnd,
    startDateFormatted: akadStart ? formatDateOnly(akadStart) : null,
    endDateFormatted: akadEnd ? formatDateOnly(akadEnd) : null,
    durationDays: akadDuration,
    durationLabel: formatDurationLabel(akadDuration),
    summaryText: trx.tgl_akad
      ? `Terlaksana ${formatDateOnly(trx.tgl_akad)} bersama ${trx.nama_notaris || "Notaris"}`
      : trx.rencana_akad_at
        ? `Dijadwalkan ${formatDateOnly(trx.rencana_akad_at)}`
        : "Belum dijadwalkan",
    events: akadEvents,
  });

  // --- Stage 6: BAST ---
  let bastStatus: MacroStageStatus = "NOT_STARTED";
  let bastIsActive = false;
  let bastStart: string | null = null;
  let bastEnd: string | null = null;

  if (trx.tgl_bast !== null) {
    bastStatus = "COMPLETED";
    bastIsActive = false;
    const enterBastLog = trx.logs.find((l) => getLogDetailSesudah(l) === "BAST");
    bastStart = enterBastLog
      ? toWibDay(enterBastLog.created_at)
      : (trx.rencana_bast_at ? toWibDay(trx.rencana_bast_at) : toWibDay(trx.tgl_bast));
    bastEnd = toWibDay(trx.tgl_bast);
  } else if (isCancelled) {
    bastStatus = "NOT_STARTED";
    bastIsActive = false;
  } else if (trx.tahap_detail === "BAST" || trx.rencana_bast_at !== null) {
    bastStatus = "IN_PROGRESS";
    bastIsActive = trx.tahap_detail === "BAST";
    const enterBastLog = trx.logs.find((l) => getLogDetailSesudah(l) === "BAST");
    bastStart = enterBastLog
      ? toWibDay(enterBastLog.created_at)
      : (trx.rencana_bast_at ? toWibDay(trx.rencana_bast_at) : null);
    bastEnd = null;
  }

  const bastDuration = bastStart ? computeCalendarDays(bastStart, bastEnd || todayStr) : null;
  const bastEvents = events.filter(
    (e) =>
      e.category === "BAST" ||
      e.category === "CONSTRUCTION" ||
      (e.category === "STATUS_CHANGE" && e.metadata?.detailSesudah === "BAST")
  );

  macroStages.push({
    key: "BAST",
    label: "Serah Terima (BAST)",
    description: "Pemeriksaan fisik bangunan dan penyerahan kunci unit",
    status: bastStatus,
    statusLabel:
      bastStatus === "COMPLETED"
        ? "Selesai"
        : bastStatus === "IN_PROGRESS"
          ? "Sedang Berjalan"
          : "Belum Mulai",
    isActive: bastIsActive,
    startDate: bastStart,
    endDate: bastEnd,
    startDateFormatted: bastStart ? formatDateOnly(bastStart) : null,
    endDateFormatted: bastEnd ? formatDateOnly(bastEnd) : null,
    durationDays: bastDuration,
    durationLabel: formatDurationLabel(bastDuration),
    summaryText: trx.tgl_bast
      ? `Terlaksana ${formatDateOnly(trx.tgl_bast)} (Unit Blok ${trx.unit.blok})`
      : trx.rencana_bast_at
        ? `Dijadwalkan ${formatDateOnly(trx.rencana_bast_at)}`
        : "Belum dijadwalkan",
    events: bastEvents,
  });

  // Duration Summary (Strict rule: total duration = ITJ to BAST/cancellation/today, NOT sum of stages)
  let trxEndDate = todayStr;
  if (trx.tgl_bast) {
    trxEndDate = toWibDay(trx.tgl_bast);
  } else if (trx.cancelled_at) {
    trxEndDate = toWibDay(trx.cancelled_at);
  }

  const totalTransactionDays = computeCalendarDays(itjDay, trxEndDate);
  const activeStage = macroStages.find((s) => s.isActive);

  const durationSummary: DurationSummary = {
    leadDays: leadDuration,
    leadDaysLabel: formatDurationLabel(leadDuration),
    totalTransactionDays,
    totalTransactionDaysLabel: formatDurationLabel(totalTransactionDays),
    itjDate: itjDay,
    itjDateFormatted: formatDateOnly(itjDay),
    currentTahapDetail: trx.tahap_detail,
    activeMacroStage: activeStage?.key || null,
    isCompleted,
    isCancelled,
  };

  return {
    lead: lead
      ? {
        id: lead.id,
        nama: lead.nama,
        noHp: lead.no_hp,
        sumber: lead.sumber,
        minatTipe: lead.minat_tipe,
        assignedMarketing: lead.marketing?.nama || null,
        createdAt: toWibDay(lead.created_at),
      }
      : null,
    transaksi: {
      id: trx.id,
      itjId: trx.itj_id,
      unitBlok: trx.unit.blok,
      unitTipe: trx.unit.tipe.nama_tipe,
      customerName: trx.customer.nama_ktp,
      customerNik: trx.customer.nik,
      metodeBayar: trx.metode_bayar,
      hargaDeal: Number(trx.harga_deal),
      tahapDetail: trx.tahap_detail,
      closingAt: toWibDay(trx.closing_at),
      picName: trx.pic.nama,
      pengajuanKprTerpilihId: trx.pengajuan_kpr_terpilih_id ?? null,
      applicants: trx.pemohon_transaksi.map((p) => ({
        id: p.id,
        nama: p.nama,
        nik: p.nik,
        status: p.status,
        isPrimary: p.is_primary,
        urutan: p.urutan,
      })),
    },
    milestones: {
      akad: akadMilestone,
      bast: bastMilestone,
    },
    sprList: (trx.spr || []).map((s) => ({
      id: s.id,
      nomorSpr: s.nomor_spr,
      status: s.status,
      tanggalTerbit: toWibDay(s.tanggal_terbit),
      namaPemohon: s.nama_pemohon,
      nikPemohon: s.nik_pemohon,
      blok: s.blok,
      createdByName: s.created_by?.nama || "-",
    })),
    unitChanges: (trx.riwayat_unit || []).map((u) => ({
      id: u.id,
      jenis: u.jenis,
      swapRef: u.swap_ref,
      unitLamaBlok: u.unit_lama?.blok || "-",
      unitBaruBlok: u.unit_baru?.blok || "-",
      alasan: u.alasan,
      createdAt: toWibDay(u.created_at),
      actorName: u.actor?.nama || "-",
    })),
    events,
    stats: {
      totalEvents: events.length,
      leadEventsCount: events.filter((e) => e.phase === "LEAD").length,
      transaksiEventsCount: events.filter((e) => e.phase === "TRANSAKSI").length,
      bankSubmissionsCount: trx.metode_bayar === "KPR" ? trx.pengajuan_kpr.length : 0,
      paymentsCount: trx.pembayaran.filter((p) => !p.is_void).length,
    },
    macroStages,
    durationSummary,
  };
}
