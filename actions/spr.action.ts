// actions/spr.action.ts
"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { terbitkanSprSchema, getSprRegisterSchema, getSprDetailSchema } from "@/schemas/spr.schema";
import { getNextSprNumber } from "@/lib/spr/sequence";
import { logActivity } from "@/lib/activity/log";
import { Prisma, StatusSpr } from "@/generated/prisma/client";

export interface SprActionResponse<T = unknown> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
}

async function requireCanManageSpr(transaksiId: number) {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Silakan login kembali.");
  }

  const userId = Number(session.user.id);
  const role = session.user.role;

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new Error("Sesi pengguna tidak valid.");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, nama: true, role: true, isActive: true },
  });

  if (!user || !user.isActive) {
    throw new Error("Pengguna tidak aktif atau tidak ditemukan.");
  }

  const trx = await prisma.transaksi.findUnique({
    where: { id: transaksiId },
    include: {
      customer: true,
      unit: {
        include: {
          tipe: true,
        },
      },
      itj: {
        select: {
          lead_id: true,
          tenor: true,
        },
      },
    },
  });

  if (!trx) {
    throw new Error("Transaksi tidak ditemukan.");
  }

  if (trx.tahap_detail === "BATAL") {
    throw new Error("Tidak dapat menerbitkan SPR untuk transaksi yang telah dibatalkan.");
  }

  const canManage = role === "ADMIN" || role === "MANAGER" || (role === "MARKETING" && trx.pic_id === userId);
  if (!canManage) {
    throw new Error("Anda tidak memiliki izin untuk mengelola atau menerbitkan SPR pada transaksi ini.");
  }

  return { session, user, trx };
}

/**
 * Menerbitkan SPR (Surat Pemesanan Rumah) untuk transaksi.
 * Jika transaksi telah memiliki SPR aktif sebelumnya, SPR lama digantikan (status = DIGANTIKAN, active_transaksi_id = null)
 * dan SPR baru diterbitkan dengan snapshot terkini.
 */
export async function terbitkanSPR(rawInput: unknown): Promise<SprActionResponse> {
  try {
    const parsed = terbitkanSprSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Input tidak valid",
      };
    }

    const { transaksiId } = parsed.data;
    const { user, trx } = await requireCanManageSpr(transaksiId);

    // Ambil pemohon aktif utama transaksi
    const activeApplicant = await prisma.pemohonTransaksi.findFirst({
      where: {
        transaksi_id: transaksiId,
        status: "AKTIF",
        is_primary: true,
      },
    });

    if (!activeApplicant) {
      return {
        success: false,
        error: "Tidak ada pemohon KPR aktif pada transaksi ini. Tambahkan pemohon terlebih dahulu sebelum menerbitkan SPR.",
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Cek apakah ada SPR aktif
      const existingActiveSpr = await tx.spr.findUnique({
        where: { active_transaksi_id: transaksiId },
      });

      if (existingActiveSpr) {
        await tx.spr.update({
          where: { id: existingActiveSpr.id },
          data: {
            status: "DIGANTIKAN",
            active_transaksi_id: null,
          },
        });
      }

      // 2. Dapatkan nomor urut SPR global secara atomik
      const tanggalTerbit = new Date();
      const { nomorSpr } = await getNextSprNumber(tx, tanggalTerbit);

      // 3. Snapshot data unit, pemohon, dan pembeli
      const unit = trx.unit;
      const customer = trx.customer;
      const isReplaced = !!existingActiveSpr;

      const newSpr = await tx.spr.create({
        data: {
          nomor_spr: nomorSpr,
          transaksi_id: transaksiId,
          pemohon_id: activeApplicant.id,
          status: "AKTIF",
          active_transaksi_id: transaksiId,
          tanggal_terbit: tanggalTerbit,

          // Snapshots Pemohon
          nama_pemohon: activeApplicant.nama,
          nik_pemohon: activeApplicant.nik,
          no_hp_pemohon: activeApplicant.no_hp,
          alamat_pemohon: activeApplicant.alamat,
          tempat_lahir_pemohon: activeApplicant.customer_id === customer.id ? customer.tempat_lahir : null,
          tgl_lahir_pemohon: activeApplicant.customer_id === customer.id ? customer.tgl_lahir : null,
          pekerjaan_pemohon: activeApplicant.pekerjaan,

          // Snapshots Konsumen / Pembeli
          nama_pembeli: customer.nama_ktp,
          nik_pembeli: customer.nik,

          // Snapshots Unit & Finansial
          unit_id: unit.id,
          blok: unit.blok,
          nomor_unit: String(unit.blok_nomor),
          nama_tipe: unit.tipe.nama_tipe,
          kategori_tipe: unit.tipe.kategori,
          luas_bangunan: unit.tipe.luas_bangunan,
          luas_tanah: unit.tipe.luas_tanah,
          harga_deal: trx.harga_deal,
          target_dp: trx.target_dp,
          target_itj: trx.target_itj,
          plafond_kpr: Number(trx.harga_deal) - Number(trx.target_dp),
          tenor_bulan: trx.itj?.tenor ? Number(trx.itj.tenor) : null,

          created_by_id: user.id,
        },
      });

      // 4. Catat ActivityLog
      await logActivity(tx, {
        entityType: "SPR",
        entityId: newSpr.id,
        action: isReplaced ? "SPR_REPLACED" : "SPR_ISSUED",
        leadId: trx.itj?.lead_id || null,
        transaksiId: trx.id,
        tahapDetail: trx.tahap_detail,
        actorId: user.id,
        summaryContext: {
          actorName: user.nama,
          nomorSpr: newSpr.nomor_spr,
          blok: unit.blok,
          alasan: isReplaced ? "Penerbitan ulang SPR (Re-issue)" : "Penerbitan perdana SPR",
        },
        before: existingActiveSpr
          ? { nomor_spr: existingActiveSpr.nomor_spr, status: existingActiveSpr.status }
          : undefined,
        after: {
          nomor_spr: newSpr.nomor_spr,
          status: newSpr.status,
          pemohon: newSpr.nama_pemohon,
        },
      });

      return { newSpr, isReplaced };
    });

    revalidatePath(`/admin/transaksi/${transaksiId}`);
    revalidatePath(`/marketing/transaksi/${transaksiId}`);
    revalidatePath(`/manager/transaksi/${transaksiId}`);
    revalidatePath("/manager/spr");

    return {
      success: true,
      message: result.isReplaced
        ? `SPR nomor ${result.newSpr.nomor_spr} berhasil diterbitkan ulang menggantikan SPR sebelumnya.`
        : `SPR nomor ${result.newSpr.nomor_spr} berhasil diterbitkan.`,
      data: result.newSpr,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      error: message,
    };
  }
}

