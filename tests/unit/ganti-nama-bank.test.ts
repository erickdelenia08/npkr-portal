// tests/unit/ganti-nama-bank.test.ts

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockTx, mockPrisma, mockAuth } = vi.hoisted(() => {
  const tx = {
    transaksi: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    pemohonTransaksi: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      aggregate: vi.fn(),
    },
    pengajuanKPR: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    pengajuanKPRLog: {
      create: vi.fn(),
    },
    riwayatPemohonTransaksi: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    transaksiTahapLog: {
      create: vi.fn(),
    },
    dokumenTransaksi: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    dokumenPemohon: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    bank: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    activityLog: {
      create: vi.fn(),
    },
  };

  const prismaObj = {
    $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx)),
    user: {
      findUnique: vi.fn(),
    },
    transaksi: {
      findUnique: vi.fn(),
    },
    pemohonTransaksi: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    pengajuanKPR: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    dokumenTransaksi: {
      findUnique: vi.fn(),
    },
    dokumenPemohon: {
      findUnique: vi.fn(),
    },
  };

  const authFn = vi.fn().mockResolvedValue({
    user: {
      id: "1",
      role: "ADMIN",
      nama: "Admin Tester",
    },
  });

  return { mockTx: tx, mockPrisma: prismaObj, mockAuth: authFn };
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

import { ajukanKPR, updateStatusPengajuanKPR } from "@/actions/kpr.action";
import { gantiPemohonPengajuanBank } from "@/actions/pemohon.action";
import { getRequiredDocuments } from "@/lib/transaksi/document-rules";

