import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockAuth, mockPrisma } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockPrisma: {
    lead: {
      findMany: vi.fn(),
    },
    pengajuanKPR: {
      findMany: vi.fn(),
    },
    transaksi: {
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

import { getDirectorDashboardData } from "@/actions/director.action";

describe("Director Dashboard (Phase 3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Access Control (RBAC)", () => {
    it("rejects unauthenticated caller", async () => {
      mockAuth.mockResolvedValue(null);

      await expect(getDirectorDashboardData("2026-11")).rejects.toThrow(
        /Tidak terautentikasi/i
      );
    });

    it("rejects non-DIRECTOR roles (e.g. MARKETING, ADMIN, MANAGER)", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "1", role: "MARKETING", name: "Marketing User" },
      });

      await expect(getDirectorDashboardData("2026-11")).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );

      mockAuth.mockResolvedValue({
        user: { id: "2", role: "ADMIN", name: "Admin User" },
      });

      await expect(getDirectorDashboardData("2026-11")).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );

      mockAuth.mockResolvedValue({
        user: { id: "3", role: "MANAGER", name: "Manager User" },
      });

      await expect(getDirectorDashboardData("2026-11")).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );
    });
  });

  describe("Metrics & Business Rules Calculation", () => {
    beforeEach(() => {
      mockAuth.mockResolvedValue({
        user: { id: "10", role: "DIRECTOR", name: "Direktur Utama" },
      });
    });

    it("Metric 1 (Lead Masuk): counts all leads created in selected month without status filtering", async () => {
      mockPrisma.lead.findMany.mockResolvedValue([
        {
          id: 1,
          nama: "Lead Alpha",
          no_hp: "08123456789",
          sumber: "INSTAGRAM",
          created_at: new Date("2026-11-05T08:00:00+07:00"),
          lost_at: null,
          survei_jadwal_at: null,
          survei_selesai_at: null,
          marketing: { nama: "Marketing One" },
        },
        {
          id: 2,
          nama: "Lead Beta",
          no_hp: "08987654321",
          sumber: "TIKTOK",
          created_at: new Date("2026-11-12T14:30:00+07:00"),
          lost_at: new Date("2026-11-13T10:00:00+07:00"),
          survei_jadwal_at: null,
          survei_selesai_at: null,
          marketing: { nama: "Marketing Two" },
        },
      ]);
      mockPrisma.pengajuanKPR.findMany.mockResolvedValue([]);
      mockPrisma.transaksi.findMany.mockResolvedValue([]);

      const result = await getDirectorDashboardData("2026-11");

      expect(result.metrics.leadMasuk.total).toBe(2);
      expect(result.metrics.leadMasuk.items).toHaveLength(2);
      expect(result.metrics.leadMasuk.items[0]?.nama).toBe("Lead Alpha");
      expect(result.metrics.leadMasuk.items[1]?.status).toBe("LOST");
    });

    it("Metric 2 (Di Bank): deduplicates multiple bank submissions for the same transaction", async () => {
      mockPrisma.lead.findMany.mockResolvedValue([]);
      mockPrisma.pengajuanKPR.findMany.mockImplementation(async (args) => {
        // Di Bank query
        if (args?.where?.OR) {
          return [
            {
              id: 101,
              transaksi_id: 1,
              status: "DIAJUKAN",
              tanggal_ajukan: new Date("2026-11-02T10:00:00+07:00"),
              bank: { nama: "Bank BTN" },
              logs: [],
              transaksi: {
                id: 1,
                customer: { nama_ktp: "Pak Budi" },
                unit: { blok: "A1", blok_nomor: 1 },
                pic: { nama: "Marketing One" },
              },
            },
            {
              id: 102,
              transaksi_id: 1, // Same transaction submitted to another bank
              status: "DIAJUKAN",
              tanggal_ajukan: new Date("2026-11-08T10:00:00+07:00"),
              bank: { nama: "Bank BNI" },
              logs: [],
              transaksi: {
                id: 1,
                customer: { nama_ktp: "Pak Budi" },
                unit: { blok: "A1", blok_nomor: 1 },
                pic: { nama: "Marketing One" },
              },
            },
            {
              id: 103,
              transaksi_id: 2, // Different transaction
              status: "VERIFIKASI",
              tanggal_ajukan: new Date("2026-11-10T10:00:00+07:00"),
              bank: { nama: "Bank Mandiri" },
              logs: [],
              transaksi: {
                id: 2,
                customer: { nama_ktp: "Ibu Siti" },
                unit: { blok: "B2", blok_nomor: 5 },
                pic: { nama: "Marketing Two" },
              },
            },
          ];
        }
        return [];
      });
      mockPrisma.transaksi.findMany.mockResolvedValue([]);

      const result = await getDirectorDashboardData("2026-11");

      // 3 bank submissions across 2 unique transactions => totalUnik must be 2
      expect(result.metrics.diBank.totalUnik).toBe(2);
      expect(result.metrics.diBank.items).toHaveLength(2);
    });

    it("Metric 3 (SP3K): counts unique transactions achieving SP3K in the month", async () => {
      mockPrisma.lead.findMany.mockResolvedValue([]);
      mockPrisma.pengajuanKPR.findMany.mockImplementation(async (args) => {
        // SP3K query
        if (args?.where?.OR?.some((cond: Record<string, unknown>) => cond.status === "SP3K")) {
          return [
            {
              id: 201,
              transaksi_id: 5,
              status: "SP3K",
              tanggal_keputusan: new Date("2026-11-15T15:00:00+07:00"),
              bank: { nama: "Bank BTN" },
              logs: [
                {
                  created_at: new Date("2026-11-15T15:00:00+07:00"),
                },
              ],
              transaksi: {
                id: 5,
                customer: { nama_ktp: "Pak Joko" },
                unit: { blok: "C3", blok_nomor: 12 },
                pic: { nama: "Marketing One" },
              },
            },
          ];
        }
        return [];
      });
      mockPrisma.transaksi.findMany.mockResolvedValue([]);

      const result = await getDirectorDashboardData("2026-11");

      expect(result.metrics.sp3k.totalUnik).toBe(1);
      expect(result.metrics.sp3k.items[0]?.customerNama).toBe("Pak Joko");
    });

    it("Metric 4 (Akad): handles planned & actual akad within same month without duplicate counting", async () => {
      mockPrisma.lead.findMany.mockResolvedValue([]);
      mockPrisma.pengajuanKPR.findMany.mockResolvedValue([]);
      mockPrisma.transaksi.findMany.mockImplementation(async (args) => {
        // Check if query is for Akad (has rencana_akad_at OR tgl_akad)
        if (args?.where?.OR?.some((c: Record<string, unknown>) => "rencana_akad_at" in c || "tgl_akad" in c)) {
          return [
            {
              // Both rencana and actual in Nov 2026
              id: 10,
              rencana_akad_at: new Date("2026-11-10T00:00:00.000Z"),
              tgl_akad: new Date("2026-11-12T00:00:00.000Z"),
              tahap_detail: "AKAD",
              customer: { nama_ktp: "Konsumen Alpha" },
              unit: { blok: "A1", blok_nomor: 1 },
              pic: { nama: "PIC Satu" },
            },
            {
              // Only rencana in Nov 2026 (actual not yet)
              id: 11,
              rencana_akad_at: new Date("2026-11-20T00:00:00.000Z"),
              tgl_akad: null,
              tahap_detail: "PROSES_BANK",
              customer: { nama_ktp: "Konsumen Beta" },
              unit: { blok: "A2", blok_nomor: 2 },
              pic: { nama: "PIC Dua" },
            },
          ];
        }
        return [];
      });

      const result = await getDirectorDashboardData("2026-11");

      // Total distinct transactions = 2
      expect(result.metrics.akad.totalUnik).toBe(2);
      // Rencana count = 2 (Alpha & Beta)
      expect(result.metrics.akad.rencanaCount).toBe(2);
      // Aktual count = 1 (Alpha)
      expect(result.metrics.akad.aktualCount).toBe(1);
    });

    it("Metric 5 (BAST): handles planned & actual BAST with separate breakdown", async () => {
      mockPrisma.lead.findMany.mockResolvedValue([]);
      mockPrisma.pengajuanKPR.findMany.mockResolvedValue([]);
      mockPrisma.transaksi.findMany.mockImplementation(async (args) => {
        if (args?.where?.OR?.some((c: Record<string, unknown>) => "rencana_bast_at" in c || "tgl_bast" in c)) {
          return [
            {
              id: 20,
              rencana_bast_at: new Date("2026-11-15T00:00:00.000Z"),
              tgl_bast: new Date("2026-11-16T00:00:00.000Z"),
              tahap_detail: "BAST",
              customer: { nama_ktp: "Konsumen BAST" },
              unit: { blok: "D4", blok_nomor: 8 },
              pic: { nama: "PIC Satu" },
            },
          ];
        }
        return [];
      });

      const result = await getDirectorDashboardData("2026-11");

      expect(result.metrics.bast.totalUnik).toBe(1);
      expect(result.metrics.bast.rencanaCount).toBe(1);
      expect(result.metrics.bast.aktualCount).toBe(1);
    });

    it("Upcoming Agendas: correctly retrieves and flags upcoming / overdue items", async () => {
      mockPrisma.lead.findMany.mockResolvedValue([]);
      mockPrisma.pengajuanKPR.findMany.mockResolvedValue([]);
      mockPrisma.transaksi.findMany.mockImplementation(async (args) => {
        // Upcoming Akad
        if (args?.where?.rencana_akad_at && args?.where?.tgl_akad === null) {
          return [
            {
              id: 30,
              rencana_akad_at: new Date("2026-01-01T00:00:00.000Z"), // Past date -> overdue
              customer: { nama_ktp: "Pak Terlambat" },
              unit: { blok: "E1", blok_nomor: 1 },
              pic: { nama: "Marketing One" },
            },
            {
              id: 31,
              rencana_akad_at: new Date("2099-12-31T00:00:00.000Z"), // Future date -> upcoming
              customer: { nama_ktp: "Pak Akan Datang" },
              unit: { blok: "E2", blok_nomor: 2 },
              pic: { nama: "Marketing Two" },
            },
          ];
        }
        return [];
      });

      const result = await getDirectorDashboardData("2026-11");

      expect(result.upcomingAgendas.akad).toHaveLength(2);
      expect(result.upcomingAgendas.akad[0]?.isTerlambat).toBe(true);
      expect(result.upcomingAgendas.akad[1]?.isTerlambat).toBe(false);
    });
  });
});
