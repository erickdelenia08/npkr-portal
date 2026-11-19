// actions/unit-change.action.ts
"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { gantiUnitSchema, swapUnitSchema } from "@/schemas/unit-change.schema";
import { getNextSprNumber } from "@/lib/spr/sequence";
import { logActivity } from "@/lib/activity/log";
import { Prisma } from "@/generated/prisma/client";

export interface UnitChangeActionResponse<T = unknown> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
}

const TERMINAL_OR_LOCKED_STAGES = ["AKAD", "AKAD_KREDIT", "AJB", "BAST", "BATAL"];

/**
 * Pergantian Unit (Ganti Unit) untuk satu transaksi.
 *
 * Aturan Bisnis & Validasi:
 * 1. Hanya Admin, Manager, atau PIC Marketing terkait.
 * 2. Transaksi tidak boleh dalam tahap terminal/akad/bast/batal.
 * 3. STRICT GUARD: Tidak boleh ada pengajuan KPR berstatus 'SP3K' pada transaksi ini (semua bank & pemohon).
 * 4. Unit baru harus berstatus AVAILABLE dan tidak terikat pada active_unit_id manapun.
 * 5. Unit lama diubah menjadi AVAILABLE, unit baru menjadi BOOKED.
 * 6. Jika transaksi telah memiliki SPR AKTIF, SPR lama dijadikan DIGANTIKAN dan diterbitkan SPR baru secara otomatis.
 * 7. Dicatat dalam RiwayatUnitTransaksi dan ActivityLog.
 */
