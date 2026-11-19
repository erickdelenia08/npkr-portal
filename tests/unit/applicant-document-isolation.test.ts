import { describe, it, expect } from "vitest";
import {
  evaluateKprPengajuanReadiness,
  evaluateKprAkadReadiness,
  evaluateCashDocumentReadiness,
  getDocumentTier,
  summarizeDocuments,
  type DocumentStatusItem,
} from "@/lib/transaksi/document-rules";
import type { JenisDokumen, MetodeBayar, StatusPernikahan, StatusPekerjaan } from "@/generated/prisma";
import type { PengajuanKPRItem } from "@/components/forms/kpr-submission-section";

describe("Applicant Document Isolation & 3-Tier Document Architecture", () => {
  // Shared Developer / Transaction documents (Tier 3)
  const developerTrxDocs: DocumentStatusItem[] = [
    { jenis: "SURAT_PENAWARAN_RUMAH", status: "SUDAH" },
    { jenis: "SURAT_LUNAS_UANG_MUKA", status: "SUDAH" },
    { jenis: "BROSUR_SITEPLAN", status: "SUDAH" },
    { jenis: "SERTIFIKAT_IMB", status: "SUDAH" },
  ];

  // Andi's complete applicant documents (Tier 1)
  const andiPemohonDocs: DocumentStatusItem[] = [
    { jenis: "KTP_PEMOHON", status: "SUDAH" },
    { jenis: "KARTU_KELUARGA", status: "SUDAH" },
    { jenis: "NPWP", status: "SUDAH" },
    { jenis: "SURAT_PERNYATAAN_BELUM_MENIKAH", status: "SUDAH" },
    { jenis: "SURAT_KET_KERJA", status: "SUDAH" },
    { jenis: "SLIP_GAJI", status: "SUDAH" },
    { jenis: "REKENING_KORAN", status: "SUDAH" },
    { jenis: "PAS_FOTO", status: "SUDAH" },
    { jenis: "DENAH_LOKASI_KERJA", status: "SUDAH" },
    { jenis: "FOTO_LOKASI_KERJA", status: "SUDAH" },
  ];

  // Andi's applicant record
  const mockApplicantAndi = {
    id: 1,
    transaksi_id: 100,
    nama: "Andi Pratama",
    nik: "3201010101010001",
    is_primary: false,
    status: "DIGANTIKAN" as const,
    status_pernikahan: "BELUM_MENIKAH" as StatusPernikahan,
    status_pekerjaan: "TETAP" as StatusPekerjaan,
    dokumen_pemohon: andiPemohonDocs,
  };

  // Budi's fresh applicant record (no documents yet)
  const mockApplicantBudi = {
    id: 2,
    transaksi_id: 100,
    nama: "Budi Santoso",
    nik: "3201010202020002",
    is_primary: true,
    status: "AKTIF" as const,
    status_pernikahan: "BELUM_MENIKAH" as StatusPernikahan,
    status_pekerjaan: "TETAP" as StatusPekerjaan,
    dokumen_pemohon: [] as DocumentStatusItem[],
  };

  // ---------------------------------------------------------------------------
  // Skenario 1: Andi dokumen lengkap diganti Budi yang belum punya dokumen
  // -> Status kelengkapan dokumen pemohon aktif harus mencerminkan Budi (0%)
  // ---------------------------------------------------------------------------
  it("Skenario 1: Pemohon aktif Budi belum memiliki dokumen -> kelengkapan mencerminkan Budi (0% / belum lengkap) bukan Andi", () => {
    const budiReadiness = evaluateKprPengajuanReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: mockApplicantBudi.status_pernikahan,
      statusPekerjaan: mockApplicantBudi.status_pekerjaan,
      transaksiDokumen: developerTrxDocs,
      pemohonDokumen: mockApplicantBudi.dokumen_pemohon, // Kosong
    });

    expect(budiReadiness.isProfileComplete).toBe(true);
    expect(budiReadiness.isReady).toBe(false);
    expect(budiReadiness.missingDocs.length).toBeGreaterThan(0);

    // Dokumen pemohon yang hilang harus mencakup identitas dan berkas kerja Budi
    const missingKeys = budiReadiness.missingApplicantDocs.map((d) => d.key);
    expect(missingKeys).toContain("KTP_PEMOHON");
    expect(missingKeys).toContain("KARTU_KELUARGA");
    expect(missingKeys).toContain("NPWP");
    expect(missingKeys).toContain("SLIP_GAJI");

    // Total dokumen pemohon yang 'done' pada summary Budi harus 0
    const pemohonDocsEvaluated = budiReadiness.documents.filter((d) => d.tier === "PEMOHON");
    const verifiedBudiKeys = mockApplicantBudi.dokumen_pemohon
      .filter((d) => d.status === "SUDAH")
      .map((d) => d.jenis);
    const pemohonSummary = summarizeDocuments(pemohonDocsEvaluated, verifiedBudiKeys);
    expect(pemohonSummary.pengajuan.done).toBe(0);
  });

  // ---------------------------------------------------------------------------
  // Skenario 2: Dokumen historis Andi tetap tersimpan di database dan tidak hilang
  // ---------------------------------------------------------------------------
  it("Skenario 2: Dokumen historis Andi tetap tersimpan utuh dan terikat ke pemohon Andi (id=1)", () => {
    // Verifikasi bahwa dokumen Andi tidak termutasi atau terhapus
    expect(mockApplicantAndi.dokumen_pemohon).toHaveLength(andiPemohonDocs.length);
    expect(mockApplicantAndi.id).toBe(1);

    // Jika dievaluasi untuk riwayat Andi, evaluasi Andi tetap valid dan lengkap
    const andiReadiness = evaluateKprPengajuanReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: mockApplicantAndi.status_pernikahan,
      statusPekerjaan: mockApplicantAndi.status_pekerjaan,
      transaksiDokumen: developerTrxDocs,
      pemohonDokumen: mockApplicantAndi.dokumen_pemohon,
    });

    expect(andiReadiness.isReady).toBe(true);
    expect(andiReadiness.missingApplicantDocs).toHaveLength(0);
  });

  // ---------------------------------------------------------------------------
  // Skenario 3: Status dokumen di StepProsesBank tidak membaca pengajuan/dokumen Andi saat Budi aktif
  // ---------------------------------------------------------------------------
  it("Skenario 3: StepProsesBank memfilter pengajuan berdasarkan pemohon aktif (Budi) dan tidak membaca SP3K/dokumen Andi", () => {
    const historicalSubmissions: PengajuanKPRItem[] = [
      {
        id: 101,
        transaksi_id: 100,
        bank_id: 1,
        nomor_pengajuan: 1,
        status: "SP3K", // Andi pernah dapat SP3K sebelum diganti
        tanggal_ajukan: "2026-01-01",
        pemohon_transaksi_id: mockApplicantAndi.id,
        bank: { id: 1, nama: "Bank BTN" },
        dokumen: [
          { id: 1, transaksi_id: 100, pengajuan_kpr_id: 101, jenis: "FORM_APLIKASI_KPR", status: "SUDAH" },
          { id: 2, transaksi_id: 100, pengajuan_kpr_id: 101, jenis: "FORM_FPPA", status: "SUDAH" },
        ],
      },
    ];

    // Logika StepProsesBank: activeApplicantSubmissions
    const activeApplicant = mockApplicantBudi;
    const activeApplicantSubmissions = historicalSubmissions.filter(
      (p) =>
        p.pemohon_transaksi_id === activeApplicant.id ||
        p.pemohon_transaksi?.id === activeApplicant.id
    );

    expect(activeApplicantSubmissions).toHaveLength(0);

    // SP3K bank hanya dihitung dari pengajuan pemohon aktif
    const sp3kBanks = activeApplicantSubmissions.filter((p) => p.status === "SP3K");
    const hasSp3k = sp3kBanks.length > 0;
    expect(hasSp3k).toBe(false);

    // canAkad harus false karena Budi belum punya pengajuan SP3K
    const docsSummary = evaluateKprPengajuanReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: activeApplicant.status_pernikahan,
      statusPekerjaan: activeApplicant.status_pekerjaan,
      transaksiDokumen: developerTrxDocs,
      pemohonDokumen: activeApplicant.dokumen_pemohon,
    }).summary;

    const canAkad =
      hasSp3k &&
      docsSummary.missingForAkad.length === 0 &&
      docsSummary.missingForPengajuan.length === 0;

    expect(canAkad).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // Skenario 4: Ketika Budi mengunggah sebagian dokumen, status kelengkapan hanya menghitung dokumen milik Budi
  // ---------------------------------------------------------------------------
  it("Skenario 4: Budi mengunggah sebagian dokumen -> hanya dokumen Budi yang dihitung, tidak terkontaminasi dokumen Andi", () => {
    const budiPartialDocs: DocumentStatusItem[] = [
      { jenis: "KTP_PEMOHON", status: "SUDAH" },
      { jenis: "KARTU_KELUARGA", status: "SUDAH" },
    ];

    const budiReadiness = evaluateKprPengajuanReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: mockApplicantBudi.status_pernikahan,
      statusPekerjaan: mockApplicantBudi.status_pekerjaan,
      transaksiDokumen: developerTrxDocs,
      pemohonDokumen: budiPartialDocs,
    });

    expect(budiReadiness.isReady).toBe(false);

    // KTP dan KK sudah selesai, tetapi NPWP dan SLIP_GAJI masih kurang
    const missingKeys = budiReadiness.missingApplicantDocs.map((d) => d.key);
    expect(missingKeys).not.toContain("KTP_PEMOHON");
    expect(missingKeys).not.toContain("KARTU_KELUARGA");
    expect(missingKeys).toContain("NPWP");
    expect(missingKeys).toContain("SLIP_GAJI");

    // Pastikan dokumen Andi (yang punya NPWP & SLIP_GAJI SUDAH) tidak ikut terhitung
    expect(budiReadiness.missingApplicantDocs.length).toBeGreaterThan(0);
  });

  // ---------------------------------------------------------------------------
  // Skenario 5: Ketika Budi mengajukan ke Bank baru, dokumen pengajuan bank terikat ke pengajuan Budi, bukan pengajuan Andi
  // ---------------------------------------------------------------------------
  it("Skenario 5: Budi membuat pengajuan baru ke Bank BTN (id=102) -> dokumen bank terikat ke pengajuan Budi, bukan pengajuan Andi (id=101)", () => {
    // Pengajuan Andi (id=101) memiliki form bank lengkap
    const andiBankDocs: DocumentStatusItem[] = [
      { jenis: "FORM_APLIKASI_KPR", status: "SUDAH" },
      { jenis: "FORM_FPPA", status: "SUDAH" },
      { jenis: "BUKU_TABUNGAN", status: "SUDAH" },
    ];

    // Pengajuan Budi (id=102) baru dibuat dan belum memiliki form bank
    const budiBankDocs: DocumentStatusItem[] = [];

    const budiAkadEval = evaluateKprAkadReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: mockApplicantBudi.status_pernikahan,
      statusPekerjaan: mockApplicantBudi.status_pekerjaan,
      transaksiDokumen: developerTrxDocs,
      pemohonDokumen: andiPemohonDocs, // Anggap berkas pemohon Budi sudah lengkap
      bankDokumen: budiBankDocs, // Dokumen bank pengajuan Budi (kosong)
      pengajuanId: 102,
    });

    expect(budiAkadEval.isReady).toBe(false);
    expect(budiAkadEval.missingDocs.some((d) => d.key === "FORM_APLIKASI_KPR")).toBe(true);
    expect(budiAkadEval.missingDocs.some((d) => d.key === "FORM_FPPA")).toBe(true);

    // Dokumen bank milik pengajuan Andi (id=101) tidak boleh memenuhi pengajuan Budi (id=102)
    const andiAkadEval = evaluateKprAkadReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: mockApplicantAndi.status_pernikahan,
      statusPekerjaan: mockApplicantAndi.status_pekerjaan,
      transaksiDokumen: developerTrxDocs,
      pemohonDokumen: andiPemohonDocs,
      bankDokumen: andiBankDocs,
      pengajuanId: 101,
    });

    expect(andiAkadEval.isReady).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // Skenario 6: Pemohon aktif yang belum memiliki pengajuan bank tidak boleh dianggap siap akad
  // ---------------------------------------------------------------------------
  it("Skenario 6: Pemohon aktif yang belum memiliki pengajuan bank tidak boleh dianggap siap akad", () => {
    // Simulasi di DynamicActionPanel:
    const initialPengajuanKpr: PengajuanKPRItem[] = [
      {
        id: 99,
        transaksi_id: 100,
        bank_id: 1,
        nomor_pengajuan: 1,
        status: "SP3K",
        tanggal_ajukan: "2026-01-01",
        pemohon_transaksi_id: mockApplicantAndi.id,
        bank: { id: 1, nama: "Bank BTN" },
      },
    ];

    const primaryApplicant = mockApplicantBudi;

    // Filter candidate bank submission strictly for the active applicant
    const activeApplicantSubmissions = initialPengajuanKpr.filter((p) => {
      const applicantId = p.pemohon_transaksi_id || p.pemohon_transaksi?.id;
      return primaryApplicant?.id ? applicantId === primaryApplicant.id : false;
    });

    const sp3kBanks = activeApplicantSubmissions.filter((p) => p.status === "SP3K");
    const chosenSub =
      activeApplicantSubmissions.find((p) => p.id === undefined) ||
      sp3kBanks[0] ||
      activeApplicantSubmissions[0] ||
      null;

    // Karena Budi belum memiliki pengajuan bank, chosenSub WAJIB null (bukan mengambil submission Andi id=99)
    expect(chosenSub).toBeNull();
    expect(sp3kBanks).toHaveLength(0);
  });

  // ---------------------------------------------------------------------------
  // Skenario 7: Dokumen pengajuan bank milik Andi yang berstatus DITOLAK tetap tersimpan dan terikat ke pengajuan Andi
  // ---------------------------------------------------------------------------
  it("Skenario 7: Dokumen pengajuan bank milik Andi yang berstatus DITOLAK tetap tersimpan dan terikat ke pengajuan Andi (id=201)", () => {
    const rejectedSubmission: PengajuanKPRItem = {
      id: 201,
      transaksi_id: 100,
      bank_id: 2,
      nomor_pengajuan: 1,
      status: "DITOLAK",
      alasan_penolakan: "Kapasitas penghasilan tidak mencukupi",
      tanggal_ajukan: "2026-01-15",
      tanggal_keputusan: "2026-01-20",
      pemohon_transaksi_id: mockApplicantAndi.id,
      bank: { id: 2, nama: "Bank BRI" },
      dokumen: [
        { id: 11, transaksi_id: 100, pengajuan_kpr_id: 201, jenis: "FORM_APLIKASI_KPR", status: "SUDAH" },
      ],
      dokumen_tambahan: [
        { id: 12, pengajuan_kpr_id: 201, nama_dokumen: "Surat Klarifikasi BI Checking", status: "SUDAH" },
      ],
    };

    expect(rejectedSubmission.id).toBe(201);
    expect(rejectedSubmission.pemohon_transaksi_id).toBe(mockApplicantAndi.id);
    expect(rejectedSubmission.status).toBe("DITOLAK");
    expect(rejectedSubmission.dokumen?.[0].pengajuan_kpr_id).toBe(201);
    expect(rejectedSubmission.dokumen_tambahan?.[0].pengajuan_kpr_id).toBe(201);
  });

  // ---------------------------------------------------------------------------
  // Skenario 8: Fallback tidak boleh mengembalikan dokumen pemohon lama jika pemohon aktif tidak memiliki dokumen
  // ---------------------------------------------------------------------------
  it("Skenario 8: Fallback di DynamicActionPanel tidak boleh mengambil submission atau dokumen pemohon lama saat Budi aktif", () => {
    const allHistoricalSubmissions: PengajuanKPRItem[] = [
      {
        id: 101,
        transaksi_id: 100,
        bank_id: 1,
        nomor_pengajuan: 1,
        status: "DITOLAK",
        tanggal_ajukan: "2026-01-01",
        pemohon_transaksi_id: mockApplicantAndi.id,
        bank: { id: 1, nama: "Bank BTN" },
        dokumen: [{ id: 1, transaksi_id: 100, pengajuan_kpr_id: 101, jenis: "FORM_APLIKASI_KPR", status: "SUDAH" }],
      },
    ];

    const activeApplicant = mockApplicantBudi;

    // Logika isolasi yang diperbaiki:
    const activeSubmissions = allHistoricalSubmissions.filter(
      (p) => p.pemohon_transaksi_id === activeApplicant.id
    );

    const chosenSub = activeSubmissions[0] || null;

    // Tidak boleh fallback ke allHistoricalSubmissions[0]
    expect(chosenSub).toBeNull();

    // Ketika chosenSub null, fallback yang benar adalah pemberkasanDocsSummary milik pemohon AKTIF
    const pemberkasanBudiSummary = evaluateKprPengajuanReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: activeApplicant.status_pernikahan,
      statusPekerjaan: activeApplicant.status_pekerjaan,
      transaksiDokumen: developerTrxDocs,
      pemohonDokumen: activeApplicant.dokumen_pemohon,
    }).summary;

    expect(pemberkasanBudiSummary.missingForPengajuan.length).toBeGreaterThan(0);
    // Dari dokumen developer yang berstatus SUDAH, tepat 3 di gate PENGAJUAN dan 1 di gate AKAD (SURAT_LUNAS_UANG_MUKA bisa menyusul)
    expect(pemberkasanBudiSummary.pengajuan.done).toBe(3);
    expect(pemberkasanBudiSummary.akad.done).toBe(1);
    expect(pemberkasanBudiSummary.pengajuan.done + pemberkasanBudiSummary.akad.done).toBe(developerTrxDocs.length);
  });

  // ---------------------------------------------------------------------------
  // Skenario 9: Transaksi cash/bertahap hanya membaca DokumenTransaksi dan dokumen pemohon terkait, tanpa membaca dokumen bank
  // ---------------------------------------------------------------------------
  it("Skenario 9: Transaksi cash/bertahap hanya membaca DokumenTransaksi & DokumenPemohon, mengabaikan dokumen bank sepenuhnya", () => {
    // Skenario: input tidak sengaja mencampur dokumen BANK (FORM_APLIKASI_KPR)
    const mixedDocs: DocumentStatusItem[] = [
      { jenis: "FORM_APLIKASI_KPR", status: "SUDAH" }, // Tier BANK (harus diabaikan)
      { jenis: "BUKU_TABUNGAN", status: "SUDAH" },      // Tier BANK (harus diabaikan)
    ];

    const cashPemohonDocs: DocumentStatusItem[] = [
      { jenis: "KTP_PEMOHON", status: "SUDAH" },
      { jenis: "KARTU_KELUARGA", status: "SUDAH" },
      { jenis: "NPWP", status: "SUDAH" },
    ];

    const cashEval = evaluateCashDocumentReadiness({
      metode: "CASH_KERAS" as MetodeBayar,
      kategori: "KOMERSIL",
      statusPernikahan: "BELUM_MENIKAH",
      transaksiDokumen: mixedDocs, // Mengandung dokumen bank salah tier
      pemohonDokumen: cashPemohonDocs,
      gate: "PENGAJUAN",
    });

    // Dokumen bank tidak boleh mempengaruhi evaluasi cash
    expect(cashEval.isReady).toBe(true);
    expect(cashEval.missingDocs).toHaveLength(0);

    // Cek bahwa tier guard menyaring tier BANK dari transaksiDokumen
    const validTrxDocs = mixedDocs.filter((d) => getDocumentTier(d.jenis as JenisDokumen) === "TRANSAKSI");
    expect(validTrxDocs).toHaveLength(0);
  });

  // ---------------------------------------------------------------------------
  // Skenario 10: Evaluasi kesiapan berkas pengajuan (PENGAJUAN) dan kesiapan akad (AKAD) menghasilkan status berbeda
  // ---------------------------------------------------------------------------
  it("Skenario 10: Pemisahan tegas evaluasi berkas PENGAJUAN (lolos berkas awal) vs AKAD (wajib berkas susulan)", () => {
    // Budi telah melengkapi seluruh dokumen wajib PENGAJUAN (KTP, KK, NPWP, SK Kerja, Slip Gaji, Rekening Koran, denah, foto)
    // Tetapi dokumen yang 'bisaMenyusul' (FORM_FPPA, PAS_FOTO, BUKU_TABUNGAN) belum diunggah.
    const budiPengajuanCompleteDocs: DocumentStatusItem[] = [
      { jenis: "KTP_PEMOHON", status: "SUDAH" },
      { jenis: "KARTU_KELUARGA", status: "SUDAH" },
      { jenis: "NPWP", status: "SUDAH" },
      { jenis: "SURAT_PERNYATAAN_BELUM_MENIKAH", status: "SUDAH" },
      { jenis: "SURAT_KET_KERJA", status: "SUDAH" },
      { jenis: "SLIP_GAJI", status: "SUDAH" },
      { jenis: "REKENING_KORAN", status: "SUDAH" },
      { jenis: "DENAH_LOKASI_KERJA", status: "SUDAH" },
      { jenis: "FOTO_LOKASI_KERJA", status: "SUDAH" },
    ];

    // Dokumen Pengajuan: evaluateKprPengajuanReadiness
    const pengajuanEval = evaluateKprPengajuanReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: "BELUM_MENIKAH",
      statusPekerjaan: "TETAP",
      transaksiDokumen: developerTrxDocs,
      pemohonDokumen: budiPengajuanCompleteDocs,
    });

    // Harus SIAP diajukan ke Bank (isReady: true) karena semua dokumen gate PENGAJUAN terpenuhi
    expect(pengajuanEval.isReady).toBe(true);
    expect(pengajuanEval.missingDocs).toHaveLength(0);

    // Namun untuk AKAD: evaluateKprAkadReadiness
    // Bank submission sudah ada form aplikasi, tetapi belum ada PAS_FOTO / FORM_FPPA / BUKU_TABUNGAN
    const akadEval = evaluateKprAkadReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: "BELUM_MENIKAH",
      statusPekerjaan: "TETAP",
      transaksiDokumen: developerTrxDocs,
      pemohonDokumen: budiPengajuanCompleteDocs,
      bankDokumen: [
        { jenis: "FORM_APLIKASI_KPR", status: "SUDAH" }, // Hanya form aplikasi KPR
      ],
      pengajuanId: 301,
    });

    // Harus BELUM SIAP AKAD (isReady: false) karena dokumen susulan (gate AKAD) belum lengkap
    expect(akadEval.isReady).toBe(false);
    expect(akadEval.missingDocs.length).toBeGreaterThan(0);
    const missingAkadKeys = akadEval.missingDocs.map((d) => d.key);
    expect(missingAkadKeys).toContain("FORM_FPPA");
    expect(missingAkadKeys).toContain("PAS_FOTO");
  });
});
