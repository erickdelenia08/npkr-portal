import { describe, it, expect } from "vitest";
import { getNextAction } from "@/lib/transaksi/next-action";

describe("Next Action Engine (lib/transaksi/next-action.ts)", () => {
  describe("1. State Terminal & Read-Only", () => {
    it("returns danger tone and no CTA when transaction is BATAL", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "KPR",
        tahapDetail: "BATAL",
      });

      expect(res.tone).toBe("danger");
      expect(res.title).toBe("Transaksi Dibatalkan");
      expect(res.cta).toBeUndefined();
    });

    it("returns success tone and no CTA when transaction is BAST", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "KPR",
        tahapDetail: "BAST",
      });

      expect(res.tone).toBe("success");
      expect(res.title).toContain("BAST");
      expect(res.cta).toBeUndefined();
    });

    it("returns neutral tone and no CTA for non-PIC read-only user", () => {
      const res = getNextAction({
        canEdit: false,
        canManagePayment: false,
        metodeBayar: "KPR",
        tahapDetail: "PEMBERKASAN",
        picName: "Budi Santoso",
      });

      expect(res.tone).toBe("neutral");
      expect(res.title).toBe("Mode Pantauan (Hanya Baca)");
      expect(res.description).toContain("Budi Santoso");
      expect(res.cta).toBeUndefined();
    });

    it("allows Manager with canManagePayment to record payment in payment stages", () => {
      const res = getNextAction({
        canEdit: false,
        canManagePayment: true,
        metodeBayar: "CASH_TEMPO",
        tahapDetail: "PEMBAYARAN_BERTAHAP",
        sisaPelunasan: 50_000_000,
      });

      expect(res.tone).toBe("warning");
      expect(res.cta?.intent).toBe("open-catat-pembayaran");
      expect(res.cta?.label).toBe("Catat Pembayaran");
    });
  });

  describe("2. Tahap Pemberkasan (Langkah 1)", () => {
    it("KPR: directs to open-profile if marriage/employment profile is incomplete", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "KPR",
        tahapDetail: "PEMBERKASAN",
        isProfileComplete: false,
      });

      expect(res.tone).toBe("warning");
      expect(res.title).toContain("Pernikahan & Pekerjaan Pemohon Belum Diisi");
      expect(res.cta?.intent).toBe("open-profile");
      expect(res.cta?.label).toBe("Lengkapi Data Pemohon");
    });

    it("KPR: directs to go-pemberkasan if mandatory documents are missing", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "KPR",
        tahapDetail: "PEMBERKASAN",
        isProfileComplete: true,
        missingDocsCount: 3,
      });

      expect(res.tone).toBe("warning");
      expect(res.title).toContain("3 Berkas Wajib");
      expect(res.cta?.intent).toBe("go-pemberkasan");
    });

    it("KPR: directs to open-ajukan-kpr when all required documents are ready", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "KPR",
        tahapDetail: "PEMBERKASAN",
        isProfileComplete: true,
        missingDocsCount: 0,
        bankApplications: [],
      });

      expect(res.tone).toBe("success");
      expect(res.title).toContain("Lengkap");
      expect(res.cta?.intent).toBe("open-ajukan-kpr");
      expect(res.cta?.label).toBe("Ajukan Berkas ke Bank");
    });

    it("Cash Keras: directs to advance-cash when all required documents are ready", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "CASH_KERAS",
        tahapDetail: "PEMBERKASAN",
        missingDocsCount: 0,
      });

      expect(res.tone).toBe("success");
      expect(res.cta?.intent).toBe("advance-cash");
      expect(res.cta?.label).toBe("Lanjut ke Pembayaran");
    });
  });

  describe("3. Tahap Proses Bank (Langkah 2 KPR)", () => {
    it("directs to open-catat-akad when SP3K is approved by any bank", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "KPR",
        tahapDetail: "PROSES_BANK",
        bankApplications: [
          { status: "DITOLAK", bankName: "BNI" },
          { status: "SP3K", bankName: "BTN" },
        ],
      });

      expect(res.tone).toBe("success");
      expect(res.title).toContain("SP3K");
      expect(res.title).toContain("BTN");
      expect(res.cta?.intent).toBe("open-catat-akad");
      expect(res.cta?.label).toBe("Catat Akad Kredit");
    });

    it("directs to open-ganti-pemohon when all bank submissions are terminal (rejected/cancelled)", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "KPR",
        tahapDetail: "PROSES_BANK",
        bankApplications: [
          { status: "DITOLAK", bankName: "BNI" },
          { status: "DIBATALKAN", bankName: "BTN" },
        ],
      });

      expect(res.tone).toBe("danger");
      expect(res.title).toContain("Peluang Pengajuan Bank Pemohon Telah Berakhir");
      expect(res.cta?.intent).toBe("open-ganti-pemohon");
      expect(res.cta?.label).toBe("Ganti Pemohon KPR");
    });

    it("Revision 4: in running bank state, guides user and offers Tambah Bank Mitra CTA", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "KPR",
        tahapDetail: "PROSES_BANK",
        bankApplications: [
          { status: "WAWANCARA", bankName: "BTN" },
          { status: "OTS", bankName: "BRI" },
        ],
      });

      expect(res.tone).toBe("neutral");
      expect(res.title).toContain("Diproses oleh 2 Bank Mitra");
      expect(res.cta?.intent).toBe("open-ajukan-kpr");
      expect(res.cta?.label).toBe("Tambah Bank Mitra");
    });

    it("directs to open-ajukan-kpr when in PROSES_BANK with no bank submission yet", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "KPR",
        tahapDetail: "PROSES_BANK",
        bankApplications: [],
      });

      expect(res.tone).toBe("warning");
      expect(res.cta?.intent).toBe("open-ajukan-kpr");
      expect(res.cta?.label).toBe("Ajukan ke Bank Mitra");
    });
  });

  describe("4. Tahap Pembayaran (Langkah 2 Cash)", () => {
    it("Cash: directs to open-catat-pembayaran when payment is not fully paid", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "CASH_TEMPO",
        tahapDetail: "PEMBAYARAN_BERTAHAP",
        sisaPelunasan: 30_000_000,
      });

      expect(res.tone).toBe("warning");
      expect(res.cta?.intent).toBe("open-catat-pembayaran");
      expect(res.cta?.label).toBe("Catat Pembayaran");
    });

    it("Cash: directs to open-catat-akad when 100% paid in PELUNASAN stage", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "CASH_KERAS",
        tahapDetail: "PELUNASAN",
        sisaPelunasan: 0,
      });

      expect(res.tone).toBe("success");
      expect(res.title).toContain("Lunas 100%");
      expect(res.cta?.intent).toBe("open-catat-akad");
      expect(res.cta?.label).toBe("Catat Akad Jual Beli (AJB)");
    });

    it("Cash: directs to advance-cash when 100% paid in PEMBAYARAN_BERTAHAP", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "CASH_TEMPO",
        tahapDetail: "PEMBAYARAN_BERTAHAP",
        sisaPelunasan: 0,
      });

      expect(res.tone).toBe("success");
      expect(res.cta?.intent).toBe("advance-cash");
      expect(res.cta?.label).toBe("Konfirmasi Pelunasan 100%");
    });
  });

  describe("5. Tahap Akad & BAST (Langkah 3)", () => {
    it("directs to complete-bast when transaction is in AKAD stage", () => {
      const res = getNextAction({
        canEdit: true,
        metodeBayar: "KPR",
        tahapDetail: "AKAD",
      });

      expect(res.tone).toBe("neutral");
      expect(res.title).toContain("BAST");
      expect(res.cta?.intent).toBe("complete-bast");
      expect(res.cta?.label).toBe("Selesaikan Serah Terima (BAST)");
    });
  });
});
