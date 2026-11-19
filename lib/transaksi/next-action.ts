// lib/transaksi/next-action.ts
/**
 * Single Source of Truth (SSOT) untuk logika aksi berikutnya (Next Action).
 * Fungsi murni tanpa ketergantungan JSX/React UI.
 */

export type NextActionTone = "neutral" | "warning" | "success" | "danger";

export type NextActionIntent =
  | "open-profile"
  | "go-pemberkasan"
  | "open-ajukan-kpr"
  | "open-catat-akad"
  | "open-ganti-pemohon"
  | "open-catat-pembayaran"
  | "advance-cash"
  | "complete-bast";

export interface NextActionCta {
  label: string;
  intent: NextActionIntent;
}

export interface NextActionResult {
  tone: NextActionTone;
  title: string;
  description: string;
  cta?: NextActionCta;
}

export interface BankApplicationSummary {
  status:
    | "DIAJUKAN"
    | "WAWANCARA"
    | "OTS"
    | "VERIFIKASI"
    | "SP3K"
    | "DITOLAK"
    | "DIBATALKAN"
    | string;
  bankName?: string;
}

export interface NextActionInput {
  canEdit: boolean;
  canManagePayment?: boolean;
  userRole?: string;
  metodeBayar: "KPR" | "CASH_KERAS" | "CASH_TEMPO" | string;
  tahapDetail: string;
  isProfileComplete?: boolean;
  missingDocsCount?: number;
  bankApplications?: BankApplicationSummary[];
  sisaPelunasan?: number;
  isBastFormComplete?: boolean;
  picName?: string;
  tglBast?: string | null;
  tglBatal?: string | null;
}

/**
 * Format nominal Rupiah ringkas untuk teks deskripsi UI.
 */
