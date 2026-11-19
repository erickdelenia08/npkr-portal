// actions/pemohon.action.ts
"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import {
  tambahPemohonSchema,
  updatePemohonSchema,
  gantiPemohonKprSchema,
  gantiPemohonSchema,
  gantiPembeliSchema,
  gantiPemohonBankSchema,
} from "@/schemas/pemohon.schema";
import {
  StatusPernikahanType,
  StatusPekerjaanType,
} from "@/schemas/transaksi.schema";
import { logActivity } from "@/lib/activity/log";
import { getNextSprNumber } from "@/lib/spr/sequence";

export interface PemohonActionResponse<T = unknown> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
}

/**
 * Validates authentication and authorization for applicant actions:
 * - ADMIN: can manage any transaction.
 * - MARKETING: can only manage transactions where they are the PIC.
 */
async function requireCanManagePemohon(transaksiId: number) {
  const session = await auth();

  if (!session?.user) {
    throw new Error("Silakan login kembali.");
  }

  const userId = Number(session.user.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new Error("Sesi pengguna tidak valid.");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      nama: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    throw new Error("Pengguna tidak aktif atau tidak ditemukan.");
  }

  const trx = await prisma.transaksi.findUnique({
    where: { id: transaksiId },
    select: {
      id: true,
      pic_id: true,
      tahap_detail: true,
      customer_id: true,
      unit: {
        select: {
          id: true,
          blok: true,
        },
      },
      itj: {
        select: {
          lead_id: true,
        },
      },
    },
  });

  if (!trx) {
    throw new Error("Transaksi tidak ditemukan.");
  }

  if (
    trx.tahap_detail === "AKAD" ||
    (trx.tahap_detail as string) === "AKAD_KREDIT" ||
    trx.tahap_detail === "BAST" ||
    trx.tahap_detail === "BATAL"
  ) {
    throw new Error(
      `Pengelolaan pemohon tidak dapat dilakukan pada transaksi berstatus ${trx.tahap_detail}.`
    );
  }

  if (user.role === "ADMIN") {
    return { session, user, trx };
  }

  if (user.role === "MARKETING" && trx.pic_id === user.id) {
    return { session, user, trx };
  }

  throw new Error("Hanya PIC Marketing atau Admin yang berwenang mengelola pemohon transaksi ini.");
}

/**
 * Tambah Pemohon KPR baru pada transaksi.
 */
