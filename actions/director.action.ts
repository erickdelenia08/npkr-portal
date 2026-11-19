"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Prisma, SumberLead } from "@/generated/prisma";
import { buildTransactionJourney } from "@/lib/journey/journey-service";
import type { TransactionJourneyData } from "@/lib/journey/types";
import type { PlainPaymentItem } from "@/components/shared/transaction-financial-summary";
import { MAKRO_OF } from "@/lib/transaksi/stage-map";
import {
  monthRangeWIB,
  monthRangeDateOnly,
  parseMonthParam,
  bulanLabel,
  formatDateOnly,
  formatTimestampWIB,
  todayWIB,
  toWibDay,
} from "@/lib/date/wib";

export interface DirectorLeadItem {
  id: number;
  nama: string;
  no_hp: string | null;
  sumber: string;
  status: string;
  createdAtRaw: string;
  createdAtFormatted: string;
  marketingName: string;
}

export interface DirectorDiBankItem {
  transaksiId: number;
  customerNama: string;
  unitBlok: string;
  unitNomor: string | null;
  bankNama: string;
  statusPengajuan: string;
  tanggalAjukanFormatted: string;
  picName: string;
}

export interface DirectorSp3kItem {
  transaksiId: number;
  customerNama: string;
  unitBlok: string;
  unitNomor: string | null;
  bankNama: string;
  statusPengajuan: string;
  tanggalPencapaianFormatted: string;
  picName: string;
}

export interface DirectorAkadItem {
  transaksiId: number;
  customerNama: string;
  unitBlok: string;
  unitNomor: string | null;
  rencanaAkadAtFormatted: string;
  tglAkadFormatted: string;
  tahapDetail: string;
  picName: string;
  isRencanaInPeriod: boolean;
  isAktualInPeriod: boolean;
}

export interface DirectorBastItem {
  transaksiId: number;
  customerNama: string;
  unitBlok: string;
  unitNomor: string | null;
  rencanaBastAtFormatted: string;
  tglBastFormatted: string;
  tahapDetail: string;
  picName: string;
  isRencanaInPeriod: boolean;
  isAktualInPeriod: boolean;
}

export interface DirectorAgendaSummaryItem {
  transaksiId: number;
  customerNama: string;
  unitBlok: string;
  unitNomor: string | null;
  tanggalRencanaFormatted: string;
  tanggalAktualFormatted: string | null;
  picName: string;
  isTerlambat: boolean;
  jenis: "AKAD" | "BAST";
}

export type AgendaTab = "akad" | "bast";
export type AgendaSubFilter = "upcoming" | "terlaksana" | "semua";
export type AgendaStatus = "AKAN_DATANG" | "TERLAMBAT" | "TERLAKSANA";

export interface DirectorAgendaItem {
  transaksiId: number;
  namaPembeli: string;
  namaPemohon: string | null;
  isPemohonBerbeda: boolean;
  unitBlok: string;
  unitNomor: string | null;
  tipeUnitNama: string | null;
  tanggalRencanaFormatted: string | null;
  tanggalRencanaRaw: string | null;
  tanggalAktualFormatted: string | null;
  tanggalAktualRaw: string | null;
  picId: number;
  picNama: string;
  lokasi: string | null;
  statusAgenda: AgendaStatus;
  statusAgendaLabel: string;
  jenis: "AKAD" | "BAST";
  metodeBayar: string;
  tahapDetail: string;
}

export interface DirectorAgendaFilterOptions {
  pics: Array<{ id: number; nama: string }>;
}

export interface DirectorAgendaData {
  items: DirectorAgendaItem[];
  counts: {
    upcoming: number;
    terlaksana: number;
    semua: number;
  };
  filterOptions: DirectorAgendaFilterOptions;
}

export interface DirectorDashboardData {
  year: number;
  month: number;
  bulanLabel: string;
  currentMonthKey: string;
  metrics: {
    leadMasuk: {
      total: number;
      items: DirectorLeadItem[];
    };
    diBank: {
      totalUnik: number;
      items: DirectorDiBankItem[];
    };
    sp3k: {
      totalUnik: number;
      items: DirectorSp3kItem[];
    };
    akad: {
      totalUnik: number;
      rencanaCount: number;
      aktualCount: number;
      items: DirectorAkadItem[];
    };
    bast: {
      totalUnik: number;
      rencanaCount: number;
      aktualCount: number;
      items: DirectorBastItem[];
    };
  };
  upcomingAgendas: {
    akad: DirectorAgendaSummaryItem[];
    bast: DirectorAgendaSummaryItem[];
  };
}

/**
 * Enforce DIRECTOR role for all queries in this action.
 */
async function enforceDirectorAccess(): Promise<void> {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Tidak terautentikasi. Silakan login terlebih dahulu.");
  }
  if (session.user.role !== "DIRECTOR") {
    throw new Error("Akses ditolak: Hanya role DIRECTOR yang memiliki akses.");
  }
}

/**
 * Helper to determine lead milestone status from milestone dates.
 */
function getLeadStatusLabel(lead: {
  lost_at: Date | null;
  survei_selesai_at: Date | null;
  survei_jadwal_at: Date | null;
}): string {
  if (lead.lost_at) return "LOST";
  if (lead.survei_selesai_at) return "SUDAH SURVEI";
  if (lead.survei_jadwal_at) return "SURVEI DIJADWALKAN";
  return "LEAD MASUK";
}

/**
 * Fetch Executive Director Dashboard data for given year and month.
 */