/**
 * Mengambil SPR aktif untuk transaksi tertentu.
 */
export async function getActiveSprByTransaksi(transaksiId: number): Promise<SprActionResponse> {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Silakan login kembali." };
    }

    const spr = await prisma.spr.findUnique({
      where: { active_transaksi_id: transaksiId },
      include: {
        created_by: {
          select: { id: true, nama: true },
        },
      },
    });

    return {
      success: true,
      data: spr,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Mengambil register daftar seluruh SPR untuk halaman Manager/Admin.
 */
export async function getSprRegister(rawInput: unknown): Promise<SprActionResponse> {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Silakan login kembali." };
    }

    const role = session.user.role;
    if (role !== "ADMIN" && role !== "MANAGER" && role !== "DIRECTOR") {
      return { success: false, error: "Hanya Manager, Admin, dan Direktur yang dapat mengakses register SPR." };
    }

    const parsed = getSprRegisterSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Input parameter register tidak valid",
      };
    }

    const { page, limit, status, search } = parsed.data;
    const skip = (page - 1) * limit;

    const where: Prisma.SprWhereInput = {};

    if (status) {
      where.status = status as StatusSpr;
    }

    if (search && search.trim() !== "") {
      const q = search.trim();
      where.OR = [
        { nomor_spr: { contains: q } },
        { nama_pemohon: { contains: q } },
        { nik_pemohon: { contains: q } },
        { nama_pembeli: { contains: q } },
        { blok: { contains: q } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.spr.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: "desc" },
        include: {
          created_by: {
            select: { id: true, nama: true },
          },
          transaksi: {
            select: {
              id: true,
              tahap_detail: true,
            },
          },
        },
      }),
      prisma.spr.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      success: true,
      data: {
        items,
        total,
        page,
        limit,
        totalPages,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Mengambil detail snapshot lengkap SPR berdasarkan ID.
 */
export async function getSprDetail(rawInput: unknown): Promise<SprActionResponse> {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Silakan login kembali." };
    }

    const parsed = getSprDetailSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message ?? "ID SPR tidak valid" };
    }

    const spr = await prisma.spr.findUnique({
      where: { id: parsed.data.sprId },
      include: {
        created_by: {
          select: { id: true, nama: true },
        },
        transaksi: {
          select: {
            id: true,
            tahap_detail: true,
            created_at: true,
          },
        },
        pemohon: {
          select: {
            id: true,
            nama: true,
            status: true,
            is_primary: true,
          },
        },
      },
    });

    if (!spr) {
      return { success: false, error: "Dokumen SPR tidak ditemukan." };
    }

    return {
      success: true,
      data: spr,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
