"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  getMacroTahap,
  getAllowedDetailsForMetode,
} from "@/lib/transaksi/stage-map";
import {
  parseDateOnlyUTC,
  todayDateOnlyUTC,
  todayWIB,
  toWibDay,
} from "@/lib/date/wib";
import { logActivity } from "@/lib/activity/log";
import {
  Prisma,
  TahapDetail,
  JenisDokumen,
  ItemBAST,
  StatusBAST,
  MetodeBayar,
  StatusDokumen,
  StatusPernikahan,
  StatusPekerjaan,
} from "@/generated/prisma";
import {
  createPembayaranSchema,
  voidPembayaranSchema,
  verifyDokumenSchema,
  updateTransactionStatusSchema,
  updateProfilPemberkasanSchema,
  simpanJadwalTransaksiSchema,
  type CreatePembayaranInput,
  type VerifyDokumenInput,
  type UpdateTransactionStatusInput,
  type UpdateProfilPemberkasanInput,
  type SimpanJadwalTransaksiInput,
} from "@/schemas/transaksi.schema";
import { getRequiredDocuments } from "@/lib/transaksi/document-rules";
import { applyStage } from "@/lib/transaksi/apply-stage";
import { MAKRO_OF } from "@/lib/transaksi/stage-map";

export interface ActionResponse<T = unknown> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
}

/**
 * Enforces that the current session belongs to an active user with PIC or ADMIN permissions:
 * - Admin: can edit any transaction
 * - Marketing (PIC): can edit transactions where marketing_id === user.id
 * - Manager / Other: read-only mode unless Admin
 */
async function requireCanEditTransaksi(transaksiId?: number) {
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
    select: { id: true, role: true, isActive: true },
  });

  if (!user || !user.isActive) {
    throw new Error("Pengguna tidak aktif atau tidak ditemukan.");
  }

  if (transaksiId) {
    const trx = await prisma.transaksi.findUnique({
      where: { id: transaksiId },
      select: { id: true, pic_id: true },
    });
    if (!trx) {
      throw new Error("Transaksi tidak ditemukan.");
    }
    const canEdit = userId === trx.pic_id || role === "ADMIN";
    if (!canEdit) {
      throw new Error(
        "Hanya PIC Marketing penanggung jawab atau Admin yang dapat memperbarui transaksi ini."
      );
    }
  } else if (role !== "ADMIN") {
    throw new Error("Hanya PIC Marketing atau Admin yang berwenang.");
  }

  return { session, adminId: userId, userId, user };
}

async function requireCanManagePayment() {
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
    select: { id: true, role: true, isActive: true },
  });

  if (!user || !user.isActive) {
    throw new Error("Pengguna tidak aktif atau tidak ditemukan.");
  }

  if (user.role !== "ADMIN" && user.role !== "MANAGER") {
    throw new Error(
      "Hanya Admin atau Manager Keuangan yang berwenang mencatat atau membatalkan pembayaran."
    );
  }

  return { session, adminId: user.id, user };
}

async function requireActiveAdmin() {
  return await requireCanManagePayment();
}



/**
 * Determines whether a given stage constitutes the official sale event for a payment method.
 * In the unified 7-stage pipeline, all payment methods use AKAD.
 */
function isOfficialSaleMilestone(_metode: MetodeBayar, detail: TahapDetail): boolean {
  return detail === "AKAD";
}

// -----------------------------------------------------------------------------
// 1. PAYMENT MUTATIONS (Create & Void)
// -----------------------------------------------------------------------------

/**
 * Creates a new payment record (Pembayaran) for a transaction.
 * Role required: Active ADMIN or MANAGER
 */