export async function getDirectorDashboardData(
  rawBulan?: string | null
): Promise<DirectorDashboardData> {
  await enforceDirectorAccess();

  const { year, month, key: currentMonthKey } = parseMonthParam(rawBulan);
  const labelBulan = bulanLabel(year, month);

  // Timezone range: WIB for timestamps (Lead created_at, PengajuanKPR tanggal_ajukan & logs)
  const { start: startWib, end: endWib } = monthRangeWIB(year, month);

  // Date-only range: UTC midnight bounds for @db.Date columns (rencana_akad_at, tgl_akad, etc.)
  const { start: startDateOnly, end: endDateOnly } = monthRangeDateOnly(year, month);

  // 1. Metric: Lead Masuk (seluruh lead dibuat pada bulan terpilih)
  const leads = await prisma.lead.findMany({
    where: {
      created_at: {
        gte: startWib,
        lt: endWib,
      },
    },
    select: {
      id: true,
      nama: true,
      no_hp: true,
      sumber: true,
      created_at: true,
      lost_at: true,
      survei_jadwal_at: true,
      survei_selesai_at: true,
      marketing: {
        select: {
          nama: true,
        },
      },
    },
    orderBy: {
      created_at: "desc",
    },
  });

  const leadItems: DirectorLeadItem[] = leads.map((lead) => ({
    id: lead.id,
    nama: lead.nama,
    no_hp: lead.no_hp,
    sumber: lead.sumber,
    status: getLeadStatusLabel(lead),
    createdAtRaw: lead.created_at.toISOString(),
    createdAtFormatted: formatTimestampWIB(lead.created_at),
    marketingName: lead.marketing?.nama || "Belum Ditugaskan",
  }));

  // 2. Metric: Di Bank (jumlah transaksi unik yang pengajuan KPR-nya mencapai tahap proses bank pada bulan terpilih)
  const pengajuanDiBank = await prisma.pengajuanKPR.findMany({
    where: {
      OR: [
        {
          tanggal_ajukan: {
            gte: startWib,
            lt: endWib,
          },
        },
        {
          logs: {
            some: {
              status_sesudah: {
                in: ["DIAJUKAN", "WAWANCARA", "OTS", "VERIFIKASI", "SP3K"],
              },
              created_at: {
                gte: startWib,
                lt: endWib,
              },
            },
          },
        },
      ],
    },
    select: {
      id: true,
      transaksi_id: true,
      status: true,
      tanggal_ajukan: true,
      bank: {
        select: {
          nama: true,
        },
      },
      logs: {
        where: {
          status_sesudah: {
            in: ["DIAJUKAN", "WAWANCARA", "OTS", "VERIFIKASI", "SP3K"],
          },
          created_at: {
            gte: startWib,
            lt: endWib,
          },
        },
        select: {
          created_at: true,
        },
        orderBy: {
          created_at: "asc",
        },
        take: 1,
      },
      transaksi: {
        select: {
          id: true,
          customer: {
            select: {
              nama_ktp: true,
            },
          },
          unit: {
            select: {
              blok: true,
              blok_nomor: true,
            },
          },
          pic: {
            select: {
              nama: true,
            },
          },
        },
      },
    },
    orderBy: {
      tanggal_ajukan: "desc",
    },
  });

  // Group by unique transaksi_id
  const diBankMap = new Map<number, DirectorDiBankItem>();
  for (const p of pengajuanDiBank) {
    if (!diBankMap.has(p.transaksi_id)) {
      const achievementDate = p.logs[0]?.created_at || p.tanggal_ajukan;
      diBankMap.set(p.transaksi_id, {
        transaksiId: p.transaksi_id,
        customerNama: p.transaksi.customer.nama_ktp,
        unitBlok: p.transaksi.unit.blok,
        unitNomor:
          p.transaksi.unit.blok_nomor > 0
            ? String(p.transaksi.unit.blok_nomor)
            : null,
        bankNama: p.bank.nama,
        statusPengajuan: p.status,
        tanggalAjukanFormatted: formatTimestampWIB(achievementDate),
        picName: p.transaksi.pic.nama,
      });
    }
  }
  const diBankItems = Array.from(diBankMap.values());

  // 3. Metric: SP3K (jumlah transaksi unik yang mencapai SP3K pada bulan terpilih)
  const sp3kSubmissions = await prisma.pengajuanKPR.findMany({
    where: {
      OR: [
        {
          logs: {
            some: {
              status_sesudah: "SP3K",
              created_at: {
                gte: startWib,
                lt: endWib,
              },
            },
          },
        },
        {
          status: "SP3K",
          tanggal_keputusan: {
            gte: startWib,
            lt: endWib,
          },
        },
      ],
    },
    select: {
      id: true,
      transaksi_id: true,
      status: true,
      tanggal_keputusan: true,
      bank: {
        select: {
          nama: true,
        },
      },
      logs: {
        where: {
          status_sesudah: "SP3K",
          created_at: {
            gte: startWib,
            lt: endWib,
          },
        },
        select: {
          created_at: true,
        },
        orderBy: {
          created_at: "asc",
        },
        take: 1,
      },
      transaksi: {
        select: {
          id: true,
          customer: {
            select: {
              nama_ktp: true,
            },
          },
          unit: {
            select: {
              blok: true,
              blok_nomor: true,
            },
          },
          pic: {
            select: {
              nama: true,
            },
          },
        },
      },
    },
    orderBy: {
      updated_at: "desc",
    },
  });

  // Group by unique transaksi_id
  const sp3kMap = new Map<number, DirectorSp3kItem>();
  for (const s of sp3kSubmissions) {
    if (!sp3kMap.has(s.transaksi_id)) {
      const achieveDate = s.logs[0]?.created_at || s.tanggal_keputusan;
      sp3kMap.set(s.transaksi_id, {
        transaksiId: s.transaksi_id,
        customerNama: s.transaksi.customer.nama_ktp,
        unitBlok: s.transaksi.unit.blok,
        unitNomor:
          s.transaksi.unit.blok_nomor > 0
            ? String(s.transaksi.unit.blok_nomor)
            : null,
        bankNama: s.bank.nama,
        statusPengajuan: s.status,
        tanggalPencapaianFormatted: achieveDate
          ? formatTimestampWIB(achieveDate)
          : "-",
        picName: s.transaksi.pic.nama,
      });
    }
  }
  const sp3kItems = Array.from(sp3kMap.values());

  // 4. Metric: Akad (transaksi unik yang memiliki tanggal rencana atau aktual akad dalam bulan terpilih)
  const akadTransactions = await prisma.transaksi.findMany({
    where: {
      OR: [
        {
          rencana_akad_at: {
            gte: startDateOnly,
            lt: endDateOnly,
          },
        },
        {
          tgl_akad: {
            gte: startDateOnly,
            lt: endDateOnly,
          },
        },
      ],
    },
    select: {
      id: true,
      rencana_akad_at: true,
      tgl_akad: true,
      tahap_detail: true,
      customer: {
        select: {
          nama_ktp: true,
        },
      },
      unit: {
        select: {
          blok: true,
          blok_nomor: true,
        },
      },
      pic: {
        select: {
          nama: true,
        },
      },
    },
    orderBy: [
      { tgl_akad: "desc" },
      { rencana_akad_at: "asc" },
    ],
  });

  let akadRencanaCount = 0;
  let akadAktualCount = 0;
  const akadItems: DirectorAkadItem[] = akadTransactions.map((trx) => {
    const isRencana =
      trx.rencana_akad_at !== null &&
      trx.rencana_akad_at >= startDateOnly &&
      trx.rencana_akad_at < endDateOnly;
    const isAktual =
      trx.tgl_akad !== null &&
      trx.tgl_akad >= startDateOnly &&
      trx.tgl_akad < endDateOnly;

    if (isRencana) akadRencanaCount++;
    if (isAktual) akadAktualCount++;

    return {
      transaksiId: trx.id,
      customerNama: trx.customer.nama_ktp,
      unitBlok: trx.unit.blok,
      unitNomor:
        trx.unit.blok_nomor > 0 ? String(trx.unit.blok_nomor) : null,
      rencanaAkadAtFormatted: formatDateOnly(trx.rencana_akad_at),
      tglAkadFormatted: formatDateOnly(trx.tgl_akad),
      tahapDetail: trx.tahap_detail,
      picName: trx.pic.nama,
      isRencanaInPeriod: isRencana,
      isAktualInPeriod: isAktual,
    };
  });

  // 5. Metric: BAST (transaksi unik yang memiliki tanggal rencana atau aktual BAST dalam bulan terpilih)
  const bastTransactions = await prisma.transaksi.findMany({
    where: {
      OR: [
        {
          rencana_bast_at: {
            gte: startDateOnly,
            lt: endDateOnly,
          },
        },
        {
          tgl_bast: {
            gte: startDateOnly,
            lt: endDateOnly,
          },
        },
      ],
    },
    select: {
      id: true,
      rencana_bast_at: true,
      tgl_bast: true,
      tahap_detail: true,
      customer: {
        select: {
          nama_ktp: true,
        },
      },
      unit: {
        select: {
          blok: true,
          blok_nomor: true,
        },
      },
      pic: {
        select: {
          nama: true,
        },
      },
    },
    orderBy: [
      { tgl_bast: "desc" },
      { rencana_bast_at: "asc" },
    ],
  });

  let bastRencanaCount = 0;
  let bastAktualCount = 0;
  const bastItems: DirectorBastItem[] = bastTransactions.map((trx) => {
    const isRencana =
      trx.rencana_bast_at !== null &&
      trx.rencana_bast_at >= startDateOnly &&
      trx.rencana_bast_at < endDateOnly;
    const isAktual =
      trx.tgl_bast !== null &&
      trx.tgl_bast >= startDateOnly &&
      trx.tgl_bast < endDateOnly;

    if (isRencana) bastRencanaCount++;
    if (isAktual) bastAktualCount++;

    return {
      transaksiId: trx.id,
      customerNama: trx.customer.nama_ktp,
      unitBlok: trx.unit.blok,
      unitNomor:
        trx.unit.blok_nomor > 0 ? String(trx.unit.blok_nomor) : null,
      rencanaBastAtFormatted: formatDateOnly(trx.rencana_bast_at),
      tglBastFormatted: formatDateOnly(trx.tgl_bast),
      tahapDetail: trx.tahap_detail,
      picName: trx.pic.nama,
      isRencanaInPeriod: isRencana,
      isAktualInPeriod: isAktual,
    };
  });

  // 6. Ringkasan Agenda Terdekat (Upcoming / Pending)
  const todayStr = todayWIB();

  // Upcoming Akad: rencana_akad_at != null, tgl_akad == null, tahap_detail != BATAL
  const upcomingAkadRaw = await prisma.transaksi.findMany({
    where: {
      rencana_akad_at: { not: null },
      tgl_akad: null,
      tahap_detail: { not: "BATAL" },
    },
    select: {
      id: true,
      rencana_akad_at: true,
      customer: {
        select: {
          nama_ktp: true,
        },
      },
      unit: {
        select: {
          blok: true,
          blok_nomor: true,
        },
      },
      pic: {
        select: {
          nama: true,
        },
      },
    },
    orderBy: {
      rencana_akad_at: "asc",
    },
    take: 5,
  });

  const upcomingAkad: DirectorAgendaSummaryItem[] = upcomingAkadRaw.map((trx) => {
    const rDateStr = toWibDay(trx.rencana_akad_at);
    return {
      transaksiId: trx.id,
      customerNama: trx.customer.nama_ktp,
      unitBlok: trx.unit.blok,
      unitNomor:
        trx.unit.blok_nomor > 0 ? String(trx.unit.blok_nomor) : null,
      tanggalRencanaFormatted: formatDateOnly(trx.rencana_akad_at),
      tanggalAktualFormatted: null,
      picName: trx.pic.nama,
      isTerlambat: rDateStr !== "" && rDateStr < todayStr,
      jenis: "AKAD",
    };
  });

  // Upcoming BAST: rencana_bast_at != null, tgl_bast == null, tahap_detail != BATAL
  const upcomingBastRaw = await prisma.transaksi.findMany({
    where: {
      rencana_bast_at: { not: null },
      tgl_bast: null,
      tahap_detail: { not: "BATAL" },
    },
    select: {
      id: true,
      rencana_bast_at: true,
      customer: {
        select: {
          nama_ktp: true,
        },
      },
      unit: {
        select: {
          blok: true,
          blok_nomor: true,
        },
      },
      pic: {
        select: {
          nama: true,
        },
      },
    },
    orderBy: {
      rencana_bast_at: "asc",
    },
    take: 5,
  });

  const upcomingBast: DirectorAgendaSummaryItem[] = upcomingBastRaw.map((trx) => {
    const rDateStr = toWibDay(trx.rencana_bast_at);
    return {
      transaksiId: trx.id,
      customerNama: trx.customer.nama_ktp,
      unitBlok: trx.unit.blok,
      unitNomor:
        trx.unit.blok_nomor > 0 ? String(trx.unit.blok_nomor) : null,
      tanggalRencanaFormatted: formatDateOnly(trx.rencana_bast_at),
      tanggalAktualFormatted: null,
      picName: trx.pic.nama,
      isTerlambat: rDateStr !== "" && rDateStr < todayStr,
      jenis: "BAST",
    };
  });

  return {
    year,
    month,
    bulanLabel: labelBulan,
    currentMonthKey,
    metrics: {
      leadMasuk: {
        total: leadItems.length,
        items: leadItems,
      },
      diBank: {
        totalUnik: diBankItems.length,
        items: diBankItems,
      },
      sp3k: {
        totalUnik: sp3kItems.length,
        items: sp3kItems,
      },
      akad: {
        totalUnik: akadItems.length,
        rencanaCount: akadRencanaCount,
        aktualCount: akadAktualCount,
        items: akadItems,
      },
      bast: {
        totalUnik: bastItems.length,
        rencanaCount: bastRencanaCount,
        aktualCount: bastAktualCount,
        items: bastItems,
      },
    },
    upcomingAgendas: {
      akad: upcomingAkad,
      bast: upcomingBast,
    },
  };
}

