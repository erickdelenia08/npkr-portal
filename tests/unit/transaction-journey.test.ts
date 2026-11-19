// tests/unit/transaction-journey.test.ts

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  evaluateMilestone,
  buildTransactionJourney,
  computeCalendarDays,
  formatDurationLabel,
} from "@/lib/journey/journey-service";
import { getTransactionJourney } from "@/actions/journey.action";
import { parseDateOnlyUTC } from "@/lib/date/wib";

const { mockPrisma, mockAuth } = vi.hoisted(() => {
  const prismaObj = {
    transaksi: {
      findUnique: vi.fn(),
    },
  };

  const authFn = vi.fn().mockResolvedValue({
    user: {
      id: "99",
      role: "MANAGER",
      nama: "Manager User",
    },
  });

  return { mockPrisma: prismaObj, mockAuth: authFn };
});

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

describe("Manager Transaction Journey Unit Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({
      user: {
        id: "99",
        role: "MANAGER",
        nama: "Manager User",
      },
    });
  });

  // =========================================================================
  // 1. ATURAN TANGGAL RENCANA DAN AKTUAL (AKAD & BAST)
  // =========================================================================
  describe("Milestone Evaluation Rules (Planned vs Actual)", () => {
    it("1.1 Belum dijadwalkan jika rencana null dan aktual null", () => {
      const res = evaluateMilestone(null, null, "Akad / AJB");
      expect(res.state).toBe("BELUM_DIJADWALKAN");
      expect(res.displayTitle).toBe("Akad / AJB — Belum dijadwalkan");
      expect(res.badgeText).toBe("Belum Dijadwalkan");
      expect(res.badgeVariant).toBe("neutral");
      expect(res.rencanaDate).toBeNull();
      expect(res.actualDate).toBeNull();
    });

    it("1.2 Dijadwalkan jika rencana ada di masa depan dan aktual null", () => {
      const futureDate = new Date("2099-12-31T00:00:00.000Z");
      const res = evaluateMilestone(futureDate, null, "Akad / AJB");
      expect(res.state).toBe("DIJADWALKAN");
      expect(res.displayTitle).toContain("Dijadwalkan");
      expect(res.badgeText).toBe("Dijadwalkan");
      expect(res.badgeVariant).toBe("info");
      expect(res.actualDate).toBeNull();
    });

    it("1.3 Jadwal terlewat jika rencana sudah lewat tetapi aktual masih null", () => {
      const pastDate = new Date("2020-01-15T00:00:00.000Z");
      const res = evaluateMilestone(pastDate, null, "Serah Terima (BAST)");
      expect(res.state).toBe("TERLEWAT");
      expect(res.displayTitle).toContain("Jadwal terlewat, rencana");
      expect(res.badgeText).toBe("Jadwal Terlewat");
      expect(res.badgeVariant).toBe("warning");
      expect(res.actualDate).toBeNull();
    });

    it("1.4 Terlaksana jika aktual ada (dengan rencana pendamping)", () => {
      const planned = new Date("2026-11-20T00:00:00.000Z");
      const actual = new Date("2026-11-22T00:00:00.000Z");
      const res = evaluateMilestone(planned, actual, "Akad / AJB");
      expect(res.state).toBe("TERLAKSANA");
      expect(res.displayTitle).toContain("Terlaksana");
      expect(res.displayTitle).toContain("(rencana:");
      expect(res.badgeText).toBe("Terlaksana");
      expect(res.badgeVariant).toBe("success");
      expect(res.actualDate).toBe("2026-11-22");
      expect(res.rencanaDate).toBe("2026-11-20");
    });

    it("1.5 Terlaksana jika aktual ada tanpa rencana sebelumnya", () => {
      const actual = new Date("2026-11-22T00:00:00.000Z");
      const res = evaluateMilestone(null, actual, "Serah Terima (BAST)");
      expect(res.state).toBe("TERLAKSANA");
      expect(res.displayTitle).toContain("Terlaksana");
      expect(res.displayTitle).not.toContain("rencana");
      expect(res.badgeText).toBe("Terlaksana");
      expect(res.badgeVariant).toBe("success");
    });
  });

  // =========================================================================
  // 2. BUILD TRANSACTION JOURNEY (DOMAIN INTEGRATION & DEDUPLICATION)
  // =========================================================================
  describe("buildTransactionJourney", () => {
    const mockFullTransaksi = {
      id: 10,
      itj_id: 101,
      metode_bayar: "KPR",
      harga_deal: "500000000",
      target_itj: "10000000",
      target_dp: "50000000",
      tahap_detail: "PROSES_BANK",
      closing_at: new Date("2026-11-01T00:00:00.000Z"),
      created_at: new Date("2026-11-01T08:00:00.000Z"),
      updated_at: new Date("2026-11-10T10:00:00.000Z"),
      rencana_akad_at: new Date("2026-11-25T00:00:00.000Z"),
      tgl_akad: null,
      nama_notaris: "Notaris Ahmad, SH",
      jenis_akad: "AJB",
      rencana_bast_at: new Date("2026-12-15T00:00:00.000Z"),
      tgl_bast: null,
      cancelled_at: null,
      alasan_batal: null,
      customer: {
        id: 1,
        nama_ktp: "Budi Santoso",
        nik: "3515012345678901",
      },
      unit: {
        id: 5,
        blok: "A-01",
        tipe: {
          id: 2,
          nama_tipe: "Tipe 36/72",
        },
      },
      pic: {
        id: 20,
        nama: "Siti Marketing",
        role: "MARKETING",
      },
      itj: {
        id: 101,
        nominal: "10000000",
        diajukan_at: new Date("2026-11-01T08:00:00.000Z"),
        created_at: new Date("2026-11-01T08:00:00.000Z"),
        closer: {
          id: 20,
          nama: "Siti Marketing",
          role: "MARKETING",
        },
        lead: {
          id: 50,
          nama: "Budi Santoso",
          no_hp: "08123456789",
          sumber: "INSTAGRAM",
          minat_tipe: "Tipe 36",
          created_at: new Date("2026-10-15T09:00:00.000Z"),
          survei_jadwal_at: new Date("2026-10-20T10:00:00.000Z"),
          survei_selesai_at: new Date("2026-10-20T14:00:00.000Z"),
          lost_at: null,
          lost_reason: null,
          marketing: {
            id: 20,
            nama: "Siti Marketing",
            role: "MARKETING",
          },
          aktivitas: [
            {
              id: 1,
              jenis: "WHATSAPP",
              hasil: "TERTARIK",
              catatan: "Konsumen tertarik brosur tipe 36",
              tgl_follow_up: new Date("2026-10-18T00:00:00.000Z"),
              created_at: new Date("2026-10-16T10:00:00.000Z"),
              user: {
                id: 20,
                nama: "Siti Marketing",
                role: "MARKETING",
              },
            },
          ],
        },
      },
      logs: [
        {
          id: 1,
          detail_sebelum: "PEMBERKASAN",
          detail_sesudah: "PROSES_BANK",
          catatan: "Berkas lengkap siap diajukan ke bank",
          created_at: new Date("2026-11-05T11:00:00.000Z"),
          actor: {
            id: 2,
            nama: "Admin Operasional",
            role: "ADMIN",
          },
        },
      ],
      riwayat_pembeli: [],
      pemohon_transaksi: [
        {
          id: 101,
          nama: "Budi Santoso",
          nik: "3515012345678901",
          is_primary: true,
          status: "AKTIF",
          status_pernikahan: "MENIKAH",
          status_pekerjaan: "TETAP",
          created_at: new Date("2026-11-01T08:30:00.000Z"),
          created_by: {
            id: 20,
            nama: "Siti Marketing",
            role: "MARKETING",
          },
        },
      ],
      riwayat_pemohon: [],
      pengajuan_kpr: [
        {
          id: 201,
          nomor_pengajuan: 1,
          status: "SP3K",
          tanggal_ajukan: new Date("2026-11-05T13:00:00.000Z"),
          tanggal_keputusan: new Date("2026-11-12T15:00:00.000Z"),
          alasan_penolakan: null,
          catatan: "Disetujui plafon 400jt",
          bank: {
            id: 1,
            nama: "Bank BTN",
            kode: "BTN",
          },
          pemohon_transaksi: {
            id: 101,
            nama: "Budi Santoso",
          },
          logs: [
            {
              id: 11,
              status_sebelum: null,
              status_sesudah: "DIAJUKAN",
              catatan: "Pengajuan berkas awal",
              created_at: new Date("2026-11-05T13:00:00.000Z"),
              actor: { id: 2, nama: "Admin Operasional", role: "ADMIN" },
            },
            {
              id: 12,
              status_sebelum: "DIAJUKAN",
              status_sesudah: "OTS",
              catatan: "Peninjauan agunan dan usaha",
              created_at: new Date("2026-11-08T09:00:00.000Z"),
              actor: { id: 2, nama: "Admin Operasional", role: "ADMIN" },
            },
            {
              id: 13,
              status_sebelum: "OTS",
              status_sesudah: "SP3K",
              catatan: "SP3K terbit 400jt",
              created_at: new Date("2026-11-12T15:00:00.000Z"),
              actor: { id: 2, nama: "Admin Operasional", role: "ADMIN" },
            },
          ],
        },
      ],
      pembayaran: [
        {
          id: 501,
          no_kwitansi: "KW-202611-001",
          jenis_pembayaran: "ITJ",
          cara_bayar: "TRANSFER",
          nominal: "10000000",
          tgl_bayar: new Date("2026-11-01T00:00:00.000Z"),
          is_void: false,
          void_at: null,
          void_reason: null,
          catatan: "Pembayaran ITJ lunas",
          created_at: new Date("2026-11-01T08:05:00.000Z"),
          updated_at: new Date("2026-11-01T08:05:00.000Z"),
          penerima: { id: 2, nama: "Admin Operasional", role: "ADMIN" },
          voider: null,
        },
      ],
      checklist_bast: [],
      activity_logs: [],
    };

    it("2.1 Menggabungkan event Lead dan Transaksi secara kronologis dan tidak ada duplikasi ITJ", async () => {
      mockPrisma.transaksi.findUnique.mockResolvedValue(mockFullTransaksi);

      const journey = await buildTransactionJourney(10);
      expect(journey).not.toBeNull();
      if (!journey) return;

      // Harus ada fase Lead dan Transaksi
      expect(journey.lead).not.toBeNull();
      expect(journey.lead?.id).toBe(50);
      expect(journey.transaksi.id).toBe(10);

      // Cek jumlah event
      expect(journey.events.length).toBeGreaterThan(5);

      // Event pertama harus Lead Didaftarkan (paling awal: 15 Okt 2026)
      const firstEvent = journey.events[0];
      expect(firstEvent.category).toBe("LEAD_ORIGIN");
      expect(firstEvent.phase).toBe("LEAD");
      expect(firstEvent.title).toBe("Lead Didaftarkan");

      // Cek ITJ Closing hanya muncul TEPAT SATU KALI (Deduplikasi ITJ)
      const itjEvents = journey.events.filter((e) => e.category === "ITJ_CLOSING");
      expect(itjEvents.length).toBe(1);
      expect(itjEvents[0].title).toBe("Closing ITJ & Pembentukan Transaksi");

      // Cek urutan kronologis terjaga
      for (let i = 0; i < journey.events.length - 1; i++) {
        const t1 = new Date(journey.events[i].timestamp).getTime();
        const t2 = new Date(journey.events[i + 1].timestamp).getTime();
        expect(t1).toBeLessThanOrEqual(t2);
      }
    });

    it("2.2 Menangani Lead tanpa aktivitas historis dengan aman", async () => {
      const mockTrxNoLeadActivity = {
        ...mockFullTransaksi,
        itj: {
          ...mockFullTransaksi.itj,
          lead: {
            id: 51,
            nama: "Walk In Buyer",
            no_hp: "0899999999",
            sumber: "WALK_IN",
            minat_tipe: null,
            created_at: new Date("2026-11-01T07:50:00.000Z"),
            survei_jadwal_at: null,
            survei_selesai_at: null,
            lost_at: null,
            lost_reason: null,
            marketing: null,
            aktivitas: [],
          },
        },
      };

      mockPrisma.transaksi.findUnique.mockResolvedValue(mockTrxNoLeadActivity);

      const journey = await buildTransactionJourney(10);
      expect(journey).not.toBeNull();
      if (!journey) return;

      // Event lead hanya ada 1 (LEAD_ORIGIN)
      const leadEvents = journey.events.filter((e) => e.phase === "LEAD");
      expect(leadEvents.length).toBe(1);
      expect(leadEvents[0].category).toBe("LEAD_ORIGIN");
      expect(journey.stats.leadEventsCount).toBe(1);
    });

    it("2.3 Split Bank: Menampilkan riwayat multi-bank terpisah dan tidak tertukar", async () => {
      const mockSplitBank = {
        ...mockFullTransaksi,
        pengajuan_kpr: [
          {
            id: 201,
            nomor_pengajuan: 1,
            status: "SP3K",
            tanggal_ajukan: new Date("2026-11-05T13:00:00.000Z"),
            tanggal_keputusan: new Date("2026-11-12T15:00:00.000Z"),
            alasan_penolakan: null,
            catatan: null,
            bank: { id: 1, nama: "Bank BTN", kode: "BTN" },
            pemohon_transaksi: { id: 101, nama: "Budi Santoso" },
            logs: [
              {
                id: 11,
                status_sebelum: null,
                status_sesudah: "DIAJUKAN",
                catatan: null,
                created_at: new Date("2026-11-05T13:00:00.000Z"),
                actor: { id: 2, nama: "Admin", role: "ADMIN" },
              },
              {
                id: 12,
                status_sebelum: "DIAJUKAN",
                status_sesudah: "SP3K",
                catatan: "SP3K BTN",
                created_at: new Date("2026-11-12T15:00:00.000Z"),
                actor: { id: 2, nama: "Admin", role: "ADMIN" },
              },
            ],
          },
          {
            id: 202,
            nomor_pengajuan: 2,
            status: "OTS",
            tanggal_ajukan: new Date("2026-11-06T10:00:00.000Z"),
            tanggal_keputusan: null,
            alasan_penolakan: null,
            catatan: null,
            bank: { id: 2, nama: "Bank BRI", kode: "BRI" },
            pemohon_transaksi: { id: 101, nama: "Budi Santoso" },
            logs: [
              {
                id: 21,
                status_sebelum: null,
                status_sesudah: "DIAJUKAN",
                catatan: null,
                created_at: new Date("2026-11-06T10:00:00.000Z"),
                actor: { id: 2, nama: "Admin", role: "ADMIN" },
              },
              {
                id: 22,
                status_sebelum: "DIAJUKAN",
                status_sesudah: "OTS",
                catatan: "OTS BRI",
                created_at: new Date("2026-11-10T14:00:00.000Z"),
                actor: { id: 2, nama: "Admin", role: "ADMIN" },
              },
            ],
          },
        ],
      };

      mockPrisma.transaksi.findUnique.mockResolvedValue(mockSplitBank);

      const journey = await buildTransactionJourney(10);
      expect(journey).not.toBeNull();
      if (!journey) return;

      const btnEvents = journey.events.filter(
        (e) => e.metadata?.bankKode === "BTN"
      );
      const briEvents = journey.events.filter(
        (e) => e.metadata?.bankKode === "BRI"
      );

      expect(btnEvents.length).toBe(2);
      expect(briEvents.length).toBe(2);

      expect(btnEvents.some((e) => e.title.includes("SP3K"))).toBe(true);
      expect(briEvents.some((e) => e.title.includes("OTS"))).toBe(true);
    });

    it("2.4 Ganti Pemohon per Bank: Riwayat tercatat jelas tanpa menghilangkan riwayat lama", async () => {
      const mockGantiPemohon = {
        ...mockFullTransaksi,
        riwayat_pemohon: [
          {
            id: 1,
            alasan: "Pemohon pertama BI Checking kurang baik di BTN",
            created_at: new Date("2026-11-09T10:00:00.000Z"),
            bank: { id: 1, nama: "Bank BTN" },
            pemohon_lama: { id: 101, nama: "Budi Santoso", nik: "3515012345678901" },
            pemohon_baru: { id: 102, nama: "Dewi Istri Budi", nik: "3515019876543210" },
            pengajuan_lama: { id: 201, nomor_pengajuan: 1, status: "DITOLAK" },
            pengajuan_baru: { id: 203, nomor_pengajuan: 3, status: "DIAJUKAN" },
            actor: { id: 2, nama: "Admin Operasional", role: "ADMIN" },
          },
        ],
      };

      mockPrisma.transaksi.findUnique.mockResolvedValue(mockGantiPemohon);

      const journey = await buildTransactionJourney(10);
      expect(journey).not.toBeNull();
      if (!journey) return;

      const replaceEvent = journey.events.find(
        (e) => e.id === "pemohon-replace-1"
      );
      expect(replaceEvent).toBeDefined();
      expect(replaceEvent?.title).toContain("Penggantian Pemohon: Bank Bank BTN");
      expect(replaceEvent?.description).toContain("Budi Santoso");
      expect(replaceEvent?.description).toContain("Dewi Istri Budi");
      expect(replaceEvent?.badge?.label).toBe("Ganti Pemohon");
    });

    it("2.5 Pembatalan Transaksi tercatat di kategori CANCELLATION", async () => {
      const mockBatalTrx = {
        ...mockFullTransaksi,
        tahap_detail: "BATAL",
        cancelled_at: new Date("2026-11-14T11:00:00.000Z"),
        alasan_batal: "Konsumen pindah tugas luar kota",
        logs: [
          ...mockFullTransaksi.logs,
          {
            id: 99,
            detail_sebelum: "PROSES_BANK",
            detail_sesudah: "BATAL",
            catatan: "Dibatalkan atas permintaan konsumen",
            created_at: new Date("2026-11-14T11:00:00.000Z"),
            actor: { id: 2, nama: "Admin Operasional", role: "ADMIN" },
          },
        ],
      };

      mockPrisma.transaksi.findUnique.mockResolvedValue(mockBatalTrx);

      const journey = await buildTransactionJourney(10);
      expect(journey).not.toBeNull();
      if (!journey) return;

      const cancelEvents = journey.events.filter(
        (e) => e.category === "CANCELLATION"
      );
      expect(cancelEvents.length).toBeGreaterThanOrEqual(1);
      expect(cancelEvents[0].title).toBe("Transaksi Dibatalkan");
    });

    it("2.6 Transaksi CASH: Tidak memiliki event proses KPR yang tidak relevan", async () => {
      const mockCashTrx = {
        ...mockFullTransaksi,
        metode_bayar: "CASH_KERAS",
        pengajuan_kpr: [
          // Bahkan jika ada sisa data pengajuan_kpr di DB, untuk transaksi CASH tidak boleh diekspos
          {
            id: 999,
            nomor_pengajuan: 1,
            status: "DIAJUKAN",
            tanggal_ajukan: new Date("2026-11-05T13:00:00.000Z"),
            bank: { id: 1, nama: "Bank BTN", kode: "BTN" },
            pemohon_transaksi: { id: 101, nama: "Budi Santoso" },
            logs: [],
          },
        ],
      };

      mockPrisma.transaksi.findUnique.mockResolvedValue(mockCashTrx);

      const journey = await buildTransactionJourney(10);
      expect(journey).not.toBeNull();
      if (!journey) return;

      const kprEvents = journey.events.filter(
        (e) => e.category === "BANK_SUBMISSION" || e.category === "BANK_STAGE"
      );
      expect(kprEvents.length).toBe(0);
      expect(journey.stats.bankSubmissionsCount).toBe(0);
    });

    it("2.7 Filter Aktivitas Transaksi: Catatan operasional transaksi di tabel Aktivitas tidak boleh bocor ke fase Lead", async () => {
      const mockTrxWithLeakedAktivitas = {
        ...mockFullTransaksi,
        itj: {
          ...mockFullTransaksi.itj,
          lead: {
            ...mockFullTransaksi.itj.lead,
            aktivitas: [
              // Follow-up asli sebelum closing (HARUS MASUK)
              {
                id: 1,
                jenis: "WHATSAPP",
                hasil: "TERTARIK",
                catatan: "Follow up brosur perumahan",
                tgl_follow_up: null,
                created_at: new Date("2026-10-16T10:00:00.000Z"),
                user: { id: 20, nama: "Siti Marketing", role: "MARKETING" },
              },
              // Log ITJ di Aktivitas (TIDAK BOLEH MASUK - mencegah duplikasi ITJ)
              {
                id: 2,
                jenis: "LAINNYA",
                hasil: "TERTARIK",
                catatan: "[TRANSAKSI ITJ BERHASIL] Blok A-01 berhasil dibooking",
                tgl_follow_up: null,
                created_at: new Date("2026-11-01T08:00:00.000Z"),
                user: { id: 20, nama: "Siti Marketing", role: "MARKETING" },
              },
              // Log status transaksi di Aktivitas (TIDAK BOLEH MASUK ke fase LEAD)
              {
                id: 3,
                jenis: "LAINNYA",
                hasil: "TERTARIK",
                catatan: "[STATUS TRANSAKSI] PROSES_BANK (Proses Berkas)",
                tgl_follow_up: null,
                created_at: new Date("2026-11-05T11:00:00.000Z"),
                user: { id: 2, nama: "Admin", role: "ADMIN" },
              },
              // Log profil pemohon di Aktivitas (TIDAK BOLEH MASUK ke fase LEAD)
              {
                id: 4,
                jenis: "LAINNYA",
                hasil: "TERTARIK",
                catatan: "[PROFIL PEMBERKASAN PEMOHON] Budi Santoso",
                tgl_follow_up: null,
                created_at: new Date("2026-11-02T10:00:00.000Z"),
                user: { id: 2, nama: "Admin", role: "ADMIN" },
              },
              // Log handover transaksi di Aktivitas (TIDAK BOLEH MASUK ke fase LEAD)
              {
                id: 5,
                jenis: "LAINNYA",
                hasil: "TERTARIK",
                catatan: "[HANDOVER PIC TRANSAKSI] Tanggung jawab unit A-01 dialihkan",
                tgl_follow_up: null,
                created_at: new Date("2026-11-03T10:00:00.000Z"),
                user: { id: 2, nama: "Admin", role: "ADMIN" },
              },
            ],
          },
        },
      };

      mockPrisma.transaksi.findUnique.mockResolvedValue(mockTrxWithLeakedAktivitas);

      const journey = await buildTransactionJourney(10);
      expect(journey).not.toBeNull();
      if (!journey) return;

      // Hanya 1 follow up asli yang boleh masuk ke fase LEAD
      const leadFollowUps = journey.events.filter(
        (e) => e.phase === "LEAD" && e.category === "FOLLOW_UP"
      );
      expect(leadFollowUps.length).toBe(1);
      expect(leadFollowUps[0].id).toBe("lead-act-1");
      expect(leadFollowUps[0].description).toContain("Follow up brosur perumahan");

      // Pastikan tidak ada event fase LEAD yang memiliki catatan operasional transaksi
      const leadPhaseEvents = journey.events.filter((e) => e.phase === "LEAD");
      for (const e of leadPhaseEvents) {
        expect(e.description).not.toContain("[STATUS TRANSAKSI]");
        expect(e.description).not.toContain("[PROFIL PEMBERKASAN");
        expect(e.description).not.toContain("[HANDOVER PIC TRANSAKSI]");
        expect(e.description).not.toContain("[TRANSAKSI ITJ BERHASIL]");
      }
    });

    it("2.8 Klasifikasi Fase Ketat: Semua event transaksi strictly berfase TRANSAKSI dan event lead strictly berfase LEAD", async () => {
      mockPrisma.transaksi.findUnique.mockResolvedValue(mockFullTransaksi);

      const journey = await buildTransactionJourney(10);
      expect(journey).not.toBeNull();
      if (!journey) return;

      for (const event of journey.events) {
        if (
          event.category === "LEAD_ORIGIN" ||
          event.category === "FOLLOW_UP" ||
          event.category === "SURVEY"
        ) {
          expect(event.phase).toBe("LEAD");
        } else if (
          event.category === "ITJ_CLOSING" ||
          event.category === "PAYMENT" ||
          event.category === "BANK_SUBMISSION" ||
          event.category === "BANK_STAGE" ||
          event.category === "PEMOHON" ||
          event.category === "BUYER_CHANGE" ||
          event.category === "AKAD" ||
          event.category === "BAST" ||
          event.category === "CANCELLATION"
        ) {
          expect(event.phase).toBe("TRANSAKSI");
        }
      }
    });

    it("2.9 ITJ Boundary: Aktivitas dengan timestamp sama persis dengan ITJ tetap masuk ke fase Lead dan diurutkan sebelum ITJ", async () => {
      const itjExactTimestamp = new Date("2026-11-01T08:00:00.000Z");
      const mockTrxBoundary = {
        ...mockFullTransaksi,
        itj: {
          ...mockFullTransaksi.itj,
          diajukan_at: itjExactTimestamp,
          created_at: itjExactTimestamp,
          lead: {
            ...mockFullTransaksi.itj.lead,
            aktivitas: [
              // Follow-up bertatap muka sesaat sebelum tanda tangan ITJ (timestamp sama persis)
              {
                id: 99,
                jenis: "BERTEMU",
                hasil: "TERTARIK",
                catatan: "Pertemuan final negosiasi harga dan booking unit",
                tgl_follow_up: null,
                created_at: itjExactTimestamp,
                user: { id: 20, nama: "Siti Marketing", role: "MARKETING" },
              },
            ],
          },
        },
      };

      mockPrisma.transaksi.findUnique.mockResolvedValue(mockTrxBoundary);

      const journey = await buildTransactionJourney(10);
      expect(journey).not.toBeNull();
      if (!journey) return;

      const followUpEvent = journey.events.find((e) => e.id === "lead-act-99");
      const itjEvent = journey.events.find((e) => e.category === "ITJ_CLOSING");

      expect(followUpEvent).toBeDefined();
      expect(followUpEvent?.phase).toBe("LEAD");
      expect(followUpEvent?.category).toBe("FOLLOW_UP");

      expect(itjEvent).toBeDefined();
      expect(itjEvent?.phase).toBe("TRANSAKSI");

      // Pastikan urutan: follow up bertatap muka muncul SEBELUM closing ITJ
      const followUpIdx = journey.events.findIndex((e) => e.id === "lead-act-99");
      const itjIdx = journey.events.findIndex((e) => e.category === "ITJ_CLOSING");
      expect(followUpIdx).toBeLessThan(itjIdx);
    });

    it("2.10 Lead Handover: Tercatat di fase Lead dan terisolasi per relasi lead transaksi", async () => {
      const mockTrxLeadHandover = {
        ...mockFullTransaksi,
        itj: {
          ...mockFullTransaksi.itj,
          lead: {
            ...mockFullTransaksi.itj.lead,
            activity_logs: [
              {
                id: 777,
                action: "LEAD_HANDOVER",
                summary: "Tanggung jawab prospek dialihkan dari Budi ke Siti Marketing",
                created_at: new Date("2026-10-18T10:00:00.000Z"),
                actor: { id: 1, nama: "Admin", role: "ADMIN" },
              },
            ],
          },
        },
      };

      mockPrisma.transaksi.findUnique.mockResolvedValue(mockTrxLeadHandover);

      const journey = await buildTransactionJourney(10);
      expect(journey).not.toBeNull();
      if (!journey) return;

      const leadHandoverEvent = journey.events.find(
        (e) => e.id === "lead-handover-777"
      );
      expect(leadHandoverEvent).toBeDefined();
      expect(leadHandoverEvent?.phase).toBe("LEAD");
      expect(leadHandoverEvent?.category).toBe("HANDOVER");
      expect(leadHandoverEvent?.title).toBe("Oper PIC Lead");
      expect(leadHandoverEvent?.description).toContain("Tanggung jawab prospek dialihkan");
    });
  });

  // =========================================================================
  // 3. SERVER ACTION RBAC ACCESS & SECURITY
  // =========================================================================
  describe("getTransactionJourney Server Action", () => {
    it("3.1 Menolak akses selain MANAGER dan ADMIN (misal MARKETING)", async () => {
      mockAuth.mockResolvedValueOnce({
        user: {
          id: "20",
          role: "MARKETING",
          nama: "Marketing User",
        },
      });

      const res = await getTransactionJourney(10);
      expect(res.success).toBe(false);
      expect(res.error).toContain("Akses ditolak");
    });

    it("3.2 Mengizinkan akses untuk MANAGER", async () => {
      mockAuth.mockResolvedValueOnce({
        user: {
          id: "5",
          role: "MANAGER",
          nama: "Manager User",
        },
      });

      mockPrisma.transaksi.findUnique.mockResolvedValueOnce(null);

      const res = await getTransactionJourney(10);
      // Gagal karena transaksi tidak ditemukan di DB, tapi TIDAK DITOLAK karena role!
      expect(res.success).toBe(false);
      expect(res.error).toBe("Transaksi tidak ditemukan.");
    });

    it("3.3 Menolak ID transaksi tidak valid", async () => {
      mockAuth.mockResolvedValueOnce({
        user: {
          id: "5",
          role: "MANAGER",
          nama: "Manager User",
        },
      });

      const res = await getTransactionJourney(-1);
      expect(res.success).toBe(false);
      expect(res.error).toBe("ID Transaksi tidak valid.");
    });
  });

  // =========================================================================
  // 4. MACRO STAGES & CALENDAR DURATION RULES
  // =========================================================================
  describe("Macro Stages & Calendar Duration Rules (Unified Data Contract)", () => {
    it("4.1 computeCalendarDays & formatDurationLabel helpers", () => {
      expect(computeCalendarDays(null, null)).toBeNull();
      expect(computeCalendarDays("2026-11-01", null)).toBeNull();
      expect(computeCalendarDays("2026-11-01", "2026-11-15")).toBe(14);
      expect(computeCalendarDays("2026-11-05", "2026-11-05")).toBe(0);
      expect(computeCalendarDays(new Date("2026-11-01T00:00:00.000Z"), new Date("2026-11-10T00:00:00.000Z"))).toBe(9);

      expect(formatDurationLabel(null)).toBe("-");
      expect(formatDurationLabel(0)).toBe("Hari yang sama (0 hari)");
      expect(formatDurationLabel(5)).toBe("5 hari");
    });

    it("4.2 Transaksi KPR menghasilkan 6 tahap makro dan kartu cabang bank", async () => {
      const mockTrxKpr = {
        id: 50,
        itj_id: 1,
        unit_id: 1,
        customer_id: 1,
        pic_id: 10,
        metode_bayar: "KPR",
        harga_deal: 500000000,
        target_itj: 10000000,
        target_dp: 50000000,
        tahap_detail: "PROSES_BANK",
        closing_at: new Date("2026-10-15T00:00:00.000Z"),
        rencana_akad_at: new Date("2026-12-01T00:00:00.000Z"),
        tgl_akad: null,
        rencana_bast_at: null,
        tgl_bast: null,
        lunas_at: null,
        cancelled_at: null,
        created_at: new Date("2026-10-15T00:00:00.000Z"),
        updated_at: new Date("2026-10-25T00:00:00.000Z"),
        customer: { id: 1, nama_ktp: "Budi Santoso", nik: "3515000000000001" },
        unit: { id: 1, blok: "A-01", tipe: { nama_tipe: "Tipe 36" } },
        pic: { id: 10, nama: "PIC Admin", role: "ADMIN" },
        itj: {
          id: 1,
          lead_id: 100,
          closer: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          lead: {
            id: 100,
            nama: "Budi Santoso",
            no_hp: "081234567890",
            sumber: "INSTAGRAM",
            minat_tipe: "Tipe 36",
            created_at: new Date("2026-10-01T00:00:00.000Z"),
            marketing: { id: 5, nama: "Marketing User", role: "MARKETING" },
            aktivitas: [],
            activity_logs: [],
          },
        },
        logs: [
          {
            id: 1,
            detail_sebelum: null,
            detail_sesudah: "PEMBERKASAN",
            created_at: new Date("2026-10-15T00:00:00.000Z"),
            actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
          {
            id: 2,
            detail_sebelum: "PEMBERKASAN",
            detail_sesudah: "PROSES_BANK",
            created_at: new Date("2026-10-20T00:00:00.000Z"),
            actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
        ],
        dokumen: [],
        riwayat_pembeli: [],
        pemohon_transaksi: [
          {
            id: 1,
            nama: "Budi Santoso",
            nik: "3515000000000001",
            is_primary: true,
            status_pernikahan: "MENIKAH",
            status_pekerjaan: "KARYAWAN",
            urutan: 1,
            created_at: new Date("2026-10-15T00:00:00.000Z"),
            created_by: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
        ],
        riwayat_pemohon: [],
        pengajuan_kpr: [
          {
            id: 501,
            nomor_pengajuan: 1,
            status: "PROSES_ANALISA",
            tanggal_ajukan: new Date("2026-10-20T10:00:00.000Z"),
            tanggal_keputusan: null,
            bank: { id: 1, nama: "Bank BTN", kode: "BTN" },
            pemohon_transaksi: { id: 1, nama: "Budi Santoso", nik: "3515000000000001", is_primary: true },
            logs: [
              {
                id: 1,
                status_sebelum: null,
                status_sesudah: "DIAJUKAN",
                catatan: "Pengajuan diajukan ke BTN",
                created_at: new Date("2026-10-20T10:00:00.000Z"),
                actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
              },
              {
                id: 2,
                status_sebelum: "DIAJUKAN",
                status_sesudah: "PROSES_ANALISA",
                catatan: "Dokumen masuk analis BTN",
                created_at: new Date("2026-10-22T14:00:00.000Z"),
                actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
              },
            ],
          },
        ],
        pembayaran: [
          {
            id: 1,
            jenis_pembayaran: "ITJ",
            cara_bayar: "TRANSFER",
            no_kwitansi: "KW-ITJ-01",
            nominal: 10000000,
            tgl_bayar: new Date("2026-10-15T00:00:00.000Z"),
            created_at: new Date("2026-10-15T00:00:00.000Z"),
            updated_at: new Date("2026-10-15T00:00:00.000Z"),
            is_void: false,
            penerima: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
        ],
        activity_logs: [],
      };

      mockPrisma.transaksi.findUnique.mockResolvedValueOnce(mockTrxKpr);

      const journey = await buildTransactionJourney(50);
      expect(journey).not.toBeNull();
      if (!journey) return;

      // 6 stages expected for KPR
      expect(journey.macroStages.length).toBe(6);
      const stageKeys = journey.macroStages.map((s) => s.key);
      expect(stageKeys).toEqual([
        "LEAD_FOLLOWUP",
        "PEMBERKASAN",
        "PROSES_BANK",
        "PEMBAYARAN",
        "AKAD",
        "BAST",
      ]);

      // Stage LEAD_FOLLOWUP
      const leadStage = journey.macroStages.find((s) => s.key === "LEAD_FOLLOWUP")!;
      expect(leadStage.status).toBe("COMPLETED");
      expect(leadStage.durationDays).toBe(14); // 2026-10-01 to 2026-10-15 = 14 days
      expect(leadStage.durationLabel).toBe("14 hari");

      // Stage PEMBERKASAN
      const pemberkasanStage = journey.macroStages.find((s) => s.key === "PEMBERKASAN")!;
      expect(pemberkasanStage.status).toBe("COMPLETED");
      expect(pemberkasanStage.startDate).toBe("2026-10-15");
      expect(pemberkasanStage.endDate).toBe("2026-10-20");
      expect(pemberkasanStage.durationDays).toBe(5);

      // Stage PROSES_BANK
      const bankStage = journey.macroStages.find((s) => s.key === "PROSES_BANK")!;
      expect(bankStage.status).toBe("IN_PROGRESS");
      expect(bankStage.isActive).toBe(true);
      expect(bankStage.bankBranches?.length).toBe(1);
      expect(bankStage.bankBranches![0].bankName).toBe("Bank BTN");
      expect(bankStage.bankBranches![0].applicantName).toBe("Budi Santoso");
      expect(bankStage.bankBranches![0].status).toBe("PROSES_ANALISA");

      // Stage AKAD & BAST
      const akadStage = journey.macroStages.find((s) => s.key === "AKAD")!;
      expect(akadStage.status).toBe("IN_PROGRESS"); // rencana_akad_at is set

      const bastStage = journey.macroStages.find((s) => s.key === "BAST")!;
      expect(bastStage.status).toBe("NOT_STARTED");
      expect(bastStage.durationDays).toBeNull();
      expect(bastStage.durationLabel).toBe("-");

      // Duration Summary
      expect(journey.durationSummary.leadDays).toBe(14);
      expect(journey.durationSummary.leadDaysLabel).toBe("14 hari");
      expect(journey.durationSummary.activeMacroStage).toBe("PROSES_BANK");
      expect(journey.durationSummary.isCompleted).toBe(false);
      expect(journey.durationSummary.isCancelled).toBe(false);
    });

    it("4.3 Transaksi CASH_KERAS tidak menampilkan tahap PROSES_BANK sama sekali", async () => {
      const mockCashTrx = {
        id: 60,
        itj_id: 2,
        unit_id: 2,
        customer_id: 2,
        pic_id: 10,
        metode_bayar: "CASH_KERAS",
        harga_deal: 400000000,
        target_itj: 10000000,
        target_dp: 0,
        tahap_detail: "PELUNASAN",
        closing_at: new Date("2026-11-01T00:00:00.000Z"),
        rencana_akad_at: null,
        tgl_akad: null,
        rencana_bast_at: null,
        tgl_bast: null,
        lunas_at: null,
        cancelled_at: null,
        created_at: new Date("2026-11-01T00:00:00.000Z"),
        updated_at: new Date("2026-11-05T00:00:00.000Z"),
        customer: { id: 2, nama_ktp: "Siti Rahma", nik: "3515000000000002" },
        unit: { id: 2, blok: "B-02", tipe: { nama_tipe: "Tipe 45" } },
        pic: { id: 10, nama: "PIC Admin", role: "ADMIN" },
        itj: {
          id: 2,
          lead_id: 101,
          closer: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          lead: {
            id: 101,
            nama: "Siti Rahma",
            no_hp: "081299999999",
            sumber: "FACEBOOK",
            minat_tipe: "Tipe 45",
            created_at: new Date("2026-10-25T00:00:00.000Z"),
            marketing: { id: 5, nama: "Marketing User", role: "MARKETING" },
            aktivitas: [],
            activity_logs: [],
          },
        },
        logs: [
          {
            id: 10,
            detail_sebelum: null,
            detail_sesudah: "PEMBERKASAN",
            created_at: new Date("2026-11-01T00:00:00.000Z"),
            actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
          {
            id: 11,
            detail_sebelum: "PEMBERKASAN",
            detail_sesudah: "PELUNASAN",
            created_at: new Date("2026-11-03T00:00:00.000Z"),
            actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
        ],
        dokumen: [],
        riwayat_pembeli: [],
        pemohon_transaksi: [],
        riwayat_pemohon: [],
        pengajuan_kpr: [],
        pembayaran: [
          {
            id: 2,
            jenis_pembayaran: "ITJ",
            cara_bayar: "TRANSFER",
            no_kwitansi: "KW-ITJ-02",
            nominal: 10000000,
            tgl_bayar: new Date("2026-11-01T00:00:00.000Z"),
            created_at: new Date("2026-11-01T00:00:00.000Z"),
            updated_at: new Date("2026-11-01T00:00:00.000Z"),
            is_void: false,
            penerima: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
        ],
        activity_logs: [],
      };

      mockPrisma.transaksi.findUnique.mockResolvedValueOnce(mockCashTrx);

      const journey = await buildTransactionJourney(60);
      expect(journey).not.toBeNull();
      if (!journey) return;

      // 5 stages for CASH (PROSES_BANK is absent)
      expect(journey.macroStages.length).toBe(5);
      const stageKeys = journey.macroStages.map((s) => s.key);
      expect(stageKeys).toEqual([
        "LEAD_FOLLOWUP",
        "PEMBERKASAN",
        "PEMBAYARAN",
        "AKAD",
        "BAST",
      ]);
      expect(stageKeys).not.toContain("PROSES_BANK");

      const payStage = journey.macroStages.find((s) => s.key === "PEMBAYARAN")!;
      expect(payStage.status).toBe("IN_PROGRESS");
      expect(payStage.isActive).toBe(true);
    });

    it("4.4 Transaksi selesai (BAST) menghitung total durasi langsung dari ITJ ke BAST", async () => {
      const mockCompletedTrx = {
        id: 70,
        itj_id: 3,
        unit_id: 3,
        customer_id: 3,
        pic_id: 10,
        metode_bayar: "CASH_KERAS",
        harga_deal: 350000000,
        target_itj: 10000000,
        target_dp: 0,
        tahap_detail: "BAST",
        closing_at: new Date("2026-08-01T00:00:00.000Z"),
        rencana_akad_at: new Date("2026-08-20T00:00:00.000Z"),
        tgl_akad: new Date("2026-08-20T00:00:00.000Z"),
        rencana_bast_at: new Date("2026-09-01T00:00:00.000Z"),
        tgl_bast: new Date("2026-09-01T00:00:00.000Z"),
        lunas_at: new Date("2026-08-20T00:00:00.000Z"),
        cancelled_at: null,
        created_at: new Date("2026-08-01T00:00:00.000Z"),
        updated_at: new Date("2026-09-01T00:00:00.000Z"),
        customer: { id: 3, nama_ktp: "Agus Pratama", nik: "3515000000000003" },
        unit: { id: 3, blok: "C-03", tipe: { nama_tipe: "Tipe 36" } },
        pic: { id: 10, nama: "PIC Admin", role: "ADMIN" },
        itj: {
          id: 3,
          lead_id: 102,
          closer: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          lead: {
            id: 102,
            nama: "Agus Pratama",
            no_hp: "081277777777",
            sumber: "WALK_IN",
            minat_tipe: "Tipe 36",
            created_at: new Date("2026-07-20T00:00:00.000Z"),
            marketing: { id: 5, nama: "Marketing User", role: "MARKETING" },
            aktivitas: [],
            activity_logs: [],
          },
        },
        logs: [
          {
            id: 20,
            detail_sebelum: null,
            detail_sesudah: "PEMBERKASAN",
            created_at: new Date("2026-08-01T00:00:00.000Z"),
            actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
          {
            id: 21,
            detail_sebelum: "PEMBERKASAN",
            detail_sesudah: "AKAD",
            created_at: new Date("2026-08-20T00:00:00.000Z"),
            actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
          {
            id: 22,
            detail_sebelum: "AKAD",
            detail_sesudah: "BAST",
            created_at: new Date("2026-09-01T00:00:00.000Z"),
            actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
        ],
        dokumen: [],
        riwayat_pembeli: [],
        pemohon_transaksi: [],
        riwayat_pemohon: [],
        pengajuan_kpr: [],
        pembayaran: [
          {
            id: 3,
            jenis_pembayaran: "PELUNASAN",
            cara_bayar: "TRANSFER",
            no_kwitansi: "KW-LNS-01",
            nominal: 350000000,
            tgl_bayar: new Date("2026-08-20T00:00:00.000Z"),
            created_at: new Date("2026-08-20T00:00:00.000Z"),
            updated_at: new Date("2026-08-20T00:00:00.000Z"),
            is_void: false,
            penerima: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
        ],
        activity_logs: [],
      };

      mockPrisma.transaksi.findUnique.mockResolvedValueOnce(mockCompletedTrx);

      const journey = await buildTransactionJourney(70);
      expect(journey).not.toBeNull();
      if (!journey) return;

      expect(journey.durationSummary.isCompleted).toBe(true);
      expect(journey.durationSummary.isCancelled).toBe(false);
      // Total duration: 2026-08-01 (ITJ) to 2026-09-01 (BAST) = 31 days
      expect(journey.durationSummary.totalTransactionDays).toBe(31);
      expect(journey.durationSummary.totalTransactionDaysLabel).toBe("31 hari");

      // Lead duration: 2026-07-20 to 2026-08-01 = 12 days
      expect(journey.durationSummary.leadDays).toBe(12);
      expect(journey.durationSummary.leadDaysLabel).toBe("12 hari");

      // All stages completed
      const allCompleted = journey.macroStages.every((s) => s.status === "COMPLETED");
      expect(allCompleted).toBe(true);
      const noneActive = journey.macroStages.every((s) => !s.isActive);
      expect(noneActive).toBe(true);
    });

    it("4.5 Transaksi dibatalkan (BATAL) mencatat status CANCELLED pada durasi dan tahap yang terdampak", async () => {
      const mockCancelledTrx = {
        id: 80,
        itj_id: 4,
        unit_id: 4,
        customer_id: 4,
        pic_id: 10,
        metode_bayar: "KPR",
        harga_deal: 450000000,
        target_itj: 10000000,
        target_dp: 40000000,
        tahap_detail: "BATAL",
        closing_at: new Date("2026-09-01T00:00:00.000Z"),
        rencana_akad_at: null,
        tgl_akad: null,
        rencana_bast_at: null,
        tgl_bast: null,
        lunas_at: null,
        cancelled_at: new Date("2026-09-15T00:00:00.000Z"),
        created_at: new Date("2026-09-01T00:00:00.000Z"),
        updated_at: new Date("2026-09-15T00:00:00.000Z"),
        customer: { id: 4, nama_ktp: "Joko Anwar", nik: "3515000000000004" },
        unit: { id: 4, blok: "D-04", tipe: { nama_tipe: "Tipe 36" } },
        pic: { id: 10, nama: "PIC Admin", role: "ADMIN" },
        itj: {
          id: 4,
          lead_id: 103,
          closer: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          lead: {
            id: 103,
            nama: "Joko Anwar",
            no_hp: "081266666666",
            sumber: "INSTAGRAM",
            minat_tipe: "Tipe 36",
            created_at: new Date("2026-08-25T00:00:00.000Z"),
            marketing: { id: 5, nama: "Marketing User", role: "MARKETING" },
            aktivitas: [],
            activity_logs: [],
          },
        },
        logs: [
          {
            id: 30,
            detail_sebelum: null,
            detail_sesudah: "PEMBERKASAN",
            created_at: new Date("2026-09-01T00:00:00.000Z"),
            actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
          {
            id: 31,
            detail_sebelum: "PEMBERKASAN",
            detail_sesudah: "BATAL",
            created_at: new Date("2026-09-15T00:00:00.000Z"),
            actor: { id: 10, nama: "PIC Admin", role: "ADMIN" },
          },
        ],
        dokumen: [],
        riwayat_pembeli: [],
        pemohon_transaksi: [],
        riwayat_pemohon: [],
        pengajuan_kpr: [],
        pembayaran: [],
        activity_logs: [],
      };

      mockPrisma.transaksi.findUnique.mockResolvedValueOnce(mockCancelledTrx);

      const journey = await buildTransactionJourney(80);
      expect(journey).not.toBeNull();
      if (!journey) return;

      expect(journey.durationSummary.isCancelled).toBe(true);
      expect(journey.durationSummary.isCompleted).toBe(false);
      // Total duration up to cancelled_at: 2026-09-01 to 2026-09-15 = 14 days
      expect(journey.durationSummary.totalTransactionDays).toBe(14);
      expect(journey.durationSummary.totalTransactionDaysLabel).toBe("14 hari");

      // Pemberkasan stage was the one cancelled
      const pemberkasanStage = journey.macroStages.find((s) => s.key === "PEMBERKASAN")!;
      expect(pemberkasanStage.status).toBe("CANCELLED");
      expect(pemberkasanStage.durationDays).toBe(14);

      // PROSES_BANK was never reached
      const bankStage = journey.macroStages.find((s) => s.key === "PROSES_BANK")!;
      expect(bankStage.status).toBe("NOT_STARTED");
    });
  });
});

