// tests/unit/director-rbac.test.ts

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockAuth, mockPrisma } = vi.hoisted(() => {
  const authFn = vi.fn().mockResolvedValue({
    user: {
      id: "99",
      role: "DIRECTOR",
      nama: "Bapak Direktur",
    },
  });

  const prismaObj = {
    user: {
      findUnique: vi.fn(),
    },
    customer: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    transaksi: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      updateMany: vi.fn(),
    },
    pemohonTransaksi: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    masterUnit: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    spr: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaObj)),
  };

  return { mockAuth: authFn, mockPrisma: prismaObj };
});

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { ROLE_NAV_ITEMS } from "@/components/layout/Sidebar";
import { getAllowedRoles, roleDashboards } from "@/proxy";

import {
  getCustomers,
  getCustomerDetail,
  updateCustomerIdentity,
} from "@/actions/customer.action";
import { gantiPemohonKPR } from "@/actions/pemohon.action";
import { terbitkanSPR } from "@/actions/spr.action";
import { gantiUnitTransaksi } from "@/actions/unit-change.action";

describe("Phase 2 — Director Role & Navigation RBAC Audit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({
      user: {
        id: "99",
        role: "DIRECTOR",
        nama: "Bapak Direktur",
      },
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 99,
      role: "DIRECTOR",
      nama: "Bapak Direktur",
      isActive: true,
    });
    mockPrisma.transaksi.findUnique.mockResolvedValue({
      id: 1,
      metode_bayar: "KPR",
      tahap_detail: "PEMBERKASAN",
      pic_id: 2,
      version: 1,
      unit_id: 10,
      customer_id: 100,
      customer: { nama_ktp: "Pembeli", nik: "3508123456780001" },
      unit: { id: 10, blok: "A-01", tipe: { nama_tipe: "Tipe 36", kategori: "SUBSIDI" } },
      itj: { lead_id: 5 },
      pengajuan_kpr: [],
    });
  });

  // =========================================================================
  // 1. NAVIGATION AUDIT (ROLE_NAV_ITEMS.director)
  // =========================================================================
  describe("1. Director Navigation Menu (Sidebar)", () => {
    it("has exactly 4 navigation items for director", () => {
      const items = ROLE_NAV_ITEMS.director;
      expect(items).toBeDefined();
      expect(items).toHaveLength(4);
    });

    it("matches required route paths and labels", () => {
      const items = ROLE_NAV_ITEMS.director;
      const expected = [
        { title: "Dashboard", href: "/director/dashboard" },
        { title: "Agenda Akad & BAST", href: "/director/agenda" },
        { title: "Lead", href: "/director/lead" },
        { title: "Transaksi", href: "/director/transaksi" },
      ];

      expected.forEach((exp, idx) => {
        expect(items[idx].title).toBe(exp.title);
        expect(items[idx].href).toBe(exp.href);
        expect(items[idx].icon).toBeDefined();
      });
    });

    it("maps director default dashboard to /director/dashboard", () => {
      expect(roleDashboards.DIRECTOR).toBe("/director/dashboard");
    });
  });

  // =========================================================================
  // 2. ROUTE PROTECTION AUDIT (proxy.ts)
  // =========================================================================
  describe("2. Route Protection (/director/*)", () => {
    it("allows only DIRECTOR role to access /director base and subroutes", () => {
      const subroutes = [
        "/director",
        "/director/dashboard",
        "/director/agenda",
        "/director/lead",
        "/director/lead/123",
        "/director/transaksi",
        "/director/transaksi/456",
      ];

      for (const route of subroutes) {
        const allowed = getAllowedRoles(route);
        expect(allowed).toEqual(["DIRECTOR"]);
        expect(allowed?.includes("DIRECTOR")).toBe(true);
        expect(allowed?.includes("ADMIN")).toBe(false);
        expect(allowed?.includes("MANAGER")).toBe(false);
        expect(allowed?.includes("MARKETING")).toBe(false);
        expect(allowed?.includes("DIGITAL_MARKETING")).toBe(false);
        expect(allowed?.includes("FIELD_SUPERVISOR")).toBe(false);
      }
    });

    it("preserves access for other roles on their respective routes", () => {
      expect(getAllowedRoles("/admin")).toContain("ADMIN");
      expect(getAllowedRoles("/marketing")).toContain("MARKETING");
      expect(getAllowedRoles("/digital-marketing")).toContain("DIGITAL_MARKETING");
      expect(getAllowedRoles("/field-supervisor")).toContain("FIELD_SUPERVISOR");
      expect(getAllowedRoles("/manager")).toContain("MANAGER");
    });
  });

  // =========================================================================
  // 3. SERVER ACTION MUTATION BLOCKS (Read-Only Enforcement)
  // =========================================================================
  describe("3. Server Action Mutation Blocks for DIRECTOR", () => {
    it("blocks DIRECTOR from updating customer identity (updateCustomerIdentity)", async () => {
      const res = await updateCustomerIdentity(1, {
        nama_ktp: "Bapak Direktur Mengubah",
        nik: "3508123456780099",
        tempat_lahir: "Lumajang",
        tgl_lahir: "1980-01-01",
        alamat_ktp: "Jl. Veteran No. 1",
        no_hp: "081234567899",
      });

      expect(res.success).toBe(false);
      expect(res.message).toMatch(/Hanya Administrator yang dapat memperbarui identitas customer/i);
      expect(mockPrisma.customer.update).not.toHaveBeenCalled();
    });

    it("blocks DIRECTOR from replacing KPR applicant (gantiPemohonKPR)", async () => {
      const res = await gantiPemohonKPR({
        transaksiId: 1,
        pemohonLamaId: 10,
        nama: "Pemohon Baru",
        nik: "3508123456780002",
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Hanya PIC Marketing atau Admin yang berwenang mengelola pemohon/i);
    });

    it("blocks DIRECTOR from issuing SPR (terbitkanSPR)", async () => {
      const res = await terbitkanSPR({
        transaksiId: 1,
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Anda tidak memiliki izin untuk mengelola atau menerbitkan SPR/i);
    });

    it("blocks DIRECTOR from changing unit (gantiUnitTransaksi)", async () => {
      const res = await gantiUnitTransaksi({
        transaksiId: 1,
        unitBaruId: 20,
        alasan: "Direktur mencoba ganti unit",
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Anda tidak memiliki wewenang untuk mengubah unit pada transaksi ini/i);
    });
  });

  // =========================================================================
  // 4. SERVER ACTION READ-ONLY ACCESS FOR DIRECTOR
  // =========================================================================
  describe("4. Read-Only Query Access for DIRECTOR", () => {
    it("allows DIRECTOR to view customer directory (getCustomers)", async () => {
      mockPrisma.customer.findMany.mockResolvedValueOnce([
        {
          id: 1,
          nama_ktp: "Customer Test",
          nik: "3508123456780001",
          tempat_lahir: "Lumajang",
          tgl_lahir: new Date("1990-01-01"),
          alamat_ktp: "Jl. Test",
          no_hp: "081234567890",
          created_at: new Date(),
          updated_at: new Date(),
          _count: { transaksi: 1 },
        },
      ]);

      const res = await getCustomers();
      expect(res.success).toBe(true);
      expect(res.data).toHaveLength(1);
    });

    it("allows DIRECTOR to view customer detail (getCustomerDetail)", async () => {
      mockPrisma.customer.findUnique.mockResolvedValueOnce({
        id: 1,
        nama_ktp: "Customer Test",
        nik: "3508123456780001",
        tempat_lahir: "Lumajang",
        tgl_lahir: new Date("1990-01-01"),
        alamat_ktp: "Jl. Test",
        no_hp: "081234567890",
        created_at: new Date(),
        updated_at: new Date(),
        _count: { transaksi: 1 },
        transaksi: [],
      });

      const res = await getCustomerDetail(1);
      expect(res.success).toBe(true);
      expect(res.data?.nama_ktp).toBe("Customer Test");
    });
  });
});