/**
 * Fetch Agenda Akad & BAST data for Director.
 * - tab: "akad" | "bast"
 */
export async function getDirectorAgendaData(
  tab: AgendaTab = "akad"
): Promise<DirectorAgendaData> {
  await enforceDirectorAccess();

  const todayStr = todayWIB();

  // Query transactions matching the chosen tab (non-BATAL only)
  const transactions = await prisma.transaksi.findMany({
    where: {
      tahap_detail: { not: "BATAL" },
      ...(tab === "akad"
        ? {
            OR: [
              { rencana_akad_at: { not: null } },
              { tgl_akad: { not: null } },
            ],
          }
        : {
            OR: [
              { rencana_bast_at: { not: null } },
              { tgl_bast: { not: null } },
            ],
          }),
    },
    select: {
      id: true,
      metode_bayar: true,
      tahap_detail: true,
      nama_notaris: true,
      rencana_akad_at: true,
      tgl_akad: true,
      rencana_bast_at: true,
      tgl_bast: true,
      customer: {
        select: {
          nama_ktp: true,
        },
      },
      unit: {
        select: {
          blok: true,
          blok_nomor: true,
          tipe: {
            select: {
              nama_tipe: true,
            },
          },
        },
      },
      pic: {
        select: {
          id: true,
          nama: true,
        },
      },
      pemohon_transaksi: {
        where: {
          status: "AKTIF",
          is_primary: true,
        },
        select: {
          nama: true,
        },
        take: 1,
      },
    },
    orderBy:
      tab === "akad"
        ? [{ tgl_akad: "desc" }, { rencana_akad_at: "asc" }]
        : [{ tgl_bast: "desc" }, { rencana_bast_at: "asc" }],
  });

  const items: DirectorAgendaItem[] = transactions.map((trx) => {
    const isAkad = tab === "akad";
    const rencanaDate = isAkad ? trx.rencana_akad_at : trx.rencana_bast_at;
    const aktualDate = isAkad ? trx.tgl_akad : trx.tgl_bast;

    const rencanaRaw = toWibDay(rencanaDate) || null;
    const aktualRaw = toWibDay(aktualDate) || null;

    let statusAgenda: AgendaStatus;
    let statusAgendaLabel: string;

    if (aktualRaw) {
      statusAgenda = "TERLAKSANA";
      statusAgendaLabel = "Terlaksana";
    } else if (rencanaRaw && rencanaRaw < todayStr) {
      statusAgenda = "TERLAMBAT";
      statusAgendaLabel = "Terlambat";
    } else {
      statusAgenda = "AKAN_DATANG";
      statusAgendaLabel = "Akan Datang";
    }

    const pemohon = trx.pemohon_transaksi[0];
    const namaPemohon = pemohon?.nama || null;
    const isPemohonBerbeda = Boolean(
      namaPemohon &&
        namaPemohon.trim().toLowerCase() !==
          trx.customer.nama_ktp.trim().toLowerCase()
    );

    const lokasi = isAkad
      ? trx.nama_notaris
        ? `Notaris ${trx.nama_notaris}`
        : null
      : "Unit Perumahan New Puri Kencana";

    return {
      transaksiId: trx.id,
      namaPembeli: trx.customer.nama_ktp,
      namaPemohon: isPemohonBerbeda ? namaPemohon : null,
      isPemohonBerbeda,
      unitBlok: trx.unit.blok,
      unitNomor:
        trx.unit.blok_nomor > 0 ? String(trx.unit.blok_nomor) : null,
      tipeUnitNama: trx.unit.tipe?.nama_tipe || null,
      tanggalRencanaFormatted: formatDateOnly(rencanaDate),
      tanggalRencanaRaw: rencanaRaw,
      tanggalAktualFormatted: formatDateOnly(aktualDate),
      tanggalAktualRaw: aktualRaw,
      picId: trx.pic.id,
      picNama: trx.pic.nama,
      lokasi,
      statusAgenda,
      statusAgendaLabel,
      jenis: isAkad ? "AKAD" : "BAST",
      metodeBayar: trx.metode_bayar,
      tahapDetail: trx.tahap_detail,
    };
  });

  // Calculate counts for subfilters
  let upcomingCount = 0;
  let terlaksanaCount = 0;

  for (const item of items) {
    if (item.statusAgenda === "TERLAKSANA") {
      terlaksanaCount++;
    } else {
      upcomingCount++; // AKAN_DATANG or TERLAMBAT
    }
  }

  // Get list of active PICs
  const pics = await prisma.user.findMany({
    where: {
      role: "MARKETING",
      isActive: true,
    },
    select: {
      id: true,
      nama: true,
    },
    orderBy: {
      nama: "asc",
    },
  });

  return {
    items,
    counts: {
      upcoming: upcomingCount,
      terlaksana: terlaksanaCount,
      semua: items.length,
    },
    filterOptions: {
      pics,
    },
  };
}

