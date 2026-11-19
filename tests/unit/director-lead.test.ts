import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockAuth, mockPrisma } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockPrisma: {
    lead: {
      count: vi.fn(),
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

import { getDirectorLeads } from "@/actions/director.action";

describe("Director Lead List (Phase 5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Access Control (RBAC)", () => {
    it("rejects unauthenticated caller", async () => {
      mockAuth.mockResolvedValue(null);

      await expect(getDirectorLeads({})).rejects.toThrow(
        /Tidak terautentikasi/i
      );
    });

    it("rejects non-DIRECTOR role (e.g. MARKETING, ADMIN, MANAGER)", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "1", role: "MARKETING" },
      });

      await expect(getDirectorLeads({})).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );

      mockAuth.mockResolvedValue({
        user: { id: "2", role: "ADMIN" },
      });

      await expect(getDirectorLeads({})).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );
    });
  });

  describe("Filtering & Data Transformation", () => {
    beforeEach(() => {
      mockAuth.mockResolvedValue({
        user: { id: "10", role: "DIRECTOR", name: "Direktur Utama" },
      });
      mockPrisma.user.findMany.mockResolvedValue([
        { id: 1, nama: "Marketing Alpha" },
      ]);
    });

    it("correctly calculates milestone status and formats lead item", async () => {
      mockPrisma.lead.count.mockResolvedValue(1);
      mockPrisma.lead.findMany.mockResolvedValue([
        {
          id: 1,
          nama: "Calon Pembeli Satu",
          no_hp: "081234567890",
          sumber: "INSTAGRAM",
          created_at: new Date("2026-11-01T08:00:00+07:00"),
          lost_at: null,
          survei_jadwal_at: new Date("2026-11-05T10:00:00+07:00"),
          survei_selesai_at: null,
          marketing_id: 1,
          last_activity_at: new Date("2026-11-02T09:00:00+07:00"),
          marketing: { id: 1, nama: "Marketing Alpha" },
          itj: [],
          customer: null,
          aktivitas: [
            {
              jenis: "WHATSAPP",
              hasil: "TERTARIK",
              catatan: "Menanyakan pricelist kavling",
              created_at: new Date("2026-11-02T09:00:00+07:00"),
            },
          ],
        },
      ]);

      const res = await getDirectorLeads({});

      expect(res.total).toBe(1);
      expect(res.leads).toHaveLength(1);

      const lead = res.leads[0];
      expect(lead?.nama).toBe("Calon Pembeli Satu");
      expect(lead?.noHp).toBe("081234567890");
      expect(lead?.sumber).toBe("INSTAGRAM");
      expect(lead?.status).toBe("Survei Dijadwalkan");
      expect(lead?.marketingNama).toBe("Marketing Alpha");
      expect(lead?.lastActivityJenis).toBe("WHATSAPP");
      expect(lead?.lastActivityCatatan).toBe("Menanyakan pricelist kavling");
    });

    it("applies status and search filter parameters properly", async () => {
      mockPrisma.lead.count.mockResolvedValue(0);
      mockPrisma.lead.findMany.mockResolvedValue([]);

      await getDirectorLeads({
        status: "LOST",
        search: "Budi",
        sumber: "TIKTOK",
        marketingId: 5,
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        page: 2,
        limit: 10,
      });

      expect(mockPrisma.lead.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            lost_at: { not: null },
            marketing_id: 5,
            sumber: "TIKTOK",
            created_at: expect.any(Object),
          }),
        })
      );

      expect(mockPrisma.lead.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        })
      );
    });
  });
});