export async function tambahPemohon(
  rawInput: unknown
): Promise<PemohonActionResponse> {
  try {
    const parsed = tambahPemohonSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data pemohon tidak valid.",
      };
    }

    const input = parsed.data;
    const { user, trx } = await requireCanManagePemohon(input.transaksiId);

    const result = await prisma.$transaction(async (tx) => {
      // 1. Cek NIK duplicate per transaksi
      const cleanNik = input.nik.trim();
      const duplicateNik = await tx.pemohonTransaksi.findUnique({
        where: {
          transaksi_id_nik: {
            transaksi_id: input.transaksiId,
            nik: cleanNik,
          },
        },
      });

      if (duplicateNik) {
        throw new Error("Pemohon dengan NIK ini sudah terdaftar pada transaksi ini.");
      }

      // 2. Hitung urutan berikutnya
      const maxUrutan = await tx.pemohonTransaksi.aggregate({
        where: { transaksi_id: input.transaksiId },
        _max: { urutan: true },
      });
      const nextUrutan = (maxUrutan._max.urutan ?? 0) + 1;

      // 3. Jika diset sebagai primary, nonaktifkan flag is_primary pada pemohon aktif sebelumnya
      if (input.isPrimary) {
        await tx.pemohonTransaksi.updateMany({
          where: {
            transaksi_id: input.transaksiId,
            is_primary: true,
          },
          data: {
            is_primary: false,
            primary_active_transaksi_id: null,
          },
        });
      }

      // 4. Buat record pemohon baru
      const created = await tx.pemohonTransaksi.create({
        data: {
          transaksi_id: input.transaksiId,
          nama: input.nama.trim(),
          nik: cleanNik,
          no_hp: input.noHp?.trim() || null,
          email: input.email?.trim() || null,
          alamat: input.alamat?.trim() || null,
          pekerjaan: input.pekerjaan?.trim() || null,
          status_pernikahan: input.statusPernikahan ?? null,
          status_pekerjaan: input.statusPekerjaan ?? null,
          urutan: nextUrutan,
          is_primary: input.isPrimary ?? false,
          primary_active_transaksi_id: input.isPrimary ? input.transaksiId : null,
          status: "AKTIF",
          created_by_id: user.id,
        },
      });

      // 5. Catat log aktivitas
      await logActivity(tx, {
        entityType: "PEMOHON",
        entityId: created.id,
        action: "PEMOHON_ADDED",
        leadId: trx.itj?.lead_id || null,
        transaksiId: trx.id,
        tahapDetail: trx.tahap_detail,
        actorId: user.id,
        summaryContext: {
          actorName: user.nama,
          pemohonName: created.nama,
          blok: trx.unit.blok,
        },
        after: {
          pemohon_id: created.id,
          nama: created.nama,
          nik: created.nik,
          status: "AKTIF",
          is_primary: created.is_primary,
        },
      });

      return created;
    });

    revalidatePath(`/admin/transaksi/${input.transaksiId}`);
    revalidatePath(`/marketing/transaksi/${input.transaksiId}`);

    return {
      success: true,
      message: `Pemohon ${result.nama} berhasil ditambahkan.`,
      data: result,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Update profil pemohon KPR.
 * Catatan: Snapshot pada PengajuanKPR bersifat immutable dan tidak ikut berubah.
 */
export async function updateProfilPemohon(
  rawInput: unknown
): Promise<PemohonActionResponse> {
  try {
    const parsed = updatePemohonSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data update pemohon tidak valid.",
      };
    }

    const input = parsed.data;
    const { user, trx } = await requireCanManagePemohon(input.transaksiId);

    const result = await prisma.$transaction(async (tx) => {
      const pemohon = await tx.pemohonTransaksi.findUnique({
        where: { id: input.pemohonId },
      });

      if (!pemohon || pemohon.transaksi_id !== input.transaksiId) {
        throw new Error("Pemohon tidak ditemukan atau tidak sesuai dengan transaksi.");
      }

      if (pemohon.status !== "AKTIF") {
        throw new Error("Hanya pemohon dengan status AKTIF yang dapat diperbarui profilnya.");
      }

      // Jika NIK diubah, pastikan tidak duplikat
      if (input.nik && input.nik.trim() !== pemohon.nik) {
        const cleanNik = input.nik.trim();
        const duplicateNik = await tx.pemohonTransaksi.findUnique({
          where: {
            transaksi_id_nik: {
              transaksi_id: input.transaksiId,
              nik: cleanNik,
            },
          },
        });
        if (duplicateNik) {
          throw new Error("Pemohon dengan NIK ini sudah terdaftar pada transaksi ini.");
        }
      }

      const updated = await tx.pemohonTransaksi.update({
        where: { id: input.pemohonId },
        data: {
          nama: input.nama !== undefined ? input.nama.trim() : undefined,
          nik: input.nik !== undefined ? input.nik.trim() : undefined,
          no_hp: input.noHp !== undefined ? (input.noHp?.trim() || null) : undefined,
          email: input.email !== undefined ? (input.email?.trim() || null) : undefined,
          alamat: input.alamat !== undefined ? (input.alamat?.trim() || null) : undefined,
          pekerjaan: input.pekerjaan !== undefined ? (input.pekerjaan?.trim() || null) : undefined,
          status_pernikahan: input.statusPernikahan,
          status_pekerjaan: input.statusPekerjaan,
        },
      });

      await logActivity(tx, {
        entityType: "PEMOHON",
        entityId: updated.id,
        action: "PEMOHON_UPDATED",
        leadId: trx.itj?.lead_id || null,
        transaksiId: trx.id,
        tahapDetail: trx.tahap_detail,
        actorId: user.id,
        summaryContext: {
          actorName: user.nama,
          pemohonName: updated.nama,
          blok: trx.unit.blok,
        },
        before: {
          nama: pemohon.nama,
          nik: pemohon.nik,
          status_pernikahan: pemohon.status_pernikahan,
          status_pekerjaan: pemohon.status_pekerjaan,
        },
        after: {
          nama: updated.nama,
          nik: updated.nik,
          status_pernikahan: updated.status_pernikahan,
          status_pekerjaan: updated.status_pekerjaan,
        },
      });

      return updated;
    });

    revalidatePath(`/admin/transaksi/${input.transaksiId}`);
    revalidatePath(`/marketing/transaksi/${input.transaksiId}`);

    return {
      success: true,
      message: `Profil pemohon ${result.nama} berhasil diperbarui.`,
      data: result,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Ganti Pemohon KPR Transaksi (Strict Business Rules).
 *
 * Aturan Bisnis:
 * 1. Tidak mengubah identitas Customer atau pemilik transaksi.
 * 2. Pemohon lama tidak dihapus, tetap tersimpan sebagai riwayat (status = DIGANTI, is_primary = false).
 * 3. Pemohon baru dibuat sebagai record baru dan menjadi pemohon aktif (status = AKTIF, is_primary = true).
 * 4. Pemohon baru memulai proses KPR dari awal dan dapat diajukan ke beberapa bank.
 * 5. Seluruh pengajuan KPR milik pemohon lama tetap terhubung ke pemohon lama (tidak diubah atau dialihkan).
 * 6. PENGGANTIAN DIIZINKAN APABILA:
 *    - Pemohon yang akan diganti berstatus AKTIF.
 *    - Transaksi belum mencapai tahap final (bukan AKAD, BAST, BATAL).
 *    - Tidak ada pengajuan KPR milik pemohon tersebut yang sedang berjalan (DIAJUKAN, WAWANCARA, OTS, VERIFIKASI, SP3K).
 *    - Jika belum pernah mengajukan ke bank sama sekali (submissions.length === 0), penggantian tetap diperbolehkan.
 *    - Jika sudah pernah mengajukan, seluruh pengajuannya harus sudah berakhir secara final (DITOLAK atau DIBATALKAN).
 * 7. Tidak meminta alasan dari pengguna (sistem mencatat alasan standar audit).
 * 8. Dilarang memilih Customer atau pemohon lama sebagai pemohon baru.
 * 9. Concurrency guard atomik via optimistic locking pada transaksi.version.
 */
export async function gantiPemohonKPR(
  rawInput: unknown
): Promise<PemohonActionResponse> {
  try {
    const parsed = gantiPemohonKprSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data pemohon baru tidak valid.",
      };
    }

    const input = parsed.data;
    const { user } = await requireCanManagePemohon(input.transaksiId);

    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil transaksi saat ini untuk optimistic lock check
      const currentTrx = await tx.transaksi.findUnique({
        where: { id: input.transaksiId },
        select: {
          id: true,
          version: true,
          metode_bayar: true,
          tahap_detail: true,
          unit: { select: { id: true, blok: true } },
          itj: { select: { lead_id: true } },
        },
      });

      if (!currentTrx) {
        throw new Error("Transaksi tidak ditemukan.");
      }

      if (currentTrx.metode_bayar !== "KPR") {
        throw new Error("Penggantian pemohon KPR hanya berlaku untuk metode pembayaran KPR.");
      }

      // 2. Validasi pemohon lama yang akan digantikan
      const pemohonLama = await tx.pemohonTransaksi.findUnique({
        where: { id: input.pemohonLamaId },
      });

      if (!pemohonLama || pemohonLama.transaksi_id !== input.transaksiId) {
        throw new Error("Pemohon lama tidak ditemukan pada transaksi ini.");
      }

      if (pemohonLama.status !== "AKTIF" || !pemohonLama.is_primary) {
        throw new Error("Hanya pemohon aktif periode saat ini yang dapat digantikan.");
      }

      // 3. Validasi pengajuan bank milik pemohon lama
      const applicantSubmissions = await tx.pengajuanKPR.findMany({
        where: {
          transaksi_id: input.transaksiId,
          pemohon_transaksi_id: pemohonLama.id,
        },
        include: {
          bank: true,
        },
      });

      // Periksa apakah masih ada pengajuan yang aktif berjalan
      const runningSubmissions = applicantSubmissions.filter(
        (sub) => sub.status !== "DITOLAK" && sub.status !== "DIBATALKAN"
      );

      if (runningSubmissions.length > 0) {
        const runningBankNames = runningSubmissions.map((s) => s.bank.nama).join(", ");
        throw new Error(
          `Penggantian pemohon belum diizinkan. Masih terdapat pengajuan KPR yang sedang berjalan pada: ${runningBankNames}. Penggantian hanya diperbolehkan apabila seluruh pengajuan bank pemohon saat ini sudah berakhir secara final (Ditolak atau Dibatalkan).`
        );
      }

      // Pastikan tidak ada constraint active_bank_id yang masih terbuka untuk pemohon ini
      const openActiveBank = await tx.pengajuanKPR.findFirst({
        where: {
          transaksi_id: input.transaksiId,
          pemohon_transaksi_id: pemohonLama.id,
          active_bank_id: { not: null },
        },
        include: { bank: true },
      });
      if (openActiveBank) {
        throw new Error(
          `Penggantian pemohon belum diizinkan karena pengajuan pada ${openActiveBank.bank.nama} masih tercatat aktif.`
        );
      }

      // 4. Validasi keunikan NIK pemohon baru pada transaksi ini
      const cleanNikBaru = input.nik.trim();
      const duplicateNik = await tx.pemohonTransaksi.findUnique({
        where: {
          transaksi_id_nik: {
            transaksi_id: input.transaksiId,
            nik: cleanNikBaru,
          },
        },
      });

      if (duplicateNik) {
        throw new Error("Pemohon dengan NIK baru ini sudah terdaftar pada transaksi ini.");
      }

      // 5. Concurrency Guard Atomik via Optimistic Locking (transaksi.version)
      const lockResult = await tx.transaksi.updateMany({
        where: {
          id: input.transaksiId,
          version: currentTrx.version,
        },
        data: {
          version: { increment: 1 },
        },
      });

      if (lockResult.count === 0) {
        throw new Error(
          "Terjadi konflik pembaruan data transaksi (optimistic locking failed). Silakan muat ulang halaman dan coba kembali."
        );
      }

      // 6. Hitung urutan pemohon berikutnya
      const maxUrutan = await tx.pemohonTransaksi.aggregate({
        where: { transaksi_id: input.transaksiId },
        _max: { urutan: true },
      });
      const nextUrutan = (maxUrutan._max.urutan ?? 0) + 1;

      // 7. Nonaktifkan pemohon lama
      await tx.pemohonTransaksi.update({
        where: { id: pemohonLama.id },
        data: {
          status: "DIGANTI",
          is_primary: false,
          primary_active_transaksi_id: null,
        },
      });

      // 8. Buat pemohon baru sebagai pemohon aktif utama
      const pemohonBaru = await tx.pemohonTransaksi.create({
        data: {
          transaksi_id: input.transaksiId,
          nama: input.nama.trim(),
          nik: cleanNikBaru,
          no_hp: input.noHp?.trim() || null,
          email: input.email?.trim() || null,
          alamat: input.alamat?.trim() || null,
          pekerjaan: input.pekerjaan?.trim() || null,
          status_pernikahan: input.statusPernikahan ?? null,
          status_pekerjaan: input.statusPekerjaan ?? null,
          urutan: nextUrutan,
          is_primary: true,
          primary_active_transaksi_id: input.transaksiId,
          status: "AKTIF",
          created_by_id: user.id,
        },
      });

      // 9. Periksa apakah transaksi memiliki SPR aktif; jika ada, re-issue SPR dengan snapshot pemohon baru
      const existingActiveSpr = await tx.spr.findUnique({
        where: { active_transaksi_id: input.transaksiId },
      });

      if (existingActiveSpr) {
        await tx.spr.update({
          where: { id: existingActiveSpr.id },
          data: {
            status: "DIGANTIKAN",
            active_transaksi_id: null,
          },
        });

        const tanggalTerbit = new Date();
        const { nomorSpr } = await getNextSprNumber(tx, tanggalTerbit);

        const newSpr = await tx.spr.create({
          data: {
            nomor_spr: nomorSpr,
            transaksi_id: input.transaksiId,
            pemohon_id: pemohonBaru.id,
            status: "AKTIF",
            active_transaksi_id: input.transaksiId,
            tanggal_terbit: tanggalTerbit,

            nama_pemohon: pemohonBaru.nama,
            nik_pemohon: pemohonBaru.nik,
            no_hp_pemohon: pemohonBaru.no_hp,
            alamat_pemohon: pemohonBaru.alamat,
            tempat_lahir_pemohon: existingActiveSpr.tempat_lahir_pemohon,
            tgl_lahir_pemohon: existingActiveSpr.tgl_lahir_pemohon,
            pekerjaan_pemohon: pemohonBaru.pekerjaan,

            nama_pembeli: existingActiveSpr.nama_pembeli,
            nik_pembeli: existingActiveSpr.nik_pembeli,

            unit_id: existingActiveSpr.unit_id,
            blok: existingActiveSpr.blok,
            nomor_unit: existingActiveSpr.nomor_unit,
            nama_tipe: existingActiveSpr.nama_tipe,
            kategori_tipe: existingActiveSpr.kategori_tipe,
            luas_bangunan: existingActiveSpr.luas_bangunan,
            luas_tanah: existingActiveSpr.luas_tanah,
            harga_deal: existingActiveSpr.harga_deal,
            target_dp: existingActiveSpr.target_dp,
            target_itj: existingActiveSpr.target_itj,
            plafond_kpr: existingActiveSpr.plafond_kpr,
            tenor_bulan: existingActiveSpr.tenor_bulan,

            created_by_id: user.id,
          },
        });

        await logActivity(tx, {
          entityType: "SPR",
          entityId: newSpr.id,
          action: "SPR_REPLACED",
          leadId: currentTrx.itj?.lead_id || null,
          transaksiId: currentTrx.id,
          tahapDetail: currentTrx.tahap_detail,
          actorId: user.id,
          summaryContext: {
            actorName: user.nama,
            nomorSpr: newSpr.nomor_spr,
            blok: currentTrx.unit.blok,
            alasan: "Penggantian Pemohon KPR",
          },
          before: { nomor_spr: existingActiveSpr.nomor_spr, status: "AKTIF" },
          after: { nomor_spr: newSpr.nomor_spr, status: "AKTIF" },
        });
      }

      // 10. Catat di RiwayatPemohonTransaksi (level transaksi, pengajuan_lama/baru bernilai null)
      await tx.riwayatPemohonTransaksi.create({
        data: {
          transaksi_id: input.transaksiId,
          pemohon_lama_id: pemohonLama.id,
          pemohon_baru_id: pemohonBaru.id,
          bank_id: null,
          pengajuan_lama_id: null,
          pengajuan_baru_id: null,
          alasan:
            applicantSubmissions.length > 0
              ? "Penggantian pemohon KPR (seluruh peluang pengajuan bank pemohon sebelumnya telah berakhir)"
              : "Penggantian pemohon KPR sebelum pengajuan berkas ke bank",
          actor_id: user.id,
        },
      });

      // 11. Catat aktivitas audit trail
      await logActivity(tx, {
        entityType: "PEMOHON",
        entityId: pemohonBaru.id,
        action: "PEMOHON_REPLACED",
        leadId: currentTrx.itj?.lead_id || null,
        transaksiId: currentTrx.id,
        tahapDetail: currentTrx.tahap_detail,
        actorId: user.id,
        summaryContext: {
          actorName: user.nama,
          oldPemohonName: pemohonLama.nama,
          newPemohonName: pemohonBaru.nama,
          blok: currentTrx.unit.blok,
          alasan: "Penggantian pemohon KPR transaksi",
        },
        before: {
          pemohon_lama_id: pemohonLama.id,
          nama_pemohon_lama: pemohonLama.nama,
          status_pemohon_lama: "AKTIF",
        },
        after: {
          pemohon_baru_id: pemohonBaru.id,
          nama_pemohon_baru: pemohonBaru.nama,
          status_pemohon_baru: "AKTIF",
        },
      });

      return { pemohonLama, pemohonBaru };
    });

    revalidatePath(`/admin/transaksi/${input.transaksiId}`);
    revalidatePath(`/marketing/transaksi/${input.transaksiId}`);
    revalidatePath(`/manager/transaksi/${input.transaksiId}`);

    return {
      success: true,
      message: `Pemohon KPR berhasil diganti dari ${result.pemohonLama.nama} ke ${result.pemohonBaru.nama}. Pemohon baru memulai tahapan KPR dari awal.`,
      data: result,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Ganti Pemohon Utama.
 * - Pemohon lama ditandai status DIGANTI dan is_primary = false.
 * - Pemohon baru dibuat dengan urutan baru, is_primary = true, status AKTIF.
 * - Riwayat dicatat pada RiwayatPemohonTransaksi secara atomik.
 * - Catatan: Pembeli (Customer) transaksi tidak berubah.
 */
export async function gantiPemohonUtama(
  rawInput: unknown
): Promise<PemohonActionResponse> {
  try {
    const parsed = gantiPemohonSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data penggantian pemohon tidak valid.",
      };
    }

    const input = parsed.data;
    const { user, trx } = await requireCanManagePemohon(input.transaksiId);

    const result = await prisma.$transaction(async (tx) => {
      const pemohonLama = await tx.pemohonTransaksi.findUnique({
        where: { id: input.pemohonLamaId },
      });

      if (!pemohonLama || pemohonLama.transaksi_id !== input.transaksiId) {
        throw new Error("Pemohon lama tidak ditemukan atau tidak sesuai dengan transaksi.");
      }

      if (pemohonLama.status !== "AKTIF") {
        throw new Error("Hanya pemohon dengan status AKTIF yang dapat digantikan.");
      }

      const cleanNikBaru = input.nik.trim();
      const duplicateNik = await tx.pemohonTransaksi.findUnique({
        where: {
          transaksi_id_nik: {
            transaksi_id: input.transaksiId,
            nik: cleanNikBaru,
          },
        },
      });

      if (duplicateNik) {
        throw new Error("Pemohon dengan NIK baru ini sudah terdaftar pada transaksi ini.");
      }

      // Hitung urutan berikutnya
      const maxUrutan = await tx.pemohonTransaksi.aggregate({
        where: { transaksi_id: input.transaksiId },
        _max: { urutan: true },
      });
      const nextUrutan = (maxUrutan._max.urutan ?? 0) + 1;

      // 1. Nonaktifkan pemohon lama
      await tx.pemohonTransaksi.update({
        where: { id: pemohonLama.id },
        data: {
          status: "DIGANTI",
          is_primary: false,
        },
      });

      // 2. Buat pemohon baru sebagai primary
      const pemohonBaru = await tx.pemohonTransaksi.create({
        data: {
          transaksi_id: input.transaksiId,
          nama: input.nama.trim(),
          nik: cleanNikBaru,
          no_hp: input.noHp?.trim() || null,
          email: input.email?.trim() || null,
          alamat: input.alamat?.trim() || null,
          pekerjaan: input.pekerjaan?.trim() || null,
          status_pernikahan: input.statusPernikahan ?? null,
          status_pekerjaan: input.statusPekerjaan ?? null,
          urutan: nextUrutan,
          is_primary: true,
          status: "AKTIF",
          created_by_id: user.id,
        },
      });

      // 3. Catat di RiwayatPemohonTransaksi
      await tx.riwayatPemohonTransaksi.create({
        data: {
          transaksi_id: input.transaksiId,
          pemohon_lama_id: pemohonLama.id,
          pemohon_baru_id: pemohonBaru.id,
          alasan: input.alasan.trim(),
          actor_id: user.id,
        },
      });

      // 4. Log aktivitas
      await logActivity(tx, {
        entityType: "PEMOHON",
        entityId: pemohonBaru.id,
        action: "PEMOHON_REPLACED",
        leadId: trx.itj?.lead_id || null,
        transaksiId: trx.id,
        tahapDetail: trx.tahap_detail,
        actorId: user.id,
        summaryContext: {
          actorName: user.nama,
          oldPemohonName: pemohonLama.nama,
          newPemohonName: pemohonBaru.nama,
          blok: trx.unit.blok,
          alasan: input.alasan.trim(),
        },
        before: {
          pemohon_lama_id: pemohonLama.id,
          nama_pemohon_lama: pemohonLama.nama,
        },
        after: {
          pemohon_baru_id: pemohonBaru.id,
          nama_pemohon_baru: pemohonBaru.nama,
          alasan: input.alasan.trim(),
        },
      });

      return { pemohonLama, pemohonBaru };
    });

    revalidatePath(`/admin/transaksi/${input.transaksiId}`);
    revalidatePath(`/marketing/transaksi/${input.transaksiId}`);

    return {
      success: true,
      message: `Pemohon utama berhasil diganti dari ${result.pemohonLama.nama} ke ${result.pemohonBaru.nama}.`,
      data: result,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * @deprecated Fitur penggantian pemohon per-bank dipertahankan untuk backward compatibility.
 * Gunakan `gantiPemohonKPR` untuk alur penggantian pemohon global pada level transaksi.
 */
export async function gantiPemohonPengajuanBank(
  rawInput: unknown
): Promise<PemohonActionResponse> {
  try {
    const parsed = gantiPemohonBankSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data penggantian pemohon tidak valid.",
      };
    }

    const input = parsed.data;
    const { user, trx } = await requireCanManagePemohon(input.transaksiId);

    const result = await prisma.$transaction(async (tx) => {
      const oldPengajuan = await tx.pengajuanKPR.findUnique({
        where: { id: input.pengajuanLamaId },
        include: {
          bank: true,
          pemohon_transaksi: true,
        },
      });

      if (!oldPengajuan || oldPengajuan.transaksi_id !== input.transaksiId) {
        throw new Error("Pengajuan KPR lama tidak ditemukan pada transaksi ini.");
      }

      if (oldPengajuan.status !== "DITOLAK" && oldPengajuan.status !== "DIBATALKAN") {
        throw new Error(
          `Penggantian pemohon per-bank hanya dapat dilakukan untuk pengajuan bank yang berstatus DITOLAK atau DIBATALKAN (status saat ini: ${oldPengajuan.status}).`
        );
      }

      const activeBank = await tx.pengajuanKPR.findFirst({
        where: {
          transaksi_id: input.transaksiId,
          bank_id: oldPengajuan.bank_id,
          active_bank_id: { not: null },
        },
      });

      if (activeBank) {
        throw new Error("Bank sudah memiliki pengajuan KPR aktif.");
      }

      let pemohonBaruId = input.pemohonBaruId;
      let pemohonBaruRecord: {
        id: number;
        transaksi_id: number;
        nama: string;
        nik: string;
        pekerjaan: string | null;
        status_pernikahan: StatusPernikahanType | null;
        status_pekerjaan: StatusPekerjaanType | null;
      } | null = null;

      if (pemohonBaruId) {
        const found = await tx.pemohonTransaksi.findUnique({
          where: { id: pemohonBaruId },
        });

        if (!found || found.transaksi_id !== input.transaksiId) {
          throw new Error("Pemohon baru tidak ditemukan pada transaksi ini.");
        }

        pemohonBaruRecord = {
          id: found.id,
          transaksi_id: found.transaksi_id,
          nama: found.nama,
          nik: found.nik,
          pekerjaan: found.pekerjaan,
          status_pernikahan: found.status_pernikahan as StatusPernikahanType | null,
          status_pekerjaan: found.status_pekerjaan as StatusPekerjaanType | null,
        };
      } else if (input.dataPemohonBaru) {
        const cleanNik = input.dataPemohonBaru.nik.trim();
        const existingNik = await tx.pemohonTransaksi.findUnique({
          where: {
            transaksi_id_nik: {
              transaksi_id: input.transaksiId,
              nik: cleanNik,
            },
          },
        });

        if (existingNik) {
          throw new Error("Pemohon dengan NIK ini sudah terdaftar pada transaksi ini.");
        }

        const maxUrutan = await tx.pemohonTransaksi.aggregate({
          where: { transaksi_id: input.transaksiId },
          _max: { urutan: true },
        });
        const nextUrutan = (maxUrutan._max.urutan ?? 0) + 1;

        const created = await tx.pemohonTransaksi.create({
          data: {
            transaksi_id: input.transaksiId,
            nama: input.dataPemohonBaru.nama.trim(),
            nik: cleanNik,
            no_hp: input.dataPemohonBaru.noHp?.trim() || null,
            email: input.dataPemohonBaru.email?.trim() || null,
            alamat: input.dataPemohonBaru.alamat?.trim() || null,
            pekerjaan: input.dataPemohonBaru.pekerjaan?.trim() || null,
            status_pernikahan: input.dataPemohonBaru.statusPernikahan ?? null,
            status_pekerjaan: input.dataPemohonBaru.statusPekerjaan ?? null,
            urutan: nextUrutan,
            is_primary: false,
            status: "AKTIF",
            created_by_id: user.id,
          },
        });

        pemohonBaruRecord = {
          id: created.id,
          transaksi_id: created.transaksi_id,
          nama: created.nama,
          nik: created.nik,
          pekerjaan: created.pekerjaan,
          status_pernikahan: created.status_pernikahan as StatusPernikahanType | null,
          status_pekerjaan: created.status_pekerjaan as StatusPekerjaanType | null,
        };
        pemohonBaruId = created.id;
      }

      if (!pemohonBaruRecord || !pemohonBaruId) {
        throw new Error("Data pemohon baru tidak valid.");
      }

      const lastPengajuan = await tx.pengajuanKPR.findFirst({
        where: { transaksi_id: input.transaksiId },
        orderBy: { nomor_pengajuan: "desc" },
        select: { nomor_pengajuan: true },
      });
      const nextNomorPengajuan = (lastPengajuan?.nomor_pengajuan ?? 0) + 1;

      const newPengajuan = await tx.pengajuanKPR.create({
        data: {
          transaksi_id: input.transaksiId,
          bank_id: oldPengajuan.bank_id,
          pemohon_transaksi_id: pemohonBaruId,
          nomor_pengajuan: nextNomorPengajuan,
          status: "DIAJUKAN",
          active_bank_id: oldPengajuan.bank_id,
          nama_pemohon_snapshot: pemohonBaruRecord.nama,
          nik_pemohon_snapshot: pemohonBaruRecord.nik,
          pekerjaan_pemohon_snapshot: pemohonBaruRecord.pekerjaan,
          status_pernikahan_snapshot: pemohonBaruRecord.status_pernikahan,
          status_pekerjaan_snapshot: pemohonBaruRecord.status_pekerjaan,
          catatan: input.catatanPengajuan?.trim() || null,
        },
        include: {
          bank: true,
        },
      });

      await tx.pengajuanKPRLog.create({
        data: {
          pengajuan_id: newPengajuan.id,
          status_sesudah: "DIAJUKAN",
          catatan: input.alasan.trim(),
          actor_id: user.id,
        },
      });

      await tx.riwayatPemohonTransaksi.create({
        data: {
          transaksi_id: input.transaksiId,
          pemohon_lama_id: oldPengajuan.pemohon_transaksi_id,
          pemohon_baru_id: pemohonBaruId,
          bank_id: oldPengajuan.bank_id,
          pengajuan_lama_id: oldPengajuan.id,
          pengajuan_baru_id: newPengajuan.id,
          alasan: input.alasan.trim(),
          actor_id: user.id,
        },
      });

      await logActivity(tx, {
        entityType: "PENGAJUAN_KPR",
        entityId: newPengajuan.id,
        action: "KPR_SUBMITTED",
        leadId: trx.itj?.lead_id || null,
        transaksiId: trx.id,
        tahapDetail: trx.tahap_detail,
        actorId: user.id,
        summaryContext: {
          actorName: user.nama,
          bankName: oldPengajuan.bank.nama,
          nomorPengajuan: newPengajuan.nomor_pengajuan,
          blok: trx.unit.blok,
        },
        after: {
          pengajuan_id: newPengajuan.id,
          bank_id: oldPengajuan.bank_id,
          status: "DIAJUKAN",
          pemohon_id: pemohonBaruId,
        },
      });

      return { oldPengajuan, newPengajuan, pemohonBaru: pemohonBaruRecord };
    });

    revalidatePath(`/admin/transaksi/${input.transaksiId}`);
    revalidatePath(`/marketing/transaksi/${input.transaksiId}`);

    return {
      success: true,
      message: `Pengajuan KPR pada ${result.newPengajuan.bank.nama} berhasil diajukan ulang menggunakan profil ${result.pemohonBaru.nama}.`,
      data: result,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Ganti Pembeli Transaksi (Customer).
 * Aturan Bisnis: STRICTLY ADMIN ONLY.
 */
export async function gantiPembeliTransaksi(
  rawInput: unknown
): Promise<PemohonActionResponse> {
  try {
    const session = await auth();
    if (!session?.user) {
      throw new Error("Silakan login kembali.");
    }

    const userId = Number(session.user.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("Sesi pengguna tidak valid.");
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, nama: true, isActive: true },
    });

    if (!user || !user.isActive) {
      throw new Error("Pengguna tidak aktif atau tidak ditemukan.");
    }

    if (user.role !== "ADMIN") {
      throw new Error("Hanya Administrator yang berhak melakukan penggantian pembeli transaksi.");
    }

    const parsed = gantiPembeliSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data penggantian pembeli tidak valid.",
      };
    }

    const input = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      const trx = await tx.transaksi.findUnique({
        where: { id: input.transaksiId },
        include: {
          customer: true,
          unit: true,
          itj: true,
        },
      });

      if (!trx) {
        throw new Error("Transaksi tidak ditemukan.");
      }

      if (
        trx.tahap_detail === "AKAD" ||
        (trx.tahap_detail as string) === "AKAD_KREDIT" ||
        trx.tahap_detail === "BAST" ||
        trx.tahap_detail === "BATAL"
      ) {
        throw new Error(
          `Penggantian pembeli tidak dapat dilakukan pada transaksi berstatus ${trx.tahap_detail}.`
        );
      }

      if (trx.customer_id === input.pembeliBaruId) {
        throw new Error("Pembeli baru sama dengan pembeli transaksi saat ini.");
      }

      const pembeliBaru = await tx.customer.findUnique({
        where: { id: input.pembeliBaruId },
      });

      if (!pembeliBaru) {
        throw new Error("Data pembeli baru tidak ditemukan di database.");
      }

      // 1. Update customer_id di transaksi
      await tx.transaksi.update({
        where: { id: trx.id },
        data: {
          customer_id: pembeliBaru.id,
          version: { increment: 1 },
        },
      });

      // 2. Catat riwayat perubahan pembeli
      await tx.riwayatPembeliTransaksi.create({
        data: {
          transaksi_id: trx.id,
          pembeli_lama_id: trx.customer_id,
          pembeli_baru_id: pembeliBaru.id,
          alasan: input.alasan.trim(),
          actor_id: user.id,
        },
      });

      // 3. Log aktivitas
      await logActivity(tx, {
        entityType: "PEMBELI",
        entityId: pembeliBaru.id,
        action: "PEMBELI_CHANGED",
        leadId: trx.itj?.lead_id || null,
        transaksiId: trx.id,
        tahapDetail: trx.tahap_detail,
        actorId: user.id,
        summaryContext: {
          actorName: user.nama,
          oldBuyerName: trx.customer.nama_ktp,
          newBuyerName: pembeliBaru.nama_ktp,
          blok: trx.unit.blok,
          alasan: input.alasan.trim(),
        },
        before: {
          customer_id: trx.customer_id,
          nama: trx.customer.nama_ktp,
        },
        after: {
          customer_id: pembeliBaru.id,
          nama: pembeliBaru.nama_ktp,
          alasan: input.alasan.trim(),
        },
      });

      return { pembeliLama: trx.customer, pembeliBaru };
    });

    revalidatePath(`/admin/transaksi/${input.transaksiId}`);
    revalidatePath(`/marketing/transaksi/${input.transaksiId}`);

    return {
      success: true,
      message: `Pembeli transaksi berhasil diganti dari ${result.pembeliLama.nama_ktp} ke ${result.pembeliBaru.nama_ktp}.`,
      data: result,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