export interface DirectorLeadFilter {
  startDate?: string;
  endDate?: string;
  status?: string;
  marketingId?: number;
  sumber?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface DirectorLeadListItem {
  id: number;
  nama: string;
  noHp: string | null;
  sumber: string;
  marketingId: number | null;
  marketingNama: string;
  status: string;
  statusBadgeColor: string;
  createdAtRaw: string;
  createdAtFormatted: string;
  lastActivityAtFormatted: string | null;
  lastActivityJenis: string | null;
  lastActivityCatatan: string | null;
  closingAtFormatted: string | null;
  transaksiId: number | null;
}

export interface DirectorLeadsResponse {
  leads: DirectorLeadListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  filterOptions: {
    marketingUsers: Array<{ id: number; nama: string }>;
    sumberOptions: string[];
  };
}

function getStatusBadgeStyle(status: string): { label: string; colorClass: string } {
  switch (status) {
    case "LEAD MASUK":
      return { label: "Lead Masuk", colorClass: "bg-sky-50 text-sky-700 border-sky-200" };
    case "SURVEI DIJADWALKAN":
      return { label: "Survei Dijadwalkan", colorClass: "bg-purple-50 text-purple-700 border-purple-200" };
    case "SUDAH SURVEI":
      return { label: "Sudah Survei", colorClass: "bg-indigo-50 text-indigo-700 border-indigo-200" };
    case "ITJ DIAJUKAN":
      return { label: "ITJ Diajukan", colorClass: "bg-amber-50 text-amber-700 border-amber-200" };
    case "CLOSING":
      return { label: "Closing", colorClass: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    case "LOST":
      return { label: "Lost", colorClass: "bg-rose-50 text-rose-700 border-rose-200" };
    default:
      return { label: status, colorClass: "bg-bone text-slate border-mist" };
  }
}

/**
 * Fetch Read-Only Lead list for Director with server-side filters and pagination.
 */
export async function getDirectorLeads(
  filters: DirectorLeadFilter = {}
): Promise<DirectorLeadsResponse> {
  await enforceDirectorAccess();

  const where: Prisma.LeadWhereInput = {};

  // 1. Date Range: Periode Masuk (created_at in WIB)
  if (filters.startDate || filters.endDate) {
    const dateCond: Prisma.DateTimeFilter = {};
    if (filters.startDate) {
      dateCond.gte = new Date(`${filters.startDate}T00:00:00+07:00`);
    }
    if (filters.endDate) {
      dateCond.lte = new Date(`${filters.endDate}T23:59:59.999+07:00`);
    }
    where.created_at = dateCond;
  }

  // 2. Marketing / PIC Filter
  if (
    filters.marketingId !== undefined &&
    filters.marketingId !== null &&
    filters.marketingId > 0
  ) {
    where.marketing_id = filters.marketingId;
  }

  // 3. Sumber Filter
  if (filters.sumber && filters.sumber !== "ALL") {
    where.sumber = filters.sumber as SumberLead;
  }

  // 4. Status Filter
  if (filters.status && filters.status !== "ALL") {
    const s = filters.status.toUpperCase().trim();
    if (s === "LOST") {
      where.lost_at = { not: null };
    } else if (s === "CLOSING") {
      where.lost_at = null;
      where.OR = [
        { itj: { some: { transaksi: { tahap_detail: { not: "BATAL" } } } } },
        { customer: { transaksi: { some: { tahap_detail: { not: "BATAL" } } } } },
      ];
    } else if (s === "ITJ DIAJUKAN") {
      where.lost_at = null;
      where.itj = { some: {} };
    } else if (s === "SUDAH SURVEI") {
      where.survei_selesai_at = { not: null };
      where.lost_at = null;
    } else if (s === "SURVEI DIJADWALKAN") {
      where.survei_jadwal_at = { not: null };
      where.survei_selesai_at = null;
      where.lost_at = null;
    } else if (s === "LEAD MASUK") {
      where.survei_jadwal_at = null;
      where.survei_selesai_at = null;
      where.lost_at = null;
      where.itj = { none: {} };
    }
  }

  // 5. Search by nama or no_hp
  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim();
    const searchCondition: Prisma.LeadWhereInput[] = [
      { nama: { contains: q } },
      { no_hp: { contains: q } },
    ];
    if (where.OR) {
      where.AND = [{ OR: where.OR }, { OR: searchCondition }];
      delete where.OR;
    } else {
      where.OR = searchCondition;
    }
  }

  const page = Math.max(1, filters.page || 1);
  const limit = Math.max(1, Math.min(100, filters.limit || 20));
  const skip = (page - 1) * limit;

  const [total, rawLeads, marketingUsers] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.lead.findMany({
      where,
      select: {
        id: true,
        nama: true,
        no_hp: true,
        sumber: true,
        created_at: true,
        lost_at: true,
        survei_jadwal_at: true,
        survei_selesai_at: true,
        marketing_id: true,
        last_activity_at: true,
        marketing: {
          select: {
            id: true,
            nama: true,
          },
        },
        itj: {
          select: {
            id: true,
            transaksi: {
              select: {
                id: true,
                closing_at: true,
                tahap_detail: true,
              },
            },
          },
          orderBy: { created_at: "desc" },
          take: 1,
        },
        customer: {
          select: {
            transaksi: {
              select: {
                id: true,
                closing_at: true,
                tahap_detail: true,
              },
              take: 1,
            },
          },
        },
        aktivitas: {
          select: {
            jenis: true,
            hasil: true,
            catatan: true,
            created_at: true,
          },
          orderBy: { created_at: "desc" },
          take: 1,
        },
      },
      orderBy: { created_at: "desc" },
      skip,
      take: limit,
    }),
    prisma.user.findMany({
      where: {
        role: "MARKETING",
        isActive: true,
      },
      select: {
        id: true,
        nama: true,
      },
      orderBy: {
        nama: "asc",
      },
    }),
  ]);

  const leads: DirectorLeadListItem[] = rawLeads.map((l) => {
    const itjTrx = l.itj?.[0]?.transaksi;
    const custTrx = l.customer?.transaksi?.[0];
    const activeTrx =
      (itjTrx && itjTrx.tahap_detail !== "BATAL" ? itjTrx : null) ||
      (custTrx && custTrx.tahap_detail !== "BATAL" ? custTrx : null);

    const hasActiveClosing = Boolean(activeTrx);
    let computedStatus = "LEAD MASUK";
    if (l.lost_at) {
      computedStatus = "LOST";
    } else if (hasActiveClosing) {
      computedStatus = "CLOSING";
    } else if (l.itj.length > 0) {
      computedStatus = "ITJ DIAJUKAN";
    } else if (l.survei_selesai_at) {
      computedStatus = "SUDAH SURVEI";
    } else if (l.survei_jadwal_at) {
      computedStatus = "SURVEI DIJADWALKAN";
    }

    const { label: statusLabel, colorClass } = getStatusBadgeStyle(computedStatus);

    const lastAct = l.aktivitas[0];
    const lastActDate = lastAct?.created_at || l.last_activity_at;

    return {
      id: l.id,
      nama: l.nama,
      noHp: l.no_hp || null,
      sumber: l.sumber,
      marketingId: l.marketing_id,
      marketingNama: l.marketing?.nama || "Belum Ditugaskan",
      status: statusLabel,
      statusBadgeColor: colorClass,
      createdAtRaw: l.created_at.toISOString(),
      createdAtFormatted: formatTimestampWIB(l.created_at),
      lastActivityAtFormatted: lastActDate ? formatTimestampWIB(lastActDate) : null,
      lastActivityJenis: lastAct?.jenis || null,
      lastActivityCatatan: lastAct?.catatan || null,
      closingAtFormatted: activeTrx?.closing_at ? formatDateOnly(activeTrx.closing_at) : null,
      transaksiId: activeTrx?.id || null,
    };
  });

  const totalPages = Math.ceil(total / limit) || 1;
  const sumberOptions: string[] = [
    "WALK_IN",
    "FACEBOOK_ADS",
    "TIKTOK",
    "INSTAGRAM",
    "WA_KANTOR",
    "REFERRAL",
    "LAINNYA",
  ];

  return {
    leads,
    total,
    page,
    limit,
    totalPages,
    filterOptions: {
      marketingUsers,
      sumberOptions,
    },
  };
}