export async function createPembayaran(
  data: CreatePembayaranInput
): Promise<ActionResponse> {
  try {
    const { adminId } = await requireCanManagePayment();

    const parsed = createPembayaranSchema.safeParse(data);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data pembayaran tidak valid.",
      };
    }

    const validData = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      const trx = await tx.transaksi.findUnique({
        where: { id: validData.transaksiId },
        include: {
          unit: true,
          itj: true,
          pembayaran: {
            where: { is_void: false },
          },
        },
      });

      if (!trx) {
        throw new Error("Transaksi tidak ditemukan.");
      }

      if (trx.tahap_detail === "BATAL") {
        throw new Error("Tidak dapat mencatat pembayaran pada transaksi yang sudah BATAL.");
      }

      if (trx.tahap_detail === "BAST") {
        throw new Error("Transaksi sudah selesai (BAST). Pembayaran baru tidak diperkenankan.");
      }

      // Validate payment type compatibility with payment method
      if (trx.metode_bayar === "KPR") {
        if (validData.jenisBayar !== "ITJ" && validData.jenisBayar !== "DP") {
          throw new Error(
            `Jenis pembayaran "${validData.jenisBayar}" tidak berlaku untuk metode KPR. Pembayaran yang diterima dari konsumen adalah ITJ dan DP.`
          );
        }
      } else if (trx.metode_bayar === "CASH_KERAS") {
        if (validData.jenisBayar === "CICILAN") {
          throw new Error("Jenis pembayaran CICILAN tidak tersedia untuk metode Cash Keras.");
        }
      }

      // Check cumulative paid amount vs harga deal
      const currentPaid = trx.pembayaran.reduce(
        (sum, p) => sum + Number(p.nominal),
        0
      );
      const hargaDeal = Number(trx.harga_deal);

      if (currentPaid + validData.nominal > hargaDeal) {
        const sisa = Math.max(0, hargaDeal - currentPaid);
        throw new Error(
          `Nominal pembayaran (Rp ${validData.nominal.toLocaleString("id-ID")}) melebihi sisa tagihan (Rp ${sisa.toLocaleString("id-ID")}).`
        );
      }

      // Generate unique receipt number atomically
      const noKwitansi = `KWT-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

      const newPayment = await tx.pembayaran.create({
        data: {
          transaksi_id: validData.transaksiId,
          admin_id: adminId,
          no_kwitansi: noKwitansi,
          jenis_pembayaran: validData.jenisBayar,
          cara_bayar: "TRANSFER",
          nominal: validData.nominal,
          tgl_bayar: todayDateOnlyUTC(),
          is_void: false,
          catatan: validData.catatan?.trim() || null,
        },
      });

      const actor = await tx.user.findUnique({
        where: { id: adminId },
        select: { nama: true },
      });

      await logActivity(tx, {
        entityType: "PEMBAYARAN",
        entityId: newPayment.id,
        action: "PAYMENT_RECORDED",
        leadId: trx.itj?.lead_id || null,
        transaksiId: trx.id,
        tahapDetail: trx.tahap_detail,
        actorId: adminId,
        summaryContext: {
          actorName: actor?.nama,
          jenisBayar: validData.jenisBayar,
          nominal: Number(validData.nominal),
          noKwitansi,
          blok: trx.unit.blok,
        },
        after: {
          pembayaran_id: newPayment.id,
          jenis_pembayaran: newPayment.jenis_pembayaran,
          nominal: Number(newPayment.nominal),
          no_kwitansi: newPayment.no_kwitansi,
          cara_bayar: newPayment.cara_bayar,
          tgl_bayar: toWibDay(newPayment.tgl_bayar),
        },
      });

      return { newPayment, noKwitansi };
    });

    revalidatePath(`/admin/transaksi/${validData.transaksiId}`);
    revalidatePath("/admin/transaksi");
    revalidatePath("/manager/transaksi");

    return {
      success: true,
      message: `Pembayaran ${validData.jenisBayar} berhasil dicatat (No. Kwitansi: ${result.noKwitansi}).`,
      data: result.newPayment,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal menyimpan pembayaran.";
    return { success: false, error: message };
  }
}

/**
 * Voids an existing payment with mandatory reason and audit trail.
 * Role required: Active ADMIN
 */
export async function voidPembayaran(
  input: unknown
): Promise<ActionResponse> {
  try {
    const { adminId } = await requireActiveAdmin();

    const parsed = voidPembayaranSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data void pembayaran tidak valid.",
      };
    }

    const { pembayaranId, voidReason } = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.pembayaran.findUnique({
        where: { id: pembayaranId },
        include: {
          transaksi: {
            include: { itj: true, unit: true },
          },
        },
      });

      if (!payment) {
        throw new Error("Data pembayaran tidak ditemukan.");
      }

      if (payment.is_void) {
        throw new Error("Pembayaran ini sudah pernah dibatalkan (void) sebelumnya.");
      }

      if (payment.transaksi.tahap_detail === "BATAL") {
        throw new Error("Transaksi sudah berstatus BATAL.");
      }

      const voided = await tx.pembayaran.update({
        where: { id: pembayaranId },
        data: {
          is_void: true,
          void_at: new Date(),
          void_by: adminId,
          void_reason: voidReason.trim(),
        },
      });

      const actor = await tx.user.findUnique({
        where: { id: adminId },
        select: { nama: true },
      });

      await logActivity(tx, {
        entityType: "PEMBAYARAN",
        entityId: payment.id,
        action: "PAYMENT_VOIDED",
        leadId: payment.transaksi.itj?.lead_id || null,
        transaksiId: payment.transaksi_id,
        tahapDetail: payment.transaksi.tahap_detail,
        actorId: adminId,
        summaryContext: {
          actorName: actor?.nama,
          jenisBayar: payment.jenis_pembayaran,
          noKwitansi: payment.no_kwitansi,
          alasan: voidReason.trim(),
          blok: payment.transaksi.unit?.blok,
        },
        before: { is_void: false },
        after: { is_void: true, void_reason: voidReason.trim() },
      });

      // Recalculate remaining valid payments for transaction
      const remainingPayments = await tx.pembayaran.findMany({
        where: {
          transaksi_id: payment.transaksi_id,
          is_void: false,
        },
      });

      const remainingTotal = remainingPayments.reduce(
        (sum, p) => sum + Number(p.nominal),
        0
      );

      // If transaction was marked lunas_at but now falls below deal price, reset lunas_at
      if (
        payment.transaksi.lunas_at &&
        remainingTotal < Number(payment.transaksi.harga_deal)
      ) {
        await tx.transaksi.update({
          where: { id: payment.transaksi_id },
          data: { lunas_at: null },
        });
      }

      return voided;
    });

    revalidatePath(`/admin/transaksi/${result.transaksi_id}`);
    revalidatePath("/admin/transaksi");
    revalidatePath("/manager/transaksi");

    return {
      success: true,
      message: `Kwitansi ${result.no_kwitansi} berhasil dibatalkan (void).`,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal membatalkan pembayaran.";
    return { success: false, error: message };
  }
}

// -----------------------------------------------------------------------------
// 2. DOCUMENT VERIFICATION MUTATIONS
// -----------------------------------------------------------------------------

/**
 * Explicitly verifies or updates a document status for a transaction.
 * Supports 3-Tier Document Hierarchy:
 * - PEMOHON: DokumenPemohon
 * - BANK: DokumenPengajuanBank / DokumenTambahanPengajuanBank
 * - TRANSAKSI: DokumenTransaksi
 * Role required: Active ADMIN or Marketing PIC
 */
export async function verifyDokumenTransaksi(
  input: VerifyDokumenInput
): Promise<ActionResponse> {
  try {
    const { adminId } = await requireCanEditTransaksi(input?.transaksiId);

    const parsed = verifyDokumenSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data verifikasi dokumen tidak valid.",
      };
    }

    const {
      transaksiId,
      jenis,
      tier = "TRANSAKSI",
      pemohonId,
      pengajuanId,
      namaDokumenTambahan,
      catatan,
      diterimaAt,
    } = parsed.data;

    const isSudah = parsed.data.status === "SUDAH" || parsed.data.verified === true;
    const status: StatusDokumen = isSudah ? "SUDAH" : "BELUM";

    if (isSudah && diterimaAt) {
      const today = todayWIB();
      if (diterimaAt > today) {
        return {
          success: false,
          error: "Tanggal diterima dokumen tidak boleh di masa depan.",
        };
      }
    }

    const targetDiterimaAt = isSudah
      ? (diterimaAt ? parseDateOnlyUTC(diterimaAt) : todayDateOnlyUTC())
      : null;

    const result = await prisma.$transaction(async (tx) => {
      const trx = await tx.transaksi.findUnique({
        where: { id: transaksiId },
        select: {
          id: true,
          tahap_detail: true,
          unit: { select: { blok: true } },
          itj: { select: { lead_id: true } },
        },
      });

      if (!trx) {
        throw new Error("Transaksi tidak ditemukan.");
      }

      if (trx.tahap_detail === "BATAL" || trx.tahap_detail === "BAST") {
        throw new Error(
          "Tidak dapat mengubah checklist dokumen pada transaksi yang sudah selesai (BAST) atau BATAL."
        );
      }

      let updatedDocId = 0;
      let existingStatus: StatusDokumen = "BELUM";

      if (tier === "PEMOHON") {
        let targetPemohonId = pemohonId;
        if (targetPemohonId) {
          const pemohon = await tx.pemohonTransaksi.findFirst({
            where: { id: targetPemohonId, transaksi_id: transaksiId },
            select: { id: true, nama: true },
          });
          if (!pemohon) {
            throw new Error("Pemohon tidak ditemukan pada transaksi ini.");
          }
        } else {
          const primaryPemohon = await tx.pemohonTransaksi.findFirst({
            where: { transaksi_id: transaksiId, is_primary: true },
            select: { id: true },
          });
          if (!primaryPemohon) {
            throw new Error("Pemohon tidak ditemukan pada transaksi ini.");
          }
          targetPemohonId = primaryPemohon.id;
        }

        const existingDoc = await tx.dokumenPemohon.findUnique({
          where: {
            pemohon_transaksi_id_jenis: {
              pemohon_transaksi_id: targetPemohonId,
              jenis,
            },
          },
        });
        if (existingDoc) {
          existingStatus = existingDoc.status;
        }

        const updatedDoc = await tx.dokumenPemohon.upsert({
          where: {
            pemohon_transaksi_id_jenis: {
              pemohon_transaksi_id: targetPemohonId,
              jenis,
            },
          },
          create: {
            pemohon_transaksi_id: targetPemohonId,
            jenis,
            status,
            diterima_at: targetDiterimaAt,
            catatan: catatan?.trim() || null,
          },
          update: {
            status,
            diterima_at: targetDiterimaAt,
            catatan: catatan?.trim() || null,
          },
        });
        updatedDocId = updatedDoc.id;
      } else if (tier === "BANK") {
        if (!pengajuanId) {
          throw new Error("ID Pengajuan Bank wajib disertakan untuk dokumen tier Bank.");
        }
        const pengajuan = await tx.pengajuanKPR.findFirst({
          where: { id: pengajuanId, transaksi_id: transaksiId },
          select: { id: true, pemohon_transaksi_id: true },
        });
        if (!pengajuan) {
          throw new Error("Pengajuan KPR tidak ditemukan pada transaksi ini.");
        }
        if (pemohonId && pengajuan.pemohon_transaksi_id !== pemohonId) {
          throw new Error("Pemohon tidak sesuai dengan pengajuan bank yang dipilih.");
        }

        if (namaDokumenTambahan?.trim()) {
          const cleanNama = namaDokumenTambahan.trim();
          const existingDoc = await tx.dokumenTambahanPengajuanBank.findUnique({
            where: {
              pengajuan_kpr_id_nama_dokumen: {
                pengajuan_kpr_id: pengajuanId,
                nama_dokumen: cleanNama,
              },
            },
          });
          if (existingDoc) {
            existingStatus = existingDoc.status;
          }

          const updatedDoc = await tx.dokumenTambahanPengajuanBank.upsert({
            where: {
              pengajuan_kpr_id_nama_dokumen: {
                pengajuan_kpr_id: pengajuanId,
                nama_dokumen: cleanNama,
              },
            },
            create: {
              pengajuan_kpr_id: pengajuanId,
              nama_dokumen: cleanNama,
              status,
              diterima_at: targetDiterimaAt,
              catatan: catatan?.trim() || null,
            },
            update: {
              status,
              diterima_at: targetDiterimaAt,
              catatan: catatan?.trim() || null,
            },
          });
          updatedDocId = updatedDoc.id;
        } else {
          const existingDoc = await tx.dokumenPengajuanBank.findUnique({
            where: {
              pengajuan_kpr_id_jenis: {
                pengajuan_kpr_id: pengajuanId,
                jenis,
              },
            },
          });
          if (existingDoc) {
            existingStatus = existingDoc.status;
          }

          const updatedDoc = await tx.dokumenPengajuanBank.upsert({
            where: {
              pengajuan_kpr_id_jenis: {
                pengajuan_kpr_id: pengajuanId,
                jenis,
              },
            },
            create: {
              transaksi_id: transaksiId,
              pengajuan_kpr_id: pengajuanId,
              jenis,
              status,
              diterima_at: targetDiterimaAt,
              catatan: catatan?.trim() || null,
            },
            update: {
              status,
              diterima_at: targetDiterimaAt,
              catatan: catatan?.trim() || null,
            },
          });
          updatedDocId = updatedDoc.id;
        }
      } else {
        // tier === "TRANSAKSI"
        const existingDoc = await tx.dokumenTransaksi.findUnique({
          where: {
            transaksi_id_jenis: {
              transaksi_id: transaksiId,
              jenis,
            },
          },
        });
        if (existingDoc) {
          existingStatus = existingDoc.status;
        }

        const updatedDoc = await tx.dokumenTransaksi.upsert({
          where: {
            transaksi_id_jenis: {
              transaksi_id: transaksiId,
              jenis,
            },
          },
          create: {
            transaksi_id: transaksiId,
            jenis,
            status,
            diterima_at: targetDiterimaAt,
            catatan: catatan?.trim() || null,
          },
          update: {
            status,
            diterima_at: targetDiterimaAt,
            catatan: catatan?.trim() || null,
          },
        });
        updatedDocId = updatedDoc.id;
      }

      const actor = await tx.user.findUnique({
        where: { id: adminId },
        select: { nama: true },
      });

      const docDisplayLabel = (namaDokumenTambahan || jenis).replace(/_/g, " ");

      await logActivity(tx, {
        entityType: "DOKUMEN",
        entityId: updatedDocId,
        action: status === "SUDAH" ? "DOC_CHECKED" : "DOC_UNCHECKED",
        leadId: trx.itj?.lead_id || null,
        transaksiId: trx.id,
        tahapDetail: trx.tahap_detail,
        actorId: adminId,
        summaryContext: {
          actorName: actor?.nama,
          docLabel: docDisplayLabel,
          blok: trx.unit.blok,
        },
        before: {
          status: existingStatus,
        },
        after: {
          status,
          diterima_at: targetDiterimaAt,
        },
      });

      return { docId: updatedDocId, docLabel: docDisplayLabel, status };
    });

    revalidatePath(`/admin/transaksi/${transaksiId}`);
    revalidatePath(`/marketing/transaksi/${transaksiId}`);

    return {
      success: true,
      message: `Status dokumen ${result.docLabel} berhasil ditandai ${result.status === "SUDAH" ? "Lengkap (SUDAH)" : "Belum Lengkap (BELUM)"}.`,
      data: result,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui checklist dokumen.";
    return { success: false, error: message };
  }
}

/**
 * Updates marital and employment profile for primary applicant attached to transaction.
 * Creates audit log in Aktivitas.
 */
export async function updateProfilPemberkasan(
  input: UpdateProfilPemberkasanInput
): Promise<ActionResponse> {
  try {
    const parsed = updateProfilPemberkasanSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data profil pemberkasan tidak valid.",
      };
    }

    const { transaksiId, pemohonId, statusPernikahan, statusPekerjaan } = parsed.data;
    const { adminId } = await requireCanEditTransaksi(transaksiId);

    const result = await prisma.$transaction(async (tx) => {
      const trx = await tx.transaksi.findUnique({
        where: { id: transaksiId },
        include: {
          customer: true,
          itj: true,
          unit: true,
          pemohon_transaksi: {
            where: { is_primary: true, status: "AKTIF" },
          },
        },
      });

      if (!trx) {
        throw new Error("Transaksi tidak ditemukan.");
      }

      if (trx.tahap_detail === "BATAL" || trx.tahap_detail === "BAST") {
        throw new Error(
          "Tidak dapat mengubah profil pada transaksi yang sudah selesai (BAST) atau BATAL."
        );
      }

      let targetPemohon: {
        id: number;
        nama: string;
        status_pernikahan: StatusPernikahan | null;
        status_pekerjaan: StatusPekerjaan | null;
      } | null = null;

      if (pemohonId) {
        const found = await tx.pemohonTransaksi.findFirst({
          where: { id: pemohonId, transaksi_id: transaksiId },
          select: {
            id: true,
            nama: true,
            status: true,
            status_pernikahan: true,
            status_pekerjaan: true,
          },
        });
        if (!found) {
          throw new Error("Pemohon tidak ditemukan pada transaksi ini.");
        }
        if (found.status !== "AKTIF") {
          throw new Error("Hanya pemohon berstatus AKTIF yang dapat diperbarui profilnya.");
        }
        targetPemohon = found;
      } else {
        const primary = trx.pemohon_transaksi[0] ?? null;
        if (primary) {
          targetPemohon = primary;
        } else {
          // Fallback: create primary applicant from customer data if not exists
          const created = await tx.pemohonTransaksi.create({
            data: {
              transaksi_id: trx.id,
              customer_id: trx.customer_id,
              nama: trx.customer.nama_ktp,
              nik: trx.customer.nik,
              no_hp: trx.customer.no_hp,
              alamat: trx.customer.alamat_ktp,
              urutan: 1,
              is_primary: true,
              status: "AKTIF",
              created_by_id: adminId,
            },
          });
          targetPemohon = created;
        }
      }

      const updatedPemohon = await tx.pemohonTransaksi.update({
        where: { id: targetPemohon.id },
        data: {
          status_pernikahan: statusPernikahan || null,
          status_pekerjaan: statusPekerjaan || null,
        },
      });

      const auditText = `[PROFIL PEMBERKASAN PEMOHON] ${targetPemohon.nama}: Status Pernikahan: ${statusPernikahan}, Status Pekerjaan: ${statusPekerjaan || "-"}`;

      const actor = await tx.user.findUnique({
        where: { id: adminId },
        select: { nama: true },
      });

      await logActivity(tx, {
        entityType: "PEMOHON",
        entityId: targetPemohon.id,
        action: "PEMOHON_UPDATED",
        leadId: trx.itj?.lead_id || null,
        transaksiId: trx.id,
        tahapDetail: trx.tahap_detail,
        actorId: adminId,
        summaryContext: {
          actorName: actor?.nama,
          pemohonName: targetPemohon.nama,
          blok: trx.unit?.blok,
        },
        before: {
          status_pernikahan: targetPemohon.status_pernikahan,
          status_pekerjaan: targetPemohon.status_pekerjaan,
        },
        after: {
          status_pernikahan: statusPernikahan || null,
          status_pekerjaan: statusPekerjaan || null,
        },
      });

      return updatedPemohon;
    });

    revalidatePath(`/admin/transaksi/${transaksiId}`);
    revalidatePath(`/marketing/transaksi/${transaksiId}`);
    return {
      success: true,
      message: "Profil pemberkasan pemohon berhasil diperbarui.",
      data: result,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui profil pemberkasan.";
    return { success: false, error: message };
  }
}

// -----------------------------------------------------------------------------
// 3. CORE STATUS & STAGE MACHINE (updateTransactionStatus)
// -----------------------------------------------------------------------------

/**
 * Updates transaction progress status with rigorous server-side validation:
 * 1. Active Admin authentication & authorization.
 * 2. Cross-validates leadId against existing transaction ITJ relation.
 * 3. Enforces transition policies per payment method (no invalid forward skips).
 * 4. Verifies settlement before PELUNASAN / AJB.
 * 5. Verifies BAST physical inspection items (100% SESUAI / SELESAI_DIPERBAIKI) before BAST handover.
 * 6. Verifies active KPR bank decision before AKAD_KREDIT.
 * 7. Correctly manages MasterUnit inventory status (BOOKED, SOLD, AVAILABLE).
 * 8. Protects against date shifts using parseSafeDate.
 * 9. Creates atomic TransaksiTahapLog and Aktivitas audit records.
 */
export async function updateTransactionStatus(
  inputOrId: number | UpdateTransactionStatusInput,
  maybeData?: Omit<UpdateTransactionStatusInput, "transaksiId">
): Promise<ActionResponse> {
  try {
    const rawInput =
      typeof inputOrId === "object"
        ? inputOrId
        : {
          transaksiId: inputOrId,
          ...maybeData,
        };

    const { adminId, user } = await requireCanEditTransaksi(rawInput.transaksiId);

    const parsed = updateTransactionStatusSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data status tidak valid.",
      };
    }

    const validData = parsed.data;

    // Fetch current transaction if fromDetail or version is omitted
    let fromDetail = validData.fromDetail;
    let version = validData.version;

    if (!fromDetail || version === undefined) {
      const current = await prisma.transaksi.findUnique({
        where: { id: validData.transaksiId },
        select: { tahap_detail: true, version: true },
      });
      if (!current) {
        return { success: false, error: "Transaksi tidak ditemukan." };
      }
      fromDetail = fromDetail || current.tahap_detail;
      version = version !== undefined ? version : current.version;
    }

    const result = await applyStage({
      transaksiId: validData.transaksiId,
      fromDetail,
      toDetail: validData.tahapDetail,
      version,
      actorId: adminId,
      userRole: user.role,
      catatanAdmin: validData.catatanAdmin,
      namaNotaris: validData.namaNotaris,
      jenisAkad: validData.jenisAkad,
      tglAkad: validData.tglAkad || validData.tglAjb,
      tglBast: validData.tglBast,
      lunasAt: validData.lunasAt,
      rencanaAkadAt: validData.rencanaAkadAt,
      rencanaBastAt: validData.rencanaBastAt,
      alasanBatal: validData.catatanAdmin,
      pengajuanTerpilihId: validData.pengajuanTerpilihId,
      documents: validData.documents,
    });

    revalidatePath(`/admin/transaksi/${validData.transaksiId}`);
    revalidatePath(`/marketing/transaksi/${validData.transaksiId}`);
    revalidatePath("/admin/transaksi");
    revalidatePath("/manager/transaksi");
    revalidatePath("/marketing/transaksi");
    if (validData.leadId) {
      revalidatePath(`/marketing/lead/${validData.leadId}`);
    }

    return {
      success: true,
      message: `Progres transaksi berhasil disimpan (${validData.tahapDetail}).`,
      data: result,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui status transaksi.";
    return { success: false, error: message };
  }
}

export const updateTransactionTahap = updateTransactionStatus;

/**
 * Saves planned transaction milestone dates and notary without advancing transaction stage.
 */
export async function simpanJadwalTransaksi(
  input: SimpanJadwalTransaksiInput
): Promise<ActionResponse> {
  try {
    const parsed = simpanJadwalTransaksiSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data jadwal tidak valid.",
      };
    }

    const { transaksiId, version, namaNotaris, rencanaAkadAt, rencanaBastAt } = parsed.data;
    const { adminId } = await requireCanEditTransaksi(transaksiId);

    await prisma.$transaction(async (tx) => {
      const trx = await tx.transaksi.findUnique({
        where: { id: transaksiId },
        include: { unit: true, itj: true },
      });

      if (!trx) {
        throw new Error("Transaksi tidak ditemukan.");
      }

      if (trx.version !== version) {
        throw new Error("Data transaksi telah diubah oleh pengguna lain. Halaman akan dimuat ulang.");
      }

      const affected = await tx.transaksi.updateMany({
        where: {
          id: transaksiId,
          version: version,
        },
        data: {
          nama_notaris: namaNotaris !== undefined ? namaNotaris?.trim() || null : undefined,
          rencana_akad_at: rencanaAkadAt !== undefined
            ? rencanaAkadAt?.trim()
              ? parseDateOnlyUTC(rencanaAkadAt)
              : null
            : undefined,
          rencana_bast_at: rencanaBastAt !== undefined
            ? rencanaBastAt?.trim()
              ? parseDateOnlyUTC(rencanaBastAt)
              : null
            : undefined,
          version: { increment: 1 },
        },
      });

      if (affected.count !== 1) {
        throw new Error("Data transaksi telah diubah oleh pengguna lain. Halaman akan dimuat ulang.");
      }

      const actor = await tx.user.findUnique({
        where: { id: adminId },
        select: { nama: true },
      });

      const schedType =
        rencanaAkadAt !== undefined && rencanaBastAt !== undefined
          ? "rencana akad & BAST"
          : rencanaAkadAt !== undefined
            ? "rencana akad"
            : rencanaBastAt !== undefined
              ? "rencana BAST"
              : "notaris";

      const oldDateStr =
        rencanaAkadAt !== undefined
          ? toWibDay(trx.rencana_akad_at) || "-"
          : rencanaBastAt !== undefined
            ? toWibDay(trx.rencana_bast_at) || "-"
            : trx.nama_notaris || "-";

      const newDateStr =
        rencanaAkadAt !== undefined
          ? rencanaAkadAt || "-"
          : rencanaBastAt !== undefined
            ? rencanaBastAt || "-"
            : namaNotaris || "-";

      await logActivity(tx, {
        entityType: "TRANSAKSI",
        entityId: transaksiId,
        action: "SCHEDULE_UPDATED",
        leadId: trx.itj?.lead_id || null,
        transaksiId,
        tahapDetail: trx.tahap_detail,
        actorId: adminId,
        summaryContext: {
          actorName: actor?.nama,
          blok: trx.unit.blok,
          scheduleType: schedType,
          oldDate: oldDateStr,
          newDate: newDateStr,
        },
        before: {
          rencana_akad_at: toWibDay(trx.rencana_akad_at),
          rencana_bast_at: toWibDay(trx.rencana_bast_at),
          nama_notaris: trx.nama_notaris,
        },
        after: {
          rencana_akad_at:
            rencanaAkadAt !== undefined
              ? rencanaAkadAt?.trim() || null
              : toWibDay(trx.rencana_akad_at),
          rencana_bast_at:
            rencanaBastAt !== undefined
              ? rencanaBastAt?.trim() || null
              : toWibDay(trx.rencana_bast_at),
          nama_notaris:
            namaNotaris !== undefined ? namaNotaris?.trim() || null : trx.nama_notaris,
        },
      });
    });

    revalidatePath(`/admin/transaksi/${transaksiId}`);
    revalidatePath(`/marketing/transaksi/${transaksiId}`);

    return {
      success: true,
      message: "Rencana jadwal transaksi berhasil disimpan.",
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal menyimpan rencana jadwal transaksi.";
    return { success: false, error: message };
  }
}

export interface MarketingTransaksiItem {
  id: number;
  customer_id: number;
  unit_id: number;
  pic_id: number;
  marketing_id?: number;
  itj_id: number;
  metode_bayar: MetodeBayar;
  harga_deal: number;
  target_itj: number;
  target_dp: number;
  tenor_bulan: number | null;
  status_transaksi?: string | null;
  tahap_detail: TahapDetail;
  closing_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  customer: {
    id: number;
    nama_ktp: string;
    no_hp: string | null;
    nik: string;
  };
  unit: {
    id: number;
    blok: string;
    status_unit: string;
    tipe: {
      id: number;
      nama_tipe: string;
      kategori: string;
    } | null;
  };
  itj: {
    id: number;
    nominal: number;
    diajukan_at: string;
  } | null;
}

/**
 * Fetches all transactions for a specific marketing agent (PIC).
 * Ordered by created_at descending with customer, unit (with tipe), and itj included.
 */
export async function getTransaksiByMarketing(
  userId: number
): Promise<ActionResponse<MarketingTransaksiItem[]>> {
  try {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return { success: false, error: "ID pengguna tidak valid.", data: [] };
    }

    const transaksiList = await prisma.transaksi.findMany({
      where: { pic_id: userId },
      include: {
        customer: {
          select: {
            id: true,
            nama_ktp: true,
            no_hp: true,
            nik: true,
          },
        },
        unit: {
          select: {
            id: true,
            blok: true,
            status_unit: true,
            tipe: {
              select: {
                id: true,
                nama_tipe: true,
                kategori: true,
              },
            },
          },
        },
        itj: {
          select: {
            id: true,
            nominal: true,
            diajukan_at: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
    });

    const serialized: MarketingTransaksiItem[] = transaksiList.map((trx) => ({
      id: trx.id,
      customer_id: trx.customer_id,
      unit_id: trx.unit_id,
      pic_id: trx.pic_id,
      marketing_id: trx.pic_id,
      itj_id: trx.itj_id,
      metode_bayar: trx.metode_bayar,
      harga_deal: Number(trx.harga_deal),
      target_itj: Number(trx.target_itj),
      target_dp: Number(trx.target_dp),
      tenor_bulan: trx.tenor_bulan,
      status_transaksi: MAKRO_OF[trx.tahap_detail],
      tahap_detail: trx.tahap_detail,
      closing_at: trx.closing_at ? trx.closing_at.toISOString() : null,
      cancelled_at: trx.cancelled_at ? trx.cancelled_at.toISOString() : null,
      created_at: trx.created_at.toISOString(),
      updated_at: trx.updated_at.toISOString(),
      customer: {
        id: trx.customer.id,
        nama_ktp: trx.customer.nama_ktp,
        no_hp: trx.customer.no_hp,
        nik: trx.customer.nik,
      },
      unit: {
        id: trx.unit.id,
        blok: trx.unit.blok,
        status_unit: trx.unit.status_unit,
        tipe: trx.unit.tipe
          ? {
            id: trx.unit.tipe.id,
            nama_tipe: trx.unit.tipe.nama_tipe,
            kategori: trx.unit.tipe.kategori,
          }
          : null,
      },
      itj: trx.itj
        ? {
          id: trx.itj.id,
          nominal: Number(trx.itj.nominal),
          diajukan_at: trx.itj.diajukan_at.toISOString(),
        }
        : null,
    }));

    return {
      success: true,
      message: `Berhasil mengambil ${serialized.length} transaksi.`,
      data: serialized,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal mengambil data transaksi marketing.";
    return { success: false, error: message, data: [] };
  }
}