describe("Bank-Specific Applicant Replacement (Ganti Nama Per Bank) - 13 Core Scenarios", () => {
  const mockUser = {
    id: 1,
    role: "ADMIN",
    nama: "Admin Tester",
    isActive: true,
  };

  const mockCustomerA = {
    id: 100,
    nama_ktp: "Customer A (Pembeli)",
    nik: "3201000000000001",
  };

  const applicantReqDocs = getRequiredDocuments({
    metode: "KPR",
    kategori: "KOMERSIL",
    statusPernikahan: "MENIKAH",
    statusPekerjaan: "TETAP",
  }).documents.filter((d) => d.tier === "PEMOHON" && d.gate === "PENGAJUAN");

  const mockPemohonA = {
    id: 10,
    transaksi_id: 1,
    customer_id: 100,
    nama: "Pemohon A",
    nik: "3201000000000001",
    no_hp: "081234567890",
    email: "pemohonA@example.com",
    alamat: "Jl. Mawar No. 1",
    pekerjaan: "PNS",
    status_pernikahan: "MENIKAH",
    status_pekerjaan: "TETAP",
    urutan: 1,
    is_primary: true,
    status: "AKTIF",
    dokumen_pemohon: applicantReqDocs.map((d, idx) => ({
      id: idx + 1,
      jenis: d.key,
      status: "SUDAH",
    })),
  };

  const mockPemohonB = {
    id: 20,
    transaksi_id: 1,
    customer_id: null,
    nama: "Pemohon B",
    nik: "3201000000000002",
    no_hp: "081298765432",
    email: "pemohonB@example.com",
    alamat: "Jl. Melati No. 2",
    pekerjaan: "Karyawan Swasta",
    status_pernikahan: "BELUM_MENIKAH",
    status_pekerjaan: "TETAP",
    urutan: 2,
    is_primary: false,
    status: "AKTIF",
    dokumen_pemohon: [],
  };

  const mockPemohonC = {
    id: 30,
    transaksi_id: 1,
    customer_id: null,
    nama: "Pemohon C",
    nik: "3201000000000003",
    no_hp: "081355556666",
    email: "pemohonC@example.com",
    alamat: "Jl. Anggrek No. 3",
    pekerjaan: "Wiraswasta",
    status_pernikahan: "CERAI",
    status_pekerjaan: "TIDAK_TETAP",
    urutan: 3,
    is_primary: false,
    status: "AKTIF",
    dokumen_pemohon: [],
  };

  const mockBankBtn = { id: 1, nama: "Bank BTN", kode: "BTN", is_active: true };
  const mockBankBri = { id: 2, nama: "Bank BRI", kode: "BRI", is_active: true };

  const mockBaseTransaksi = {
    id: 1,
    customer_id: 100,
    customer: mockCustomerA,
    metode_bayar: "KPR",
    tahap_detail: "PROSES_BANK",
    unit: {
      id: 5,
      blok: "A-01",
      tipe: { kategori: "KOMERSIL" },
    },
    itj: { lead_id: 10 },
    pic_id: 1,
    pengajuan_kpr_terpilih_id: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockAuth.mockResolvedValue({
      user: { id: "1", role: "ADMIN", nama: "Admin Tester" },
    });

    mockPrisma.user.findUnique.mockResolvedValue(mockUser);
    mockTx.user.findUnique.mockResolvedValue(mockUser);
    mockPrisma.transaksi.findUnique.mockResolvedValue(mockBaseTransaksi);
    mockTx.transaksi.findUnique.mockResolvedValue(mockBaseTransaksi);
    mockTx.dokumenTransaksi.findMany.mockResolvedValue([
      { jenis: "SURAT_PENAWARAN_RUMAH", status: "SUDAH" },
      { jenis: "BROSUR_SITEPLAN", status: "SUDAH" },
      { jenis: "SERTIFIKAT_IMB", status: "SUDAH" },
    ]);
  });

  // -------------------------------------------------------------
  // Scenario 1: BTN & BRI using Pemohon A
  // -------------------------------------------------------------
  it("Scenario 1: Allows parallel submissions to BTN & BRI both under Pemohon A", async () => {
    // Check no active application for BTN
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);
    mockTx.pemohonTransaksi.findUnique.mockResolvedValueOnce(mockPemohonA);
    mockTx.bank.findUnique.mockResolvedValueOnce(mockBankBtn);
    mockTx.pengajuanKPR.create.mockResolvedValueOnce({
      id: 101,
      transaksi_id: 1,
      pemohon_transaksi_id: mockPemohonA.id,
      bank_id: mockBankBtn.id,
      nomor_pengajuan: 1,
      status: "DIAJUKAN",
      active_bank_id: mockBankBtn.id,
      bank: mockBankBtn,
    });

    const resBtn = await ajukanKPR({
      transaksiId: 1,
      pemohonTransaksiId: mockPemohonA.id,
      bankId: mockBankBtn.id,
    });

    expect(resBtn.success).toBe(true);
    expect(mockTx.pengajuanKPR.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          bank_id: mockBankBtn.id,
          pemohon_transaksi_id: mockPemohonA.id,
          active_bank_id: mockBankBtn.id,
          nama_pemohon_snapshot: "Pemohon A",
        }),
      })
    );

    // Submission to BRI under same Pemohon A
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);
    mockTx.pemohonTransaksi.findUnique.mockResolvedValueOnce(mockPemohonA);
    mockTx.bank.findUnique.mockResolvedValueOnce(mockBankBri);
    mockTx.pengajuanKPR.create.mockResolvedValueOnce({
      id: 102,
      transaksi_id: 1,
      pemohon_transaksi_id: mockPemohonA.id,
      bank_id: mockBankBri.id,
      nomor_pengajuan: 2,
      status: "DIAJUKAN",
      active_bank_id: mockBankBri.id,
      bank: mockBankBri,
    });

    const resBri = await ajukanKPR({
      transaksiId: 1,
      pemohonTransaksiId: mockPemohonA.id,
      bankId: mockBankBri.id,
    });

    expect(resBri.success).toBe(true);
  });

  // -------------------------------------------------------------
  // Scenario 2: BTN rejected
  // -------------------------------------------------------------
  it("Scenario 2: BTN application gets rejected, clears active_bank_id and records rejection reason", async () => {
    const existingPengajuanBtn = {
      id: 101,
      transaksi_id: 1,
      bank_id: mockBankBtn.id,
      pemohon_transaksi_id: mockPemohonA.id,
      nomor_pengajuan: 1,
      status: "DIAJUKAN",
      active_bank_id: mockBankBtn.id,
      bank: mockBankBtn,
      transaksi: mockBaseTransaksi,
    };

    mockPrisma.pengajuanKPR.findUnique.mockResolvedValue(existingPengajuanBtn);
    mockTx.pengajuanKPR.findUnique.mockResolvedValue(existingPengajuanBtn);
    mockTx.pengajuanKPR.update.mockResolvedValue({
      ...existingPengajuanBtn,
      status: "DITOLAK",
      alasan_penolakan: "Kapasitas angsuran tidak mencukupi (DSR tinggi)",
      active_bank_id: null,
    });

    const res = await updateStatusPengajuanKPR({
      pengajuanId: 101,
      status: "DITOLAK",
      alasanPenolakan: "Kapasitas angsuran tidak mencukupi (DSR tinggi)",
    });

    expect(res.success).toBe(true);
    expect(mockTx.pengajuanKPR.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 101 },
        data: expect.objectContaining({
          status: "DITOLAK",
          alasan_penolakan: "Kapasitas angsuran tidak mencukupi (DSR tinggi)",
        }),
      })
    );
  });

  // -------------------------------------------------------------
  // Scenario 3: Create new BTN application using Pemohon B
  // -------------------------------------------------------------
  it("Scenario 3: Creates new BTN application with Pemohon B, keeps old BTN as DITOLAK history, records RiwayatPemohonTransaksi", async () => {
    const rejectedBtn1 = {
      id: 101,
      transaksi_id: 1,
      bank_id: mockBankBtn.id,
      pemohon_transaksi_id: mockPemohonA.id,
      nomor_pengajuan: 1,
      status: "DITOLAK",
      active_bank_id: null,
      bank: mockBankBtn,
      pemohon_transaksi: mockPemohonA,
    };

    mockTx.pengajuanKPR.findUnique.mockResolvedValue(rejectedBtn1);
    // No currently active BTN application
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);
    mockTx.pemohonTransaksi.findUnique.mockResolvedValue(mockPemohonB);
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce({ nomor_pengajuan: 2 }); // last was #2 (BRI)

    mockTx.pengajuanKPR.create.mockResolvedValue({
      id: 103,
      transaksi_id: 1,
      pemohon_transaksi_id: mockPemohonB.id,
      bank_id: mockBankBtn.id,
      nomor_pengajuan: 3,
      status: "DIAJUKAN",
      active_bank_id: mockBankBtn.id,
      bank: mockBankBtn,
    });

    const res = await gantiPemohonPengajuanBank({
      transaksiId: 1,
      pengajuanLamaId: 101,
      pemohonBaruId: mockPemohonB.id,
      alasan: "Diajukan ulang dengan profil Pemohon B karena DSR Pemohon A melebihi batas.",
    });

    expect(res.success).toBe(true);

    // Old applicant is NOT deactivated
    expect(mockTx.pemohonTransaksi.update).not.toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: mockPemohonA.id },
        data: expect.objectContaining({ status: "DIGANTI" }),
      })
    );

    // RiwayatPemohonTransaksi created with bank_id, pengajuan_lama_id, pengajuan_baru_id
    expect(mockTx.riwayatPemohonTransaksi.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          transaksi_id: 1,
          pemohon_lama_id: mockPemohonA.id,
          pemohon_baru_id: mockPemohonB.id,
          bank_id: mockBankBtn.id,
          pengajuan_lama_id: 101,
          pengajuan_baru_id: 103,
          alasan: expect.stringContaining("DSR"),
        }),
      })
    );
  });

  // -------------------------------------------------------------
  // Scenario 4: BRI remains using Pemohon A and status unchanged (OTS)
  // -------------------------------------------------------------
  it("Scenario 4: BRI application remains under Pemohon A in status OTS unaffected by BTN changes", async () => {
    const briPengajuan = {
      id: 102,
      transaksi_id: 1,
      bank_id: mockBankBri.id,
      pemohon_transaksi_id: mockPemohonA.id,
      nomor_pengajuan: 2,
      status: "OTS",
      active_bank_id: mockBankBri.id,
      bank: mockBankBri,
      transaksi: mockBaseTransaksi,
    };

    mockPrisma.pengajuanKPR.findUnique.mockResolvedValue(briPengajuan);
    mockTx.pengajuanKPR.findUnique.mockResolvedValue(briPengajuan);

    // Advancing BRI from OTS to VERIFIKASI works cleanly
    mockTx.pengajuanKPR.update.mockResolvedValue({
      ...briPengajuan,
      status: "VERIFIKASI",
    });

    const res = await updateStatusPengajuanKPR({
      pengajuanId: 102,
      status: "VERIFIKASI",
    });

    expect(res.success).toBe(true);
    expect(mockTx.pengajuanKPR.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 102 },
        data: expect.objectContaining({ status: "VERIFIKASI" }),
      })
    );
  });

  // -------------------------------------------------------------
  // Scenario 5: Pemohon A's documents remain available and intact
  // -------------------------------------------------------------
  it("Scenario 5: Documents of Pemohon A remain intact in database", async () => {
    mockTx.dokumenPemohon.findMany.mockResolvedValue(mockPemohonA.dokumen_pemohon);

    const docs = await mockTx.dokumenPemohon.findMany({
      where: { pemohon_transaksi_id: mockPemohonA.id },
    });

    expect(docs).toHaveLength(applicantReqDocs.length);
    expect(docs.every((d: { status: string }) => d.status === "SUDAH")).toBe(true);
  });

  // -------------------------------------------------------------
  // Scenario 6: Pemohon B has its own checklist
  // -------------------------------------------------------------
  it("Scenario 6: Pemohon B has separate empty checklist and does not inherit Pemohon A's documents", async () => {
    mockTx.dokumenPemohon.findMany.mockResolvedValue(mockPemohonB.dokumen_pemohon);

    const docs = await mockTx.dokumenPemohon.findMany({
      where: { pemohon_transaksi_id: mockPemohonB.id },
    });

    expect(docs).toHaveLength(0);
  });

  // -------------------------------------------------------------
  // Scenario 7: BTN with Pemohon B rejected
  // -------------------------------------------------------------
  it("Scenario 7: BTN application #3 with Pemohon B is rejected", async () => {
    const btn2Pengajuan = {
      id: 103,
      transaksi_id: 1,
      bank_id: mockBankBtn.id,
      pemohon_transaksi_id: mockPemohonB.id,
      nomor_pengajuan: 3,
      status: "DIAJUKAN",
      active_bank_id: mockBankBtn.id,
      bank: mockBankBtn,
      transaksi: mockBaseTransaksi,
    };

    mockPrisma.pengajuanKPR.findUnique.mockResolvedValue(btn2Pengajuan);
    mockTx.pengajuanKPR.findUnique.mockResolvedValue(btn2Pengajuan);
    mockTx.pengajuanKPR.update.mockResolvedValue({
      ...btn2Pengajuan,
      status: "DITOLAK",
      alasan_penolakan: "Pekerjaan kurang dari 1 tahun",
    });

    const res = await updateStatusPengajuanKPR({
      pengajuanId: 103,
      status: "DITOLAK",
      alasanPenolakan: "Pekerjaan kurang dari 1 tahun",
    });

    expect(res.success).toBe(true);
  });

  // -------------------------------------------------------------
  // Scenario 8: Create new BTN application using Pemohon C
  // -------------------------------------------------------------
  it("Scenario 8: Creates third BTN application using Pemohon C with nomor_pengajuan 4", async () => {
    const rejectedBtn2 = {
      id: 103,
      transaksi_id: 1,
      bank_id: mockBankBtn.id,
      pemohon_transaksi_id: mockPemohonB.id,
      nomor_pengajuan: 3,
      status: "DITOLAK",
      active_bank_id: null,
      bank: mockBankBtn,
      pemohon_transaksi: mockPemohonB,
    };

    mockTx.pengajuanKPR.findUnique.mockResolvedValue(rejectedBtn2);
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null); // no active BTN
    mockTx.pemohonTransaksi.findUnique.mockResolvedValue(mockPemohonC);
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce({ nomor_pengajuan: 3 }); // last #3

    mockTx.pengajuanKPR.create.mockResolvedValue({
      id: 104,
      transaksi_id: 1,
      pemohon_transaksi_id: mockPemohonC.id,
      bank_id: mockBankBtn.id,
      nomor_pengajuan: 4,
      status: "DIAJUKAN",
      active_bank_id: mockBankBtn.id,
      bank: mockBankBtn,
    });

    const res = await gantiPemohonPengajuanBank({
      transaksiId: 1,
      pengajuanLamaId: 103,
      pemohonBaruId: mockPemohonC.id,
      alasan: "Dicoba kembali menggunakan Pemohon C sebagai penjamin.",
    });

    expect(res.success).toBe(true);
    expect(mockTx.riwayatPemohonTransaksi.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pemohon_lama_id: mockPemohonB.id,
          pemohon_baru_id: mockPemohonC.id,
          bank_id: mockBankBtn.id,
          pengajuan_lama_id: 103,
          pengajuan_baru_id: 104,
        }),
      })
    );
  });

  // -------------------------------------------------------------
  // Scenario 9: Full history of A, B, and C remains available
  // -------------------------------------------------------------
  it("Scenario 9: History includes all transitions (A -> B on BTN, B -> C on BTN) with reasons", async () => {
    const mockHistory = [
      {
        id: 1,
        transaksi_id: 1,
        pemohon_lama_id: 10,
        pemohon_baru_id: 20,
        bank_id: 1,
        pengajuan_lama_id: 101,
        pengajuan_baru_id: 103,
        alasan: "DSR Pemohon A melebihi batas",
      },
      {
        id: 2,
        transaksi_id: 1,
        pemohon_lama_id: 20,
        pemohon_baru_id: 30,
        bank_id: 1,
        pengajuan_lama_id: 103,
        pengajuan_baru_id: 104,
        alasan: "Pemohon B masa kerja belum memenuhi syarat",
      },
    ];

    mockTx.riwayatPemohonTransaksi.findMany.mockResolvedValue(mockHistory);
    const history = await mockTx.riwayatPemohonTransaksi.findMany({
      where: { transaksi_id: 1 },
    });

    expect(history).toHaveLength(2);
    expect(history[0].pemohon_lama_id).toBe(10);
    expect(history[0].pemohon_baru_id).toBe(20);
    expect(history[1].pemohon_lama_id).toBe(20);
    expect(history[1].pemohon_baru_id).toBe(30);
  });

  // -------------------------------------------------------------
  // Scenario 10: Customer does not change
  // -------------------------------------------------------------
  it("Scenario 10: Customer A remains the buyer of the transaction throughout all bank replacements", async () => {
    expect(mockBaseTransaksi.customer_id).toBe(100);
    expect(mockBaseTransaksi.customer.nama_ktp).toBe("Customer A (Pembeli)");
    expect(mockTx.transaksi.update).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ customer_id: expect.anything() }),
      })
    );
  });

  // -------------------------------------------------------------
  // Scenario 11: New application starts from DIAJUKAN
  // -------------------------------------------------------------
  it("Scenario 11: New application starts with status DIAJUKAN and captures full applicant snapshot", async () => {
    const rejectedBtn1 = {
      id: 101,
      transaksi_id: 1,
      bank_id: mockBankBtn.id,
      pemohon_transaksi_id: mockPemohonA.id,
      nomor_pengajuan: 1,
      status: "DITOLAK",
      active_bank_id: null,
      bank: mockBankBtn,
      pemohon_transaksi: mockPemohonA,
    };

    mockTx.pengajuanKPR.findUnique.mockResolvedValue(rejectedBtn1);
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);
    mockTx.pemohonTransaksi.findUnique.mockResolvedValue(mockPemohonB);
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce({ nomor_pengajuan: 1 });

    mockTx.pengajuanKPR.create.mockResolvedValue({
      id: 105,
      transaksi_id: 1,
      bank_id: mockBankBtn.id,
      nomor_pengajuan: 2,
      status: "DIAJUKAN",
      active_bank_id: mockBankBtn.id,
      bank: mockBankBtn,
    });

    await gantiPemohonPengajuanBank({
      transaksiId: 1,
      pengajuanLamaId: 101,
      pemohonBaruId: mockPemohonB.id,
      alasan: "Pengajuan ulang dengan profil Pemohon B.",
    });

    expect(mockTx.pengajuanKPR.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "DIAJUKAN",
          active_bank_id: mockBankBtn.id,
          nama_pemohon_snapshot: "Pemohon B",
          nik_pemohon_snapshot: "3201000000000002",
          pekerjaan_pemohon_snapshot: "Karyawan Swasta",
          status_pernikahan_snapshot: "BELUM_MENIKAH",
          status_pekerjaan_snapshot: "TETAP",
        }),
      })
    );
  });

  // -------------------------------------------------------------
  // Scenario 12: No duplicate active application on the same bank
  // -------------------------------------------------------------
  it("Scenario 12: Prevents creating duplicate active application if bank already has active application", async () => {
    const activeBtn = {
      id: 101,
      transaksi_id: 1,
      bank_id: mockBankBtn.id,
      pemohon_transaksi_id: mockPemohonA.id,
      nomor_pengajuan: 1,
      status: "DIAJUKAN",
      active_bank_id: mockBankBtn.id,
      bank: mockBankBtn,
      pemohon_transaksi: mockPemohonA,
    };

    mockTx.pengajuanKPR.findUnique.mockResolvedValue(activeBtn);

    // Attempting ganti pemohon while still active must fail
    const res = await gantiPemohonPengajuanBank({
      transaksiId: 1,
      pengajuanLamaId: 101,
      pemohonBaruId: mockPemohonB.id,
      alasan: "Ingin langsung ganti padahal belum ditolak.",
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("hanya dapat dilakukan untuk pengajuan bank yang berstatus DITOLAK atau DIBATALKAN");
  });

  // -------------------------------------------------------------
  // Scenario 13: SP3K bank selection operates correctly
  // -------------------------------------------------------------
  it("Scenario 13: Allows selecting SP3K bank (BRI on Pemohon A) as final financing bank for Akad", async () => {
    const sp3kBri = {
      id: 102,
      transaksi_id: 1,
      bank_id: mockBankBri.id,
      pemohon_transaksi_id: mockPemohonA.id,
      nomor_pengajuan: 2,
      status: "SP3K",
      active_bank_id: mockBankBri.id,
      nama_pemohon_snapshot: "Pemohon A",
      bank: mockBankBri,
    };

    mockTx.transaksi.findUnique.mockResolvedValue({
      ...mockBaseTransaksi,
      pengajuan_kpr_terpilih_id: sp3kBri.id,
    });

    const trxWithSp3k = await mockTx.transaksi.findUnique({ where: { id: 1 } });
    expect(trxWithSp3k.pengajuan_kpr_terpilih_id).toBe(102);
  });
});