/* ──────────────────────────────────────────────────────────────────────────
   PHASE 6: TRANSAKSI MONITORING & JOURNEY VIEW FOR DIRECTOR
   ────────────────────────────────────────────────────────────────────────── */

export interface DirectorTransactionFilter {
  search?: string;
  tahapDetail?: string;
  metodeBayar?: string;
  status?: string;
  picId?: number;
  periodeAkadRencanaStart?: string;
  periodeAkadRencanaEnd?: string;
  periodeAkadAktualStart?: string;
  periodeAkadAktualEnd?: string;
  periodeBastRencanaStart?: string;
  periodeBastRencanaEnd?: string;
  periodeBastAktualStart?: string;
  periodeBastAktualEnd?: string;
  page?: number;
  limit?: number;
}

export interface DirectorTransactionListItem {
  id: number;
  namaPembeli: string;
  pembeliNoHp: string | null;
  pembeliNik: string;
  namaPemohon: string | null;
  isPemohonBerbeda: boolean;
  unitBlok: string;
  unitNomor: string | null;
  tipeUnitNama: string | null;
  metodeBayar: string;
  hargaDeal: number;
  hargaDealFormatted: string;
  tahapDetail: string;
  tahapMakro: string;
  rencanaAkadAt: string | null;
  rencanaAkadAtFormatted: string | null;
  tglAkad: string | null;
  tglAkadFormatted: string | null;
  rencanaBastAt: string | null;
  rencanaBastAtFormatted: string | null;
  tglBast: string | null;
  tglBastFormatted: string | null;
  picId: number;
  picNama: string;
  closingAt: string | null;
  closingAtFormatted: string | null;
  statusTransaksi: "AKTIF" | "SELESAI" | "BATAL";
  hasSp3k: boolean;
}

