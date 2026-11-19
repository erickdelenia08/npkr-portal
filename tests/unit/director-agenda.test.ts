import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockAuth, mockPrisma } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockPrisma: {
    transaksi: {
      findMany: vi.fn(),
    },
    user: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock("@/auth", () => ({
  auth: mockAuth,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { getDirectorAgendaData } from "@/actions/director.action";

describe("Director Agenda Akad & BAST (Phase 4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Access Control (RBAC)", () => {
    it("rejects unauthenticated caller", async () => {
      mockAuth.mockResolvedValue(null);

      await expect(getDirectorAgendaData("akad")).rejects.toThrow(
        /Tidak terautentikasi/i
      );
    });

    it("rejects non-DIRECTOR role (e.g. MARKETING, ADMIN, MANAGER)", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "1", role: "MARKETING" },
      });

      await expect(getDirectorAgendaData("akad")).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );

      mockAuth.mockResolvedValue({
        user: { id: "2", role: "ADMIN" },
      });

      await expect(getDirectorAgendaData("akad")).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );

      mockAuth.mockResolvedValue({
        user: { id: "3", role: "MANAGER" },
      });

      await expect(getDirectorAgendaData("bast")).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );
    });
  });

  describe("Agenda Query & Status Classification", () => {
    beforeEach(() => {
      mockAuth.mockResolvedValue({
        user: { id: "10", role: "DIRECTOR", name: "Direktur Utama" },
      });
      mockPrisma.user.findMany.mockResolvedValue([
        { id: 1, nama: "Marketing Alpha" },
      ]);
    });

    it("Agenda Akad: classifies Akan Datang, Terlambat, and Terlaksana accurately", async () => {
      mockPrisma.transaksi.findMany.mockResolvedValue([
        {
          id: 1,
          metode_bayar: "KPR",
          tahap_detail: "PROSES_BANK",
          nama_notaris: "Budi, S.H.",
          rencana_akad_at: new Date("2099-12-31T00:00:00.000Z"), // Future date -> Akan Datang
          tgl_akad: null,
          rencana_bast_at: null,
          tgl_bast: null,
          customer: { nama_ktp: "Pembeli Alpha" },
          unit: { blok: "A1", blok_nomor: 1, tipe: { nama_tipe: "36/72" } },
          pic: { id: 1, nama: "Marketing Alpha" },
          pemohon_transaksi: [{ nama: "Pemohon Berbeda" }], // Different applicant
        },
        {
          id: 2,
          metode_bayar: "CASH_KERAS",
          tahap_detail: "PELUNASAN",
          nama_notaris: null,
          rencana_akad_at: new Date("2026-01-01T00:00:00.000Z"), // Past date -> Terlambat
          tgl_akad: null,
          rencana_bast_at: null,
          tgl_bast: null,
          customer: { nama_ktp: "Pembeli Beta" },
          unit: { blok: "B2", blok_nomor: 2, tipe: { nama_tipe: "45/84" } },
          pic: { id: 1, nama: "Marketing Alpha" },
          pemohon_transaksi: [{ nama: "Pembeli Beta" }], // Same applicant
        },
        {
          id: 3,
          metode_bayar: "KPR",
          tahap_detail: "AKAD",
          nama_notaris: "Siti, S.H.",
          rencana_akad_at: new Date("2026-11-10T00:00:00.000Z"),
          tgl_akad: new Date("2026-11-12T00:00:00.000Z"), // Actual exists -> Terlaksana
          rencana_bast_at: null,
          tgl_bast: null,
          customer: { nama_ktp: "Pembeli Gamma" },
          unit: { blok: "C3", blok_nomor: 3, tipe: { nama_tipe: "36/72" } },
          pic: { id: 1, nama: "Marketing Alpha" },
          pemohon_transaksi: [],
        },
      ]);

      const result = await getDirectorAgendaData("akad");

      expect(result.items).toHaveLength(3);

      // Item 1: Akan Datang + Applicant differs
      expect(result.items[0]?.statusAgenda).toBe("AKAN_DATANG");
      expect(result.items[0]?.statusAgendaLabel).toBe("Akan Datang");
      expect(result.items[0]?.isPemohonBerbeda).toBe(true);
      expect(result.items[0]?.namaPemohon).toBe("Pemohon Berbeda");
      expect(result.items[0]?.lokasi).toBe("Notaris Budi, S.H.");

      // Item 2: Terlambat
      expect(result.items[1]?.statusAgenda).toBe("TERLAMBAT");
      expect(result.items[1]?.statusAgendaLabel).toBe("Terlambat");
      expect(result.items[1]?.isPemohonBerbeda).toBe(false);

      // Item 3: Terlaksana
      expect(result.items[2]?.statusAgenda).toBe("TERLAKSANA");
      expect(result.items[2]?.statusAgendaLabel).toBe("Terlaksana");

      // Counts
      expect(result.counts.upcoming).toBe(2); // Akan Datang + Terlambat
      expect(result.counts.terlaksana).toBe(1);
      expect(result.counts.semua).toBe(3);
    });

    it("Agenda BAST: queries BAST planned and actual dates", async () => {
      mockPrisma.transaksi.findMany.mockResolvedValue([
        {
          id: 10,
          metode_bayar: "KPR",
          tahap_detail: "BAST",
          nama_notaris: null,
          rencana_akad_at: null,
          tgl_akad: null,
          rencana_bast_at: new Date("2026-11-20T00:00:00.000Z"),
          tgl_bast: new Date("2026-11-20T00:00:00.000Z"),
          customer: { nama_ktp: "Pembeli BAST" },
          unit: { blok: "D1", blok_nomor: 5, tipe: { nama_tipe: "36/72" } },
          pic: { id: 1, nama: "Marketing Alpha" },
          pemohon_transaksi: [],
        },
      ]);

      const result = await getDirectorAgendaData("bast");

      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.statusAgenda).toBe("TERLAKSANA");
      expect(result.items[0]?.jenis).toBe("BAST");
      expect(result.items[0]?.lokasi).toBe("Unit Perumahan New Puri Kencana");
      expect(result.counts.terlaksana).toBe(1);
      expect(result.counts.upcoming).toBe(0);
    });
  });
});