function formatRupiahText(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Menghitung tindakan berikutnya berdasarkan kondisi transaksi dan hak akses pengguna.
 */
export function getNextAction(input: NextActionInput): NextActionResult {
  const {
    canEdit,
    canManagePayment = false,
    metodeBayar,
    tahapDetail,
    isProfileComplete = true,
    missingDocsCount = 0,
    bankApplications = [],
    sisaPelunasan = 0,
    picName,
  } = input;

  const isKpr = metodeBayar === "KPR";

  // ─── 1. State Terminal: Dibatalkan (BATAL) ───
  if (tahapDetail === "BATAL") {
    return {
      tone: "danger",
      title: "Transaksi Dibatalkan",
      description:
        "Transaksi ini telah dibatalkan. Riwayat alasan pembatalan tercatat pada audit trail transaksi.",
      cta: undefined,
    };
  }

  // ─── 2. State Terminal: Selesai Serah Terima (BAST) ───
  if (tahapDetail === "BAST") {
    return {
      tone: "success",
      title: "Transaksi Selesai — Serah Terima (BAST)",
      description:
        "Unit telah resmi diserahterimakan kepada konsumen. Seluruh tahapan transaksi dan administrasi telah selesai.",
      cta: undefined,
    };
  }

  // ─── 3. Mode Hanya Baca (Read-Only) ───
  // Jika pengguna bukan PIC/Admin (tidak memiliki izin canEdit)
  if (!canEdit) {
    // Pengecualian khusus: Manager yang memiliki hak canManagePayment pada tahap pembayaran
    const isPaymentStage =
      tahapDetail === "PEMBAYARAN_BERTAHAP" ||
      tahapDetail === "PELUNASAN" ||
      tahapDetail === "MENUNGGU_PELUNASAN";

    if (canManagePayment && isPaymentStage && sisaPelunasan > 0) {
      return {
        tone: "warning",
        title: `Menunggu Pembayaran Konsumen (${formatRupiahText(sisaPelunasan)})`,
        description:
          "Sebagai Manajer/Kasir, Anda dapat mencatat mutasi pembayaran yang telah diverifikasi.",
        cta: {
          label: "Catat Pembayaran",
          intent: "open-catat-pembayaran",
        },
      };
    }

    const picLabel = picName ? ` ${picName}` : "";
    return {
      tone: "neutral",
      title: "Mode Pantauan (Hanya Baca)",
      description: `Perubahan tahapan dan mutasi berkas transaksi ini dikelola oleh Marketing PIC${picLabel} atau Administrator.`,
      cta: undefined,
    };
  }

  // ─── 4. Tahap PEMBERKASAN ───
  if (tahapDetail === "PEMBERKASAN") {
    // 4a. KPR: Profil Pemohon Belum Lengkap
    if (isKpr && !isProfileComplete) {
      return {
        tone: "warning",
        title: "Data Pernikahan & Pekerjaan Pemohon Belum Diisi",
        description:
          "Data ini diperlukan untuk menyusun daftar berkas persyaratan wajib yang harus disiapkan konsumen.",
        cta: {
          label: "Lengkapi Data Pemohon",
          intent: "open-profile",
        },
      };
    }

    // 4b. Berkas Wajib Masih Kurang
    if (missingDocsCount > 0) {
      return {
        tone: "warning",
        title: `Masih Ada ${missingDocsCount} Berkas Wajib yang Belum Lengkap`,
        description: isKpr
          ? "Centang berkas fisik yang sudah diterima dari konsumen sebelum mengajukan berkas ke bank mitra."
          : "Centang berkas fisik yang sudah diterima dari konsumen sebelum melanjutkan ke tahap pembayaran.",
        cta: {
          label: "Lengkapi Berkas Persyaratan",
          intent: "go-pemberkasan",
        },
      };
    }

    // 4c. Berkas Lengkap: KPR Siap Diajukan ke Bank
    if (isKpr) {
      return {
        tone: "success",
        title: "Seluruh Berkas Persyaratan KPR Sudah Lengkap",
        description:
          "Konsumen siap diajukan ke bank mitra rekanan untuk memulai proses analisis KPR dan wawancara.",
        cta: {
          label: "Ajukan Berkas ke Bank",
          intent: "open-ajukan-kpr",
        },
      };
    }

    // 4d. Berkas Lengkap: Cash Siap Lanjut ke Pembayaran
    return {
      tone: "success",
      title: "Berkas Persyaratan Lengkap",
      description:
        "Kelengkapan berkas telah diverifikasi. Transaksi dapat dilanjutkan ke tahap pencatatan pembayaran.",
      cta: {
        label: "Lanjut ke Pembayaran",
        intent: "advance-cash",
      },
    };
  }

  // ─── 5. Tahap PROSES_BANK (KPR) ───
  if (isKpr && tahapDetail === "PROSES_BANK") {
    const sp3kSubmissions = bankApplications.filter((b) => b.status === "SP3K");
    const terminalSubmissions = bankApplications.filter(
      (b) => b.status === "DITOLAK" || b.status === "DIBATALKAN"
    );
    const runningSubmissions = bankApplications.filter(
      (b) =>
        b.status === "DIAJUKAN" ||
        b.status === "WAWANCARA" ||
        b.status === "OTS" ||
        b.status === "VERIFIKASI"
    );

    // 5a. Persetujuan Bank Terbit (SP3K)
    if (sp3kSubmissions.length > 0) {
      const bankNames = sp3kSubmissions
        .map((b) => b.bankName)
        .filter(Boolean)
        .join(", ");
      const bankText = bankNames ? ` (${bankNames})` : "";

      return {
        tone: "success",
        title: `Persetujuan Kredit Bank (SP3K) Telah Terbit${bankText}`,
        description:
          "Bank mitra telah menyetujui pembiayaan KPR konsumen. Silakan jadwalkan dan catat akad kredit bersama notaris.",
        cta: {
          label: "Catat Akad Kredit",
          intent: "open-catat-akad",
        },
      };
    }

    // 5b. Seluruh Peluang Pengajuan Ditolak / Dibatalkan
    if (
      bankApplications.length > 0 &&
      terminalSubmissions.length === bankApplications.length
    ) {
      return {
        tone: "danger",
        title: "Seluruh Peluang Pengajuan Bank Pemohon Telah Berakhir",
        description:
          "Semua pengajuan KPR atas nama pemohon saat ini telah ditolak atau dibatalkan. Anda dapat mengganti pemohon KPR untuk memulai pengajuan baru.",
        cta: {
          label: "Ganti Pemohon KPR",
          intent: "open-ganti-pemohon",
        },
      };
    }

    // 5c. Ada Pengajuan Sedang Berjalan di Bank
    if (runningSubmissions.length > 0) {
      return {
        tone: "neutral",
        title: `Berkas Sedang Diproses oleh ${runningSubmissions.length} Bank Mitra`,
        description:
          "Pantau proses verifikasi, wawancara, dan survei bank rekanan. Anda juga dapat mengajukan ke bank rekanan lain secara paralel.",
        cta: {
          label: "Tambah Bank Mitra",
          intent: "open-ajukan-kpr",
        },
      };
    }

    // 5d. Berada di Proses Bank tapi belum mengajukan
    return {
      tone: "warning",
      title: "Belum Ada Pengajuan ke Bank Mitra",
      description:
        "Ajukan berkas konsumen ke bank rekanan untuk memulai proses analisis KPR, wawancara, dan verifikasi.",
      cta: {
        label: "Ajukan ke Bank Mitra",
        intent: "open-ajukan-kpr",
      },
    };
  }

  // ─── 6. Tahap PEMBAYARAN (Cash Keras & Cash Tempo) ───
  if (
    tahapDetail === "PEMBAYARAN_BERTAHAP" ||
    tahapDetail === "PELUNASAN" ||
    tahapDetail === "MENUNGGU_PELUNASAN"
  ) {
    const isLunas = sisaPelunasan === 0;

    // 6a. Belum Lunas
    if (!isLunas) {
      return {
        tone: "warning",
        title: `Menunggu Pembayaran Konsumen (${formatRupiahText(sisaPelunasan)})`,
        description:
          "Catat mutasi transfer atau setoran pembayaran konsumen setelah diverifikasi oleh kasir.",
        cta: {
          label: "Catat Pembayaran",
          intent: "open-catat-pembayaran",
        },
      };
    }

    // 6b. Sudah Lunas di Tahap PELUNASAN
    if (tahapDetail === "PELUNASAN") {
      return {
        tone: "success",
        title: "Pembayaran Unit Telah Lunas 100%",
        description:
          "Kewajiban pembayaran konsumen telah selesai. Silakan jadwalkan dan catat penandatanganan Akta Jual Beli (AJB).",
        cta: {
          label: "Catat Akad Jual Beli (AJB)",
          intent: "open-catat-akad",
        },
      };
    }

    // 6c. Sudah Lunas tapi masih di tahap PEMBAYARAN_BERTAHAP
    return {
      tone: "success",
      title: "Dana Telah Diterima Lunas 100%",
      description:
        "Seluruh tagihan pembayaran konsumen sudah lunas. Konfirmasi pelunasan untuk memindahkan transaksi ke tahap siap akad.",
      cta: {
        label: "Konfirmasi Pelunasan 100%",
        intent: "advance-cash",
      },
    };
  }

  // ─── 7. Tahap AKAD ───
  if (tahapDetail === "AKAD") {
    return {
      tone: "neutral",
      title: "Akad Telah Selesai, Siapkan Serah Terima Unit (BAST)",
      description:
        "Lakukan inspeksi fisik bangunan bersama konsumen dan lengkapi checklist serah terima kunci serta kelayakan unit.",
      cta: {
        label: "Selesaikan Serah Terima (BAST)",
        intent: "complete-bast",
      },
    };
  }

  // Fallback default
  return {
    tone: "neutral",
    title: "Tahap Transaksi Sedang Berjalan",
    description: "Periksa kelengkapan berkas dan progres transaksi konsumen.",
    cta: undefined,
  };
}