export interface DirectorTransactionsResponse {
  transactions: DirectorTransactionListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  counts: {
    semua: number;
    aktif: number;
    selesai: number;
    batal: number;
  };
  filterOptions: {
    pics: Array<{ id: number; nama: string }>;
    tahapOptions: Array<{ value: string; label: string; macro: string }>;
    metodeOptions: string[];
    statusOptions: string[];
  };
}

export interface DirectorTransactionDetailData {
  transaksi: {
    id: number;
    closingAt: string;
    closingAtFormatted: string;
    tahapDetail: string;
    tahapMakro: string;
    metodeBayar: string;
    hargaDeal: number;
    hargaDealFormatted: string;
    targetItj: number;
    targetDp: number;
    tenorBulan: number | null;
    jenisAkad: string | null;
    namaNotaris: string | null;
    rencanaAkadAt: string | null;
    rencanaAkadAtFormatted: string | null;
    tglAkad: string | null;
    tglAkadFormatted: string | null;
    rencanaBastAt: string | null;
    rencanaBastAtFormatted: string | null;
    tglBast: string | null;
    tglBastFormatted: string | null;
    lunasAt: string | null;
    catatanAdmin: string | null;
    customer: {
      id: number;
      nama_ktp: string;
      nik: string;
      tempat_lahir: string | null;
      tgl_lahir: string | null;
      alamat_ktp: string | null;
      no_hp: string | null;
    };
    unit: {
      id: number;
      blok: string;
      blok_prefix: string;
      blok_nomor: number;
      tipe: {
        nama_tipe: string;
        kategori: string;
        luas_tanah: number;
        luas_bangunan: number;
      };
    };
    pic: {
      id: number;
      nama: string;
      no_hp: string | null;
    };
    activeApplicant: {
      id: number;
      nama: string;
      nik: string;
      isPrimary: boolean;
      statusPernikahan: string | null;
      statusPekerjaan: string | null;
    } | null;
    isPemohonBerbeda: boolean;
    activeSprNumber: string | null;
    hasPembayaran: boolean;
    statusTransaksi: "AKTIF" | "SELESAI" | "BATAL";
  };
  journeyData: TransactionJourneyData;
  financialSummary: {
    hargaDeal: number;
    targetItj: number;
    targetDp: number;
    sisaPelunasan: number;
    totalPaid: number;
    sisaItj: number;
    sisaDp: number;
    payments: PlainPaymentItem[];
  };
}

function formatCurrencyHelper(val?: number | null): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(val ?? 0);
}

function parseDateBoundaryHelper(dateStr?: string): Date | undefined {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return undefined;
  return new Date(`${dateStr}T00:00:00.000Z`);
}

/**
 * Fetch transaction list for Director with comprehensive filters and pagination.
 */