export async function gantiUnitTransaksi(rawInput: unknown): Promise<UnitChangeActionResponse> {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Silakan login kembali." };
    }

    const userId = Number(session.user.id);
    const role = session.user.role;
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return { success: false, error: "Sesi pengguna tidak valid." };
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, nama: true, role: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return { success: false, error: "Pengguna tidak aktif atau tidak ditemukan." };
    }

    const parsed = gantiUnitSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Input pergantian unit tidak valid.",
      };
    }

    const { transaksiId, unitBaruId, alasan } = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil transaksi saat ini
      const trx = await tx.transaksi.findUnique({
        where: { id: transaksiId },
        include: {
          customer: true,
          unit: {
            include: { tipe: true },
          },
          itj: { select: { lead_id: true, tenor: true } },
          pengajuan_kpr: {
            select: { id: true, status: true, bank: { select: { nama: true } } },
          },
        },
      });

      if (!trx) {
        throw new Error("Transaksi tidak ditemukan.");
      }

      const canManage =
        role === "ADMIN" || role === "MANAGER" || (role === "MARKETING" && trx.pic_id === userId);
      if (!canManage) {
        throw new Error("Anda tidak memiliki wewenang untuk mengubah unit pada transaksi ini.");
      }

      if (TERMINAL_OR_LOCKED_STAGES.includes(trx.tahap_detail)) {
        throw new Error(
          `Pergantian unit tidak dapat dilakukan pada transaksi berstatus ${trx.tahap_detail}.`
        );
      }

      if (trx.unit_id === unitBaruId) {
        throw new Error("Unit baru yang dipilih sama dengan unit transaksi saat ini.");
      }

      // 2. STRICT SP3K GUARD
      const hasSp3k = trx.pengajuan_kpr.some((p) => p.status === "SP3K");
      if (hasSp3k) {
        throw new Error(
          "Pergantian unit tidak diperbolehkan karena transaksi ini telah memiliki persetujuan bank (SP3K). Batalkan SP3K terlebih dahulu jika ingin mengganti unit."
        );
      }

      // 3. Validasi Unit Baru
      const unitBaru = await tx.masterUnit.findUnique({
        where: { id: unitBaruId },
        include: { tipe: true },
      });

      if (!unitBaru) {
        throw new Error("Unit baru tidak ditemukan di database.");
      }

      if (unitBaru.status_unit !== "AVAILABLE") {
        throw new Error(`Unit ${unitBaru.blok} tidak tersedia (status saat ini: ${unitBaru.status_unit}).`);
      }

      const unitBaruActiveInTrx = await tx.transaksi.findFirst({
        where: { active_unit_id: unitBaruId },
      });
      if (unitBaruActiveInTrx) {
        throw new Error(`Unit ${unitBaru.blok} sedang digunakan oleh transaksi aktif lain.`);
      }

      const unitLama = trx.unit;

      // 4. Concurrency Guard (Optimistic Locking via version)
      const lockResult = await tx.transaksi.updateMany({
        where: {
          id: transaksiId,
          version: trx.version,
        },
        data: {
          unit_id: unitBaruId,
          active_unit_id: unitBaruId,
          version: { increment: 1 },
        },
      });

      if (lockResult.count === 0) {
        throw new Error("Terjadi konflik pembaruan data transaksi. Silakan muat ulang dan coba kembali.");
      }

      // 5. Update status unit: unit lama menjadi AVAILABLE, unit baru menjadi BOOKED
      await tx.masterUnit.update({
        where: { id: unitLama.id },
        data: { status_unit: "AVAILABLE" },
      });

      await tx.masterUnit.update({
        where: { id: unitBaru.id },
        data: { status_unit: "BOOKED" },
      });

      // 6. Catat riwayat pergantian unit
      await tx.riwayatUnitTransaksi.create({
        data: {
          transaksi_id: transaksiId,
          unit_lama_id: unitLama.id,
          unit_baru_id: unitBaru.id,
          jenis: "GANTI_UNIT",
          swap_ref: null,
          alasan: alasan.trim(),
          actor_id: user.id,
        },
      });

      // 7. Penanganan SPR: jika transaksi memiliki SPR aktif, re-issue SPR dengan snapshot unit baru
      const activeSpr = await tx.spr.findUnique({
        where: { active_transaksi_id: transaksiId },
      });

      let newSprCreated = null;
      if (activeSpr) {
        await tx.spr.update({
          where: { id: activeSpr.id },
          data: {
            status: "DIGANTIKAN",
            active_transaksi_id: null,
          },
        });

        const tanggalTerbit = new Date();
        const { nomorSpr } = await getNextSprNumber(tx, tanggalTerbit);

        newSprCreated = await tx.spr.create({
          data: {
            nomor_spr: nomorSpr,
            transaksi_id: transaksiId,
            pemohon_id: activeSpr.pemohon_id,
            status: "AKTIF",
            active_transaksi_id: transaksiId,
            tanggal_terbit: tanggalTerbit,

            nama_pemohon: activeSpr.nama_pemohon,
            nik_pemohon: activeSpr.nik_pemohon,
            no_hp_pemohon: activeSpr.no_hp_pemohon,
            alamat_pemohon: activeSpr.alamat_pemohon,
            tempat_lahir_pemohon: activeSpr.tempat_lahir_pemohon,
            tgl_lahir_pemohon: activeSpr.tgl_lahir_pemohon,
            pekerjaan_pemohon: activeSpr.pekerjaan_pemohon,

            nama_pembeli: activeSpr.nama_pembeli,
            nik_pembeli: activeSpr.nik_pembeli,

            unit_id: unitBaru.id,
            blok: unitBaru.blok,
            nomor_unit: String(unitBaru.blok_nomor),
            nama_tipe: unitBaru.tipe.nama_tipe,
            kategori_tipe: unitBaru.tipe.kategori,
            luas_bangunan: unitBaru.tipe.luas_bangunan,
            luas_tanah: unitBaru.tipe.luas_tanah,
            harga_deal: trx.harga_deal,
            target_dp: trx.target_dp,
            target_itj: trx.target_itj,
            plafond_kpr: Number(trx.harga_deal) - Number(trx.target_dp),
            tenor_bulan: trx.itj?.tenor ? Number(trx.itj.tenor) : null,

            created_by_id: user.id,
          },
        });

        await logActivity(tx, {
          entityType: "SPR",
          entityId: newSprCreated.id,
          action: "SPR_REPLACED",
          leadId: trx.itj?.lead_id || null,
          transaksiId: trx.id,
          tahapDetail: trx.tahap_detail,
          actorId: user.id,
          summaryContext: {
            actorName: user.nama,
            nomorSpr: newSprCreated.nomor_spr,
            oldBlok: unitLama.blok,
            newBlok: unitBaru.blok,
            alasan: `Pergantian unit dari ${unitLama.blok} ke ${unitBaru.blok}: ${alasan.trim()}`,
          },
          before: { nomor_spr: activeSpr.nomor_spr, blok: unitLama.blok },
          after: { nomor_spr: newSprCreated.nomor_spr, blok: unitBaru.blok },
        });
      }

      // 8. Log aktivitas UNIT_CHANGED
      await logActivity(tx, {
        entityType: "UNIT",
        entityId: unitBaru.id,
        action: "UNIT_CHANGED",
        leadId: trx.itj?.lead_id || null,
        transaksiId: trx.id,
        tahapDetail: trx.tahap_detail,
        actorId: user.id,
        summaryContext: {
          actorName: user.nama,
          oldBlok: unitLama.blok,
          newBlok: unitBaru.blok,
          alasan: alasan.trim(),
        },
        before: { unit_id: unitLama.id, blok: unitLama.blok },
        after: { unit_id: unitBaru.id, blok: unitBaru.blok },
      });

      return { unitLama, unitBaru, newSprCreated };
    });

    revalidatePath(`/admin/transaksi/${transaksiId}`);
    revalidatePath(`/marketing/transaksi/${transaksiId}`);
    revalidatePath(`/manager/transaksi/${transaksiId}`);
    revalidatePath("/manager/spr");
    revalidatePath("/admin/unit");
    revalidatePath("/manager/unit");

    return {
      success: true,
      message: `Pergantian unit dari ${result.unitLama.blok} ke ${result.unitBaru.blok} berhasil diproses.${
        result.newSprCreated ? ` SPR baru nomor ${result.newSprCreated.nomor_spr} telah diterbitkan.` : ""
      }`,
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
 * Unit Swap (Swap Unit Antar Transaksi).
 *
 * Aturan Bisnis & Validasi:
 * 1. STRICT AUTHORIZATION: Hanya ADMIN atau MANAGER.
 * 2. Kedua transaksi harus aktif dan tidak dalam tahap terminal/akad/bast/batal.
 * 3. STRICT SP3K GUARD: Kedua transaksi TIDAK BOLEH memiliki pengajuan KPR berstatus 'SP3K'.
 * 4. Algoritma pertukaran bebas tabrakan (collision-free):
 *    - Transaksi A diset active_unit_id = null sementara.
 *    - Transaksi B diupdate unit_id dan active_unit_id ke Unit A.
 *    - Transaksi A diupdate unit_id dan active_unit_id ke Unit B.
 * 5. Kedua unit tetap berstatus 'BOOKED'.
 * 6. Dicatat 2 riwayat RiwayatUnitTransaksi yang saling terhubung dengan shared 'swap_ref'.
 * 7. SPR aktif pada masing-masing transaksi (jika ada) digantikan dan diterbitkan ulang dengan snapshot unit baru.
 */
export async function swapUnitTransaksi(rawInput: unknown): Promise<UnitChangeActionResponse> {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Silakan login kembali." };
    }

    const userId = Number(session.user.id);
    const role = session.user.role;
    if (role !== "ADMIN" && role !== "MANAGER") {
      return { success: false, error: "Hanya Admin dan Manager yang berhak melakukan swap unit antar transaksi." };
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, nama: true, role: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return { success: false, error: "Pengguna tidak aktif atau tidak ditemukan." };
    }

    const parsed = swapUnitSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Input swap unit tidak valid.",
      };
    }

    const { transaksiAId, transaksiBId, alasan } = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil data Transaksi A dan Transaksi B
      const [trxA, trxB] = await Promise.all([
        tx.transaksi.findUnique({
          where: { id: transaksiAId },
          include: {
            customer: true,
            unit: { include: { tipe: true } },
            itj: { select: { lead_id: true, tenor: true } },
            pengajuan_kpr: { select: { id: true, status: true, bank: { select: { nama: true } } } },
          },
        }),
        tx.transaksi.findUnique({
          where: { id: transaksiBId },
          include: {
            customer: true,
            unit: { include: { tipe: true } },
            itj: { select: { lead_id: true, tenor: true } },
            pengajuan_kpr: { select: { id: true, status: true, bank: { select: { nama: true } } } },
          },
        }),
      ]);

      if (!trxA || !trxB) {
        throw new Error("Salah satu atau kedua transaksi tidak ditemukan.");
      }

      if (TERMINAL_OR_LOCKED_STAGES.includes(trxA.tahap_detail)) {
        throw new Error(`Transaksi A (${trxA.unit.blok}) berada dalam tahap ${trxA.tahap_detail} dan tidak dapat di-swap.`);
      }

      if (TERMINAL_OR_LOCKED_STAGES.includes(trxB.tahap_detail)) {
        throw new Error(`Transaksi B (${trxB.unit.blok}) berada dalam tahap ${trxB.tahap_detail} dan tidak dapat di-swap.`);
      }

      // 2. STRICT SP3K GUARD pada kedua transaksi
      if (trxA.pengajuan_kpr.some((p) => p.status === "SP3K")) {
        throw new Error(
          `Transaksi A (${trxA.unit.blok}) telah memiliki SP3K. Swap unit tidak diperbolehkan.`
        );
      }

      if (trxB.pengajuan_kpr.some((p) => p.status === "SP3K")) {
        throw new Error(
          `Transaksi B (${trxB.unit.blok}) telah memiliki SP3K. Swap unit tidak diperbolehkan.`
        );
      }

      const unitA = trxA.unit;
      const unitB = trxB.unit;

      if (unitA.id === unitB.id) {
        throw new Error("Kedua transaksi memiliki unit yang sama. Swap tidak dapat dilakukan.");
      }

      // 3. Collision-Free Swap via 2-Phase Optimistic Update
      // Phase 1: Lepaskan active_unit_id transaksi A sementara ke null untuk menghindari benturan @unique
      const lockA1 = await tx.transaksi.updateMany({
        where: { id: trxA.id, version: trxA.version },
        data: { active_unit_id: null },
      });

      if (lockA1.count === 0) {
        throw new Error("Konflik concurrency pada Transaksi A. Silakan coba kembali.");
      }

      // Phase 2: Update Transaksi B ke Unit A
      const lockB = await tx.transaksi.updateMany({
        where: { id: trxB.id, version: trxB.version },
        data: {
          unit_id: unitA.id,
          active_unit_id: unitA.id,
          version: { increment: 1 },
        },
      });

      if (lockB.count === 0) {
        throw new Error("Konflik concurrency pada Transaksi B. Silakan coba kembali.");
      }

      // Phase 3: Update Transaksi A ke Unit B dan naikkan versinya
      const lockA2 = await tx.transaksi.updateMany({
        where: { id: trxA.id },
        data: {
          unit_id: unitB.id,
          active_unit_id: unitB.id,
          version: { increment: 1 },
        },
      });

      if (lockA2.count === 0) {
        throw new Error("Gagal menyelesaikan swap pada Transaksi A.");
      }

      // 4. Catat riwayat perubahan unit dengan shared swap_ref
      const swapRef = `SWAP-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

      await tx.riwayatUnitTransaksi.create({
        data: {
          transaksi_id: trxA.id,
          unit_lama_id: unitA.id,
          unit_baru_id: unitB.id,
          jenis: "SWAP_UNIT",
          swap_ref: swapRef,
          alasan: alasan.trim(),
          actor_id: user.id,
        },
      });

      await tx.riwayatUnitTransaksi.create({
        data: {
          transaksi_id: trxB.id,
          unit_lama_id: unitB.id,
          unit_baru_id: unitA.id,
          jenis: "SWAP_UNIT",
          swap_ref: swapRef,
          alasan: alasan.trim(),
          actor_id: user.id,
        },
      });

      // 5. Penanganan SPR untuk Transaksi A
      const activeSprA = await tx.spr.findUnique({
        where: { active_transaksi_id: trxA.id },
      });
      let newSprA = null;
      if (activeSprA) {
        await tx.spr.update({
          where: { id: activeSprA.id },
          data: { status: "DIGANTIKAN", active_transaksi_id: null },
        });
        const seqA = await getNextSprNumber(tx, new Date());
        newSprA = await tx.spr.create({
          data: {
            nomor_spr: seqA.nomorSpr,
            transaksi_id: trxA.id,
            pemohon_id: activeSprA.pemohon_id,
            status: "AKTIF",
            active_transaksi_id: trxA.id,
            tanggal_terbit: new Date(),

            nama_pemohon: activeSprA.nama_pemohon,
            nik_pemohon: activeSprA.nik_pemohon,
            no_hp_pemohon: activeSprA.no_hp_pemohon,
            alamat_pemohon: activeSprA.alamat_pemohon,
            tempat_lahir_pemohon: activeSprA.tempat_lahir_pemohon,
            tgl_lahir_pemohon: activeSprA.tgl_lahir_pemohon,
            pekerjaan_pemohon: activeSprA.pekerjaan_pemohon,

            nama_pembeli: activeSprA.nama_pembeli,
            nik_pembeli: activeSprA.nik_pembeli,

            unit_id: unitB.id,
            blok: unitB.blok,
            nomor_unit: String(unitB.blok_nomor),
            nama_tipe: unitB.tipe.nama_tipe,
            kategori_tipe: unitB.tipe.kategori,
            luas_bangunan: unitB.tipe.luas_bangunan,
            luas_tanah: unitB.tipe.luas_tanah,
            harga_deal: trxA.harga_deal,
            target_dp: trxA.target_dp,
            target_itj: trxA.target_itj,
            plafond_kpr: Number(trxA.harga_deal) - Number(trxA.target_dp),
            tenor_bulan: trxA.itj?.tenor ? Number(trxA.itj.tenor) : null,

            created_by_id: user.id,
          },
        });

        await logActivity(tx, {
          entityType: "SPR",
          entityId: newSprA.id,
          action: "SPR_REPLACED",
          leadId: trxA.itj?.lead_id || null,
          transaksiId: trxA.id,
          tahapDetail: trxA.tahap_detail,
          actorId: user.id,
          summaryContext: {
            actorName: user.nama,
            nomorSpr: newSprA.nomor_spr,
            oldBlok: unitA.blok,
            newBlok: unitB.blok,
            alasan: `Swap unit dengan transaksi ${trxB.customer.nama_ktp} (${unitB.blok})`,
          },
        });
      }

      // 6. Penanganan SPR untuk Transaksi B
      const activeSprB = await tx.spr.findUnique({
        where: { active_transaksi_id: trxB.id },
      });
      let newSprB = null;
      if (activeSprB) {
        await tx.spr.update({
          where: { id: activeSprB.id },
          data: { status: "DIGANTIKAN", active_transaksi_id: null },
        });
        const seqB = await getNextSprNumber(tx, new Date());
        newSprB = await tx.spr.create({
          data: {
            nomor_spr: seqB.nomorSpr,
            transaksi_id: trxB.id,
            pemohon_id: activeSprB.pemohon_id,
            status: "AKTIF",
            active_transaksi_id: trxB.id,
            tanggal_terbit: new Date(),

            nama_pemohon: activeSprB.nama_pemohon,
            nik_pemohon: activeSprB.nik_pemohon,
            no_hp_pemohon: activeSprB.no_hp_pemohon,
            alamat_pemohon: activeSprB.alamat_pemohon,
            tempat_lahir_pemohon: activeSprB.tempat_lahir_pemohon,
            tgl_lahir_pemohon: activeSprB.tgl_lahir_pemohon,
            pekerjaan_pemohon: activeSprB.pekerjaan_pemohon,

            nama_pembeli: activeSprB.nama_pembeli,
            nik_pembeli: activeSprB.nik_pembeli,

            unit_id: unitA.id,
            blok: unitA.blok,
            nomor_unit: String(unitA.blok_nomor),
            nama_tipe: unitA.tipe.nama_tipe,
            kategori_tipe: unitA.tipe.kategori,
            luas_bangunan: unitA.tipe.luas_bangunan,
            luas_tanah: unitA.tipe.luas_tanah,
            harga_deal: trxB.harga_deal,
            target_dp: trxB.target_dp,
            target_itj: trxB.target_itj,
            plafond_kpr: Number(trxB.harga_deal) - Number(trxB.target_dp),
            tenor_bulan: trxB.itj?.tenor ? Number(trxB.itj.tenor) : null,

            created_by_id: user.id,
          },
        });

        await logActivity(tx, {
          entityType: "SPR",
          entityId: newSprB.id,
          action: "SPR_REPLACED",
          leadId: trxB.itj?.lead_id || null,
          transaksiId: trxB.id,
          tahapDetail: trxB.tahap_detail,
          actorId: user.id,
          summaryContext: {
            actorName: user.nama,
            nomorSpr: newSprB.nomor_spr,
            oldBlok: unitB.blok,
            newBlok: unitA.blok,
            alasan: `Swap unit dengan transaksi ${trxA.customer.nama_ktp} (${unitA.blok})`,
          },
        });
      }

      // 7. Catat ActivityLog UNIT_SWAPPED untuk kedua transaksi
      await logActivity(tx, {
        entityType: "TRANSAKSI",
        entityId: trxA.id,
        action: "UNIT_SWAPPED",
        leadId: trxA.itj?.lead_id || null,
        transaksiId: trxA.id,
        tahapDetail: trxA.tahap_detail,
        actorId: user.id,
        summaryContext: {
          actorName: user.nama,
          oldBlok: unitA.blok,
          targetBlok: unitB.blok,
          targetBuyerName: trxB.customer.nama_ktp,
          alasan: alasan.trim(),
        },
      });

      await logActivity(tx, {
        entityType: "TRANSAKSI",
        entityId: trxB.id,
        action: "UNIT_SWAPPED",
        leadId: trxB.itj?.lead_id || null,
        transaksiId: trxB.id,
        tahapDetail: trxB.tahap_detail,
        actorId: user.id,
        summaryContext: {
          actorName: user.nama,
          oldBlok: unitB.blok,
          targetBlok: unitA.blok,
          targetBuyerName: trxA.customer.nama_ktp,
          alasan: alasan.trim(),
        },
      });

      return {
        unitA,
        unitB,
        swapRef,
        newSprA,
        newSprB,
      };
    });

    revalidatePath(`/admin/transaksi/${transaksiAId}`);
    revalidatePath(`/marketing/transaksi/${transaksiAId}`);
    revalidatePath(`/manager/transaksi/${transaksiAId}`);
    revalidatePath(`/admin/transaksi/${transaksiBId}`);
    revalidatePath(`/marketing/transaksi/${transaksiBId}`);
    revalidatePath(`/manager/transaksi/${transaksiBId}`);
    revalidatePath("/admin/unit");
    revalidatePath("/manager/unit");
    revalidatePath("/manager/spr");

    return {
      success: true,
      message: `Unit ${result.unitA.blok} dan ${result.unitB.blok} berhasil di-swap (Ref: ${result.swapRef}).`,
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
 * Mengambil daftar unit yang AVAILABLE untuk opsi Ganti Unit.
 */
export async function getAvailableUnitsForChange(): Promise<UnitChangeActionResponse> {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Silakan login kembali." };
    }

    const units = await prisma.masterUnit.findMany({
      where: {
        status_unit: "AVAILABLE",
        active_transaksi: null,
      },
      include: {
        tipe: true,
      },
      orderBy: { blok: "asc" },
    });

    return {
      success: true,
      data: units,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Mengambil daftar transaksi aktif lain yang valid untuk opsi Swap Unit.
 */
export async function getEligibleTransactionsForSwap(currentTransaksiId: number): Promise<UnitChangeActionResponse> {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Silakan login kembali." };
    }

    const eligible = await prisma.transaksi.findMany({
      where: {
        id: { not: currentTransaksiId },
        tahap_detail: { notIn: ["AKAD", "BAST", "BATAL"] },
        // Jangan sertakan transaksi yang sudah memiliki SP3K
        pengajuan_kpr: {
          none: {
            status: "SP3K",
          },
        },
      },
      select: {
        id: true,
        tahap_detail: true,
        customer: {
          select: {
            id: true,
            nama_ktp: true,
            nik: true,
          },
        },
        unit: {
          select: {
            id: true,
            blok: true,
            blok_nomor: true,
            tipe: {
              select: {
                nama_tipe: true,
                kategori: true,
              },
            },
          },
        },
      },
      orderBy: { id: "desc" },
    });

    return {
      success: true,
      data: eligible,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