export async function getDirectorTransactions(
  filters: DirectorTransactionFilter = {}
): Promise<DirectorTransactionsResponse> {
  await enforceDirectorAccess();

  const page = Math.max(1, filters.page || 1);
  const limit = Math.max(1, Math.min(100, filters.limit || 15));
  const skip = (page - 1) * limit;

  const where: Prisma.TransaksiWhereInput = {};

  // 1. Search (nama pembeli, nama pemohon, atau blok unit)
  if (filters.search && filters.search.trim() !== "") {
    const q = filters.search.trim();
    where.OR = [
      {
        customer: {
          nama_ktp: {
            contains: q,
          },
        },
      },
      {
        pemohon_transaksi: {
          some: {
            nama: {
              contains: q,
            },
            status: "AKTIF",
          },
        },
      },
      {
        unit: {
          blok: {
            contains: q,
          },
        },
      },
    ];
  }

  // 2. Tahap Detail & Status Transaksi
  if (filters.tahapDetail && filters.tahapDetail !== "ALL") {
    where.tahap_detail = filters.tahapDetail as Prisma.EnumTahapDetailFilter["equals"];
  } else if (filters.status && filters.status !== "ALL") {
    if (filters.status === "AKTIF") {
      where.tahap_detail = {
        notIn: ["BAST", "BATAL"],
      };
    } else if (filters.status === "SELESAI") {
      where.tahap_detail = "BAST";
    } else if (filters.status === "BATAL") {
      where.tahap_detail = "BATAL";
    }
  }

  // 3. Metode Bayar
  if (filters.metodeBayar && filters.metodeBayar !== "ALL") {
    where.metode_bayar = filters.metodeBayar as Prisma.EnumMetodeBayarFilter["equals"];
  }

  // 5. PIC
  if (filters.picId && filters.picId > 0) {
    where.pic_id = filters.picId;
  }

  // 6. Periode Rencana Akad
  if (filters.periodeAkadRencanaStart || filters.periodeAkadRencanaEnd) {
    const dateFilter: Prisma.DateTimeNullableFilter = {};
    const start = parseDateBoundaryHelper(filters.periodeAkadRencanaStart);
    const end = parseDateBoundaryHelper(filters.periodeAkadRencanaEnd);
    if (start) dateFilter.gte = start;
    if (end) dateFilter.lte = end;
    if (start || end) where.rencana_akad_at = dateFilter;
  }

  // 7. Periode Aktual Akad
  if (filters.periodeAkadAktualStart || filters.periodeAkadAktualEnd) {
    const dateFilter: Prisma.DateTimeNullableFilter = {};
    const start = parseDateBoundaryHelper(filters.periodeAkadAktualStart);
    const end = parseDateBoundaryHelper(filters.periodeAkadAktualEnd);
    if (start) dateFilter.gte = start;
    if (end) dateFilter.lte = end;
    if (start || end) where.tgl_akad = dateFilter;
  }

  // 8. Periode Rencana BAST
  if (filters.periodeBastRencanaStart || filters.periodeBastRencanaEnd) {
    const dateFilter: Prisma.DateTimeNullableFilter = {};
    const start = parseDateBoundaryHelper(filters.periodeBastRencanaStart);
    const end = parseDateBoundaryHelper(filters.periodeBastRencanaEnd);
    if (start) dateFilter.gte = start;
    if (end) dateFilter.lte = end;
    if (start || end) where.rencana_bast_at = dateFilter;
  }

  // 9. Periode Aktual BAST
  if (filters.periodeBastAktualStart || filters.periodeBastAktualEnd) {
    const dateFilter: Prisma.DateTimeNullableFilter = {};
    const start = parseDateBoundaryHelper(filters.periodeBastAktualStart);
    const end = parseDateBoundaryHelper(filters.periodeBastAktualEnd);
    if (start) dateFilter.gte = start;
    if (end) dateFilter.lte = end;
    if (start || end) where.tgl_bast = dateFilter;
  }

  const [
    total,
    rawTransactions,
    picUsers,
    countSemua,
    countAktif,
    countSelesai,
    countBatal,
  ] = await Promise.all([
    prisma.transaksi.count({ where }),
    prisma.transaksi.findMany({
      where,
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
          },
        },
        pemohon_transaksi: {
          where: {
            status: "AKTIF",
          },
          orderBy: {
            urutan: "asc",
          },
        },
        pengajuan_kpr: {
          select: {
            status: true,
          },
        },
      },
      orderBy: {
        created_at: "desc",
      },
      skip,
      take: limit,
    }),
    prisma.user.findMany({
      where: {
        role: { in: ["MARKETING", "ADMIN", "MANAGER"] },
        isActive: true,
      },
      select: {
        id: true,
        nama: true,
      },
      orderBy: {
        nama: "asc",
      },
    }),
    prisma.transaksi.count(),
    prisma.transaksi.count({
      where: { tahap_detail: { notIn: ["BAST", "BATAL"] } },
    }),
    prisma.transaksi.count({
      where: { tahap_detail: "BAST" },
    }),
    prisma.transaksi.count({
      where: { tahap_detail: "BATAL" },
    }),
  ]);

  const transactions: DirectorTransactionListItem[] = rawTransactions.map((trx) => {
    const primaryPemohon =
      trx.pemohon_transaksi.find((p) => p.is_primary) ||
      trx.pemohon_transaksi[0] ||
      null;

    const isPemohonBerbeda =
      trx.metode_bayar === "KPR" &&
      !!primaryPemohon &&
      (primaryPemohon.customer_id !== trx.customer_id ||
        primaryPemohon.nama.trim().toLowerCase() !== trx.customer.nama_ktp.trim().toLowerCase() ||
        (Boolean(primaryPemohon.nik) && primaryPemohon.nik !== trx.customer.nik));

    const statusTransaksi: "AKTIF" | "SELESAI" | "BATAL" =
      trx.tahap_detail === "BATAL"
        ? "BATAL"
        : trx.tahap_detail === "BAST"
        ? "SELESAI"
        : "AKTIF";

    const hasSp3k = trx.pengajuan_kpr.some((p) => p.status === "SP3K");
    const hargaDeal = Number(trx.harga_deal);

    return {
      id: trx.id,
      namaPembeli: trx.customer.nama_ktp,
      pembeliNoHp: trx.customer.no_hp || null,
      pembeliNik: trx.customer.nik,
      namaPemohon: trx.metode_bayar === "KPR" && primaryPemohon ? primaryPemohon.nama : null,
      isPemohonBerbeda,
      unitBlok: trx.unit.blok,
      unitNomor: trx.unit.blok_nomor > 0 ? String(trx.unit.blok_nomor) : null,
      tipeUnitNama: trx.unit.tipe?.nama_tipe || null,
      metodeBayar: trx.metode_bayar,
      hargaDeal,
      hargaDealFormatted: formatCurrencyHelper(hargaDeal),
      tahapDetail: trx.tahap_detail,
      tahapMakro: MAKRO_OF[trx.tahap_detail] || trx.tahap_detail,
      rencanaAkadAt: toWibDay(trx.rencana_akad_at) || null,
      rencanaAkadAtFormatted: formatDateOnly(trx.rencana_akad_at),
      tglAkad: toWibDay(trx.tgl_akad) || null,
      tglAkadFormatted: formatDateOnly(trx.tgl_akad),
      rencanaBastAt: toWibDay(trx.rencana_bast_at) || null,
      rencanaBastAtFormatted: formatDateOnly(trx.rencana_bast_at),
      tglBast: toWibDay(trx.tgl_bast) || null,
      tglBastFormatted: formatDateOnly(trx.tgl_bast),
      picId: trx.pic_id,
      picNama: trx.pic.nama,
      closingAt: toWibDay(trx.closing_at) || null,
      closingAtFormatted: formatDateOnly(trx.closing_at),
      statusTransaksi,
      hasSp3k,
    };
  });

  const totalPages = Math.ceil(total / limit) || 1;

  const tahapOptions = [
    { value: "PEMBERKASAN", label: "Pemberkasan", macro: "PEMBERKASAN" },
    { value: "PROSES_BANK", label: "Proses Bank", macro: "PROSES_BANK" },
    { value: "PEMBAYARAN_BERTAHAP", label: "Pembayaran Bertahap", macro: "PEMBAYARAN" },
    { value: "PELUNASAN", label: "Pelunasan", macro: "PEMBAYARAN" },
    { value: "AKAD", label: "Akad / AJB", macro: "AKAD" },
    { value: "BAST", label: "BAST / Serah Terima", macro: "SERAH_TERIMA" },
    { value: "BATAL", label: "Batal", macro: "BATAL" },
  ];

  return {
    transactions,
    total,
    page,
    limit,
    totalPages,
    counts: {
      semua: countSemua,
      aktif: countAktif,
      selesai: countSelesai,
      batal: countBatal,
    },
    filterOptions: {
      pics: picUsers,
      tahapOptions,
      metodeOptions: ["KPR", "CASH", "CASH_BERTAHAP"],
      statusOptions: ["AKTIF", "SELESAI", "BATAL"],
    },
  };
}

/**
 * Fetch transaction detail with chronological journey and read-only financial data.
 */
export async function getDirectorTransactionDetail(
  trxId: number
): Promise<DirectorTransactionDetailData | null> {
  await enforceDirectorAccess();

  if (!Number.isSafeInteger(trxId) || trxId <= 0) {
    return null;
  }

  const trx = await prisma.transaksi.findUnique({
    where: { id: trxId },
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
          no_hp: true,
        },
      },
      pemohon_transaksi: {
        where: {
          status: "AKTIF",
        },
        orderBy: {
          urutan: "asc",
        },
      },
      pengajuan_kpr: {
        include: {
          bank: true,
        },
      },
      spr: {
        where: { status: "AKTIF" },
        take: 1,
      },
      pembayaran: {
        include: {
          penerima: {
            select: {
              id: true,
              nama: true,
            },
          },
        },
        orderBy: [{ tgl_bayar: "desc" }, { id: "desc" }],
      },
    },
  });

  if (!trx) {
    return null;
  }

  const journeyData = await buildTransactionJourney(trx.id);
  if (!journeyData) {
    return null;
  }

  const primaryPemohon =
    trx.pemohon_transaksi.find((p) => p.is_primary) ||
    trx.pemohon_transaksi[0] ||
    null;

  const isPemohonBerbeda =
    trx.metode_bayar === "KPR" &&
    !!primaryPemohon &&
    (primaryPemohon.customer_id !== trx.customer_id ||
      primaryPemohon.nama.trim().toLowerCase() !== trx.customer.nama_ktp.trim().toLowerCase() ||
      (Boolean(primaryPemohon.nik) && primaryPemohon.nik !== trx.customer.nik));

  const hargaDeal = Number(trx.harga_deal);
  const targetItj = Number(trx.target_itj);
  const targetDp = Number(trx.target_dp);

  const validPayments = trx.pembayaran.filter((p) => !p.is_void);
  const itjPaid = validPayments
    .filter((p) => p.jenis_pembayaran === "ITJ")
    .reduce((sum, p) => sum + Number(p.nominal), 0);
  const dpPaid = validPayments
    .filter((p) => p.jenis_pembayaran === "DP")
    .reduce((sum, p) => sum + Number(p.nominal), 0);
  const totalPaid = validPayments.reduce((sum, p) => sum + Number(p.nominal), 0);

  const sisaItj = Math.max(0, targetItj - itjPaid);
  const sisaDp = Math.max(0, targetDp - dpPaid);
  const sisaPelunasan = Math.max(0, hargaDeal - totalPaid);

  const payments: PlainPaymentItem[] = trx.pembayaran.map((p) => ({
    id: p.id,
    tanggal: p.tgl_bayar ? p.tgl_bayar.toISOString() : p.created_at.toISOString(),
    jenis: p.jenis_pembayaran,
    noKwitansi: p.no_kwitansi,
    nominal: Number(p.nominal),
    penerima: p.penerima?.nama || "Admin",
    catatan: p.catatan || "",
    isVoid: p.is_void,
    voidReason: p.void_reason || null,
  }));

  const activeSpr = trx.spr[0] || null;
  const activeSprNumber = activeSpr ? activeSpr.nomor_spr : null;
  const hasPembayaran = validPayments.length > 0;

  const statusTransaksi: "AKTIF" | "SELESAI" | "BATAL" =
    trx.tahap_detail === "BATAL"
      ? "BATAL"
      : trx.tahap_detail === "BAST"
      ? "SELESAI"
      : "AKTIF";

  return {
    transaksi: {
      id: trx.id,
      closingAt: toWibDay(trx.closing_at) || "",
      closingAtFormatted: formatDateOnly(trx.closing_at),
      tahapDetail: trx.tahap_detail,
      tahapMakro: MAKRO_OF[trx.tahap_detail] || trx.tahap_detail,
      metodeBayar: trx.metode_bayar,
      hargaDeal,
      hargaDealFormatted: formatCurrencyHelper(hargaDeal),
      targetItj,
      targetDp,
      tenorBulan: trx.tenor_bulan,
      jenisAkad: trx.jenis_akad,
      namaNotaris: trx.nama_notaris,
      rencanaAkadAt: toWibDay(trx.rencana_akad_at) || null,
      rencanaAkadAtFormatted: formatDateOnly(trx.rencana_akad_at),
      tglAkad: toWibDay(trx.tgl_akad) || null,
      tglAkadFormatted: formatDateOnly(trx.tgl_akad),
      rencanaBastAt: toWibDay(trx.rencana_bast_at) || null,
      rencanaBastAtFormatted: formatDateOnly(trx.rencana_bast_at),
      tglBast: toWibDay(trx.tgl_bast) || null,
      tglBastFormatted: formatDateOnly(trx.tgl_bast),
      lunasAt: toWibDay(trx.lunas_at) || null,
      catatanAdmin: trx.catatan_admin,
      customer: {
        id: trx.customer.id,
        nama_ktp: trx.customer.nama_ktp,
        nik: trx.customer.nik,
        tempat_lahir: trx.customer.tempat_lahir,
        tgl_lahir: trx.customer.tgl_lahir ? toWibDay(trx.customer.tgl_lahir) : null,
        alamat_ktp: trx.customer.alamat_ktp,
        no_hp: trx.customer.no_hp,
      },
      unit: {
        id: trx.unit.id,
        blok: trx.unit.blok,
        blok_prefix: trx.unit.blok_prefix,
        blok_nomor: trx.unit.blok_nomor,
        tipe: {
          nama_tipe: trx.unit.tipe.nama_tipe,
          kategori: trx.unit.tipe.kategori,
          luas_tanah: Number(trx.unit.tipe.luas_tanah),
          luas_bangunan: Number(trx.unit.tipe.luas_bangunan),
        },
      },
      pic: {
        id: trx.pic.id,
        nama: trx.pic.nama,
        no_hp: trx.pic.no_hp,
      },
      activeApplicant: primaryPemohon
        ? {
            id: primaryPemohon.id,
            nama: primaryPemohon.nama,
            nik: primaryPemohon.nik,
            isPrimary: primaryPemohon.is_primary,
            statusPernikahan: primaryPemohon.status_pernikahan,
            statusPekerjaan: primaryPemohon.status_pekerjaan,
          }
        : null,
      isPemohonBerbeda,
      activeSprNumber,
      hasPembayaran,
      statusTransaksi,
    },
    journeyData,
    financialSummary: {
      hargaDeal,
      targetItj,
      targetDp,
      sisaPelunasan,
      totalPaid,
      sisaItj,
      sisaDp,
      payments,
    },
  };
}
