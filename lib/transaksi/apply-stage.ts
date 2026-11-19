// lib/transaksi/apply-stage.ts

import { prisma } from "@/lib/prisma";
import {
  TahapDetail,
  Prisma,
  ItemBAST,
  StatusBAST,
  JenisDokumen,
  JenisAkad,
} from "@/generated/prisma";
import {
  MAKRO_OF,
  getAllowedDetailsForMetode,
} from "@/lib/transaksi/stage-map";
import {
  todayWIB,
  toWibDay,
  parseDateOnlyUTC,
  todayDateOnlyUTC,
} from "@/lib/date/wib";
import {
  getRequiredDocuments,
  summarizeDocuments,
  evaluateKprPengajuanReadiness,
  evaluateKprAkadReadiness,
  evaluateCashDocumentReadiness,
} from "@/lib/transaksi/document-rules";
import { logActivity } from "@/lib/activity/log";
import { ActivityAction } from "@/lib/activity/actions";

export interface ApplyStageParams {
  transaksiId: number;
  fromDetail: TahapDetail;
  toDetail: TahapDetail;
  version: number;
  actorId: number;
  userRole?: string;
  catatanAdmin?: string | null;
  namaNotaris?: string | null;
  jenisAkad?: "AJB" | "PPJB" | null;
  tglAkad?: string | null;
  tglBast?: string | null;
  lunasAt?: string | null;
  rencanaAkadAt?: string | null;
  rencanaBastAt?: string | null;
  alasanBatal?: string | null;
  pengajuanTerpilihId?: number | null;
  documents?: string[] | null;
}

export async function applyStage(params: ApplyStageParams) {
  const {
    transaksiId,
    fromDetail,
    toDetail,
    version,
    actorId,
    userRole,
    catatanAdmin,
    namaNotaris,
    jenisAkad,
    tglAkad,
    tglBast,
    lunasAt,
    rencanaAkadAt,
    rencanaBastAt,
    alasanBatal,
    pengajuanTerpilihId,
    documents,
  } = params;

  return await prisma.$transaction(async (tx) => {
    // 1. Fetch current transaction with all related models
    const existingTrx = await tx.transaksi.findUnique({
      where: { id: transaksiId },
      include: {
        customer: true,
        unit: {
          include: { tipe: true },
        },
        itj: true,
        pembayaran: {
          where: { is_void: false },
        },
        pengajuan_kpr: {
          orderBy: { nomor_pengajuan: "desc" },
          include: {
            bank: true,
            pemohon_transaksi: {
              include: { dokumen_pemohon: true },
            },
            dokumen: true,
            dokumen_tambahan: true,
          },
        },
        checklist_bast: true,
        dokumen: true,
        pemohon_transaksi: {
          include: { dokumen_pemohon: true },
        },
      },
    });

    if (!existingTrx) {
      throw new Error("Transaksi tidak ditemukan.");
    }

    const primaryPemohon =
      existingTrx.pemohon_transaksi.find((p) => p.is_primary && p.status === "AKTIF") ??
      existingTrx.pemohon_transaksi[0] ??
      null;

    const actorUser = actorId
      ? await tx.user.findUnique({
        where: { id: actorId },
        select: { id: true, nama: true },
      })
      : null;

    // 2. Concurrency check against current DB state
    if (existingTrx.tahap_detail !== fromDetail || existingTrx.version !== version) {
      throw new Error(
        "Data transaksi telah diubah oleh pengguna lain. Halaman akan dimuat ulang."
      );
    }

    // 3. Terminal state guards
    if (existingTrx.tahap_detail === "BATAL") {
      throw new Error("Transaksi yang sudah BATAL tidak dapat diubah statusnya lagi.");
    }

    if (existingTrx.tahap_detail === "BAST" && toDetail !== "BAST") {
      throw new Error("Transaksi yang sudah menyelesaikan serah terima (BAST) telah tuntas.");
    }

    // 4. Validate allowed stages for method
    const allowedList = getAllowedDetailsForMetode(existingTrx.metode_bayar);
    if (!allowedList.includes(toDetail)) {
      throw new Error(
        `Tahap detail "${toDetail}" tidak valid untuk metode pembayaran ${existingTrx.metode_bayar}.`
      );
    }

    const currentIndex = allowedList.indexOf(fromDetail);
    const targetIndex = allowedList.indexOf(toDetail);
    const isCancellation = toDetail === "BATAL";
    const isSameStage = toDetail === fromDetail;
    const isRegression = targetIndex < currentIndex && !isCancellation;
    const isAdvancing = targetIndex > currentIndex && !isCancellation;

    // 5. Directional transition rules
    if (isCancellation) {
      const finalAlasan = (alasanBatal || catatanAdmin || "").trim();
      if (!finalAlasan || finalAlasan.length < 5) {
        throw new Error("Alasan pembatalan transaksi wajib diisi (minimal 5 karakter).");
      }
    }

    if (isRegression) {
      const note = (catatanAdmin || "").trim();
      if (!note || note.length < 5) {
        throw new Error(
          "Alasan pemunduran tahap transaksi wajib diisi pada catatan progress (minimal 5 karakter)."
        );
      }
    }

    if (isAdvancing) {
      const stepDiff = targetIndex - currentIndex;
      if (stepDiff > 1) {
        const nextExpected = allowedList[currentIndex + 1];
        throw new Error(
          `Perpindahan tahap tidak valid: Tidak dapat melompati tahap. Tahap berikutnya adalah "${nextExpected}".`
        );
      }
    }

    // 6. Handle document checklist synchronization (if passed)
    const verifiedDocKeys = new Set<string>();

    // Load existing completed docs from transaction and primary applicant
    existingTrx.dokumen
      .filter((d) => d.status === "SUDAH")
      .forEach((d) => verifiedDocKeys.add(d.jenis));

    if (primaryPemohon) {
      primaryPemohon.dokumen_pemohon
        .filter((d) => d.status === "SUDAH")
        .forEach((d) => verifiedDocKeys.add(d.jenis));
    }

    if (documents !== undefined && documents !== null) {
      const submittedDocKeys = new Set(documents);
      const allDocTypes: JenisDokumen[] = [
        "KTP_SUAMI_ISTRI",
        "KTP_PEMOHON",
        "KTP_PASANGAN",
        "KARTU_KELUARGA",
        "NPWP",
        "BUKU_NIKAH",
        "SURAT_PERNYATAAN_BELUM_MENIKAH",
        "AKTA_CERAI",
        "SLIP_GAJI",
        "SURAT_KET_KERJA",
        "REKENING_KORAN",
        "SURAT_KET_BELUM_PUNYA_RUMAH",
        "SKU_WIRAUSAHA",
        "LAPORAN_KEUANGAN",
        "LEGALITAS_LAINNYA",
        "PAS_FOTO",
        "FOTO_TEMPAT_USAHA",
        "DENAH_LOKASI_USAHA",
        "FOTO_LOKASI_KERJA",
        "DENAH_LOKASI_KERJA",
        "REKENING_KORAN_USAHA_6BLN",
        "SPT_TAHUNAN",
        "SURAT_PENAWARAN_RUMAH",
        "SURAT_LUNAS_UANG_MUKA",
        "BROSUR_SITEPLAN",
        "SERTIFIKAT_IMB",
      ];

      for (const docKey of allDocTypes) {
        const isChecked = submittedDocKeys.has(docKey);

        if (isChecked) {
          verifiedDocKeys.add(docKey);
        } else {
          verifiedDocKeys.delete(docKey);
        }

        // Applicant tier documents belong to primaryPemohon
        const isApplicantDoc = [
          "KTP_SUAMI_ISTRI",
          "KTP_PEMOHON",
          "KTP_PASANGAN",
          "KARTU_KELUARGA",
          "NPWP",
          "BUKU_NIKAH",
          "SURAT_PERNYATAAN_BELUM_MENIKAH",
          "AKTA_CERAI",
          "SLIP_GAJI",
          "SURAT_KET_KERJA",
          "REKENING_KORAN",
          "SURAT_KET_BELUM_PUNYA_RUMAH",
          "SKU_WIRAUSAHA",
          "LAPORAN_KEUANGAN",
          "LEGALITAS_LAINNYA",
          "PAS_FOTO",
          "FOTO_TEMPAT_USAHA",
          "DENAH_LOKASI_USAHA",
          "FOTO_LOKASI_KERJA",
          "DENAH_LOKASI_KERJA",
          "REKENING_KORAN_USAHA_6BLN",
          "SPT_TAHUNAN",
        ].includes(docKey);

        if (isApplicantDoc && primaryPemohon) {
          await tx.dokumenPemohon.upsert({
            where: {
              pemohon_transaksi_id_jenis: {
                pemohon_transaksi_id: primaryPemohon.id,
                jenis: docKey,
              },
            },
            create: {
              pemohon_transaksi_id: primaryPemohon.id,
              jenis: docKey,
              status: isChecked ? "SUDAH" : "BELUM",
              diterima_at: isChecked ? todayDateOnlyUTC() : null,
            },
            update: {
              status: isChecked ? "SUDAH" : "BELUM",
              diterima_at: isChecked ? todayDateOnlyUTC() : null,
            },
          });
        } else if (!isApplicantDoc) {
          await tx.dokumenTransaksi.upsert({
            where: {
              transaksi_id_jenis: {
                transaksi_id: existingTrx.id,
                jenis: docKey,
              },
            },
            create: {
              transaksi_id: existingTrx.id,
              jenis: docKey,
              status: isChecked ? "SUDAH" : "BELUM",
              diterima_at: isChecked ? todayDateOnlyUTC() : null,
            },
            update: {
              status: isChecked ? "SUDAH" : "BELUM",
              diterima_at: isChecked ? todayDateOnlyUTC() : null,
            },
          });
        }
      }
    }

    // 7. Gate checks when advancing
    // A. Documentation Gate (Leaving PEMBERKASAN)
    if (isAdvancing && currentIndex === 0 && targetIndex > 0) {
      if (existingTrx.metode_bayar === "KPR") {
        if (!primaryPemohon) {
          throw new Error("Pemberkasan KPR memerlukan minimal 1 pemohon utama berstatus AKTIF.");
        }

        const readiness = evaluateKprPengajuanReadiness({
          kategori: existingTrx.unit.tipe.kategori,
          statusPernikahan: primaryPemohon.status_pernikahan,
          statusPekerjaan: primaryPemohon.status_pekerjaan,
          transaksiDokumen: existingTrx.dokumen,
          pemohonDokumen: primaryPemohon.dokumen_pemohon,
        });

        if (!readiness.isProfileComplete) {
          throw new Error(`Pemberkasan belum lengkap: ${readiness.profileErrorMessage}`);
        }

        if (!readiness.isReady) {
          const missingLabels = readiness.missingDocs.map((d) => d.label).join(", ");
          throw new Error(
            `Dokumen pemberkasan belum lengkap: Dokumen [${missingLabels}] wajib ditandai SUDAH sebelum dapat melanjutkan tahap transaksi.`
          );
        }
      } else {
        const readiness = evaluateCashDocumentReadiness({
          metode: existingTrx.metode_bayar,
          kategori: existingTrx.unit.tipe.kategori,
          statusPernikahan: primaryPemohon?.status_pernikahan,
          transaksiDokumen: existingTrx.dokumen,
          pemohonDokumen: primaryPemohon?.dokumen_pemohon ?? [],
          gate: "PENGAJUAN",
        });

        if (!readiness.isReady) {
          const missingLabels = readiness.missingDocs.map((d) => d.label).join(", ");
          throw new Error(
            `Dokumen pemberkasan belum lengkap: Dokumen [${missingLabels}] wajib ditandai SUDAH sebelum dapat melanjutkan tahap transaksi.`
          );
        }
      }
    }

    // A2. Documentation Gate before AKAD for Cash
    if (existingTrx.metode_bayar !== "KPR" && toDetail === "AKAD" && isAdvancing && !isRegression) {
      const cashAkadEval = evaluateCashDocumentReadiness({
        metode: existingTrx.metode_bayar,
        kategori: existingTrx.unit.tipe.kategori,
        statusPernikahan: primaryPemohon?.status_pernikahan,
        transaksiDokumen: existingTrx.dokumen,
        pemohonDokumen: primaryPemohon?.dokumen_pemohon ?? [],
        gate: "ALL",
      });

      if (!cashAkadEval.isReady) {
        const missingLabels = cashAkadEval.missingDocs.map((d) => d.label).join(", ");
        throw new Error(
          `Akad belum dapat diproses: Dokumen persyaratan [${missingLabels}] wajib lengkap sebelum Akad.`
        );
      }
    }

    // B. KPR Gates
    let chosenPengajuanId = existingTrx.pengajuan_kpr_terpilih_id;
    if (existingTrx.metode_bayar === "KPR") {
      if (toDetail === "AKAD") {
        const sp3kApps = existingTrx.pengajuan_kpr.filter(
          (p) => p.status === "SP3K"
        );

        if (sp3kApps.length === 0 && !isSameStage) {
          throw new Error(
            "Akad KPR belum dapat diproses: Memerlukan minimal satu Pengajuan KPR yang telah berstatus SP3K dari Bank."
          );
        }

        if (sp3kApps.length === 1) {
          chosenPengajuanId = sp3kApps[0].id;
        } else if (sp3kApps.length > 1) {
          const selectedId =
            pengajuanTerpilihId || existingTrx.pengajuan_kpr_terpilih_id;
          if (!selectedId || !sp3kApps.some((p) => p.id === selectedId)) {
            throw new Error(
              "Terdapat lebih dari satu SP3K yang terbit. Silakan pilih bank pembiaya sebelum melanjutkan ke Akad."
            );
          }
          chosenPengajuanId = selectedId;
        }

        if (chosenPengajuanId) {
          const chosenApp = existingTrx.pengajuan_kpr.find(
            (p) => p.id === chosenPengajuanId
          );
          if (!chosenApp || chosenApp.status !== "SP3K") {
            throw new Error(
              "Akad KPR belum dapat diproses: Bank pembiaya yang dipilih harus berstatus SP3K dari Bank."
            );
          }

          // Verifikasi status pemohon terkait pengajuan terpilih
          if (chosenApp.pemohon_transaksi.status !== "AKTIF") {
            throw new Error(
              "Akad KPR belum dapat diproses: Pemohon pada pengajuan bank terpilih wajib berstatus AKTIF."
            );
          }

          // Validasi dokumentasi lengkap untuk pengajuan terpilih sebelum AKAD
          if (isAdvancing && !isRegression) {
            const chosenApplicant = chosenApp.pemohon_transaksi;
            const akadDocEval = evaluateKprAkadReadiness({
              kategori: existingTrx.unit.tipe.kategori,
              statusPernikahan: chosenApplicant.status_pernikahan,
              statusPekerjaan: chosenApplicant.status_pekerjaan,
              transaksiDokumen: existingTrx.dokumen,
              pemohonDokumen: chosenApplicant.dokumen_pemohon,
              bankDokumen: chosenApp.dokumen,
              bankDokumenTambahan: chosenApp.dokumen_tambahan,
              pengajuanId: chosenApp.id,
            });

            if (!akadDocEval.isProfileComplete) {
              throw new Error(`Pemberkasan belum lengkap: ${akadDocEval.profileErrorMessage}`);
            }

            if (!akadDocEval.isReady) {
              throw new Error(
                `Akad belum dapat diproses: Dokumen persyaratan [${akadDocEval.missingLabels.join(", ")}] wajib lengkap sebelum Akad.`
              );
            }
          }
        }

        // Cek Pembayaran DP Gate untuk KPR
        const dpPaid = existingTrx.pembayaran
          .filter((p) => p.jenis_pembayaran === "DP" || p.jenis_pembayaran === "ITJ")
          .reduce((sum, p) => sum + Number(p.nominal), 0);
        const targetDp = Number(existingTrx.target_dp);

        if (dpPaid < targetDp) {
          throw new Error(
            `Akad KPR belum dapat diproses: Pembayaran uang muka yang masuk (Rp ${dpPaid.toLocaleString(
              "id-ID"
            )}) belum memenuhi target DP (Rp ${targetDp.toLocaleString("id-ID")}).`
          );
        }

        if (!tglAkad?.trim() && !existingTrx.tgl_akad) {
          throw new Error("Tanggal pelaksanaan Akad wajib diisi.");
        }

        if (!namaNotaris?.trim() && !existingTrx.nama_notaris) {
          throw new Error("Nama Notaris/PPAT rekanan bank wajib diisi.");
        }

        // Batalkan seluruh pengajuan bank aktif lainnya secara atomik (active_bank_id = null)
        if (chosenPengajuanId && !isSameStage) {
          const othersToCancel = existingTrx.pengajuan_kpr.filter(
            (p) =>
              p.id !== chosenPengajuanId &&
              p.status !== "DITOLAK" &&
              p.status !== "DIBATALKAN"
          );

          for (const other of othersToCancel) {
            await tx.pengajuanKPR.update({
              where: { id: other.id },
              data: {
                status: "DIBATALKAN",
                active_bank_id: null,
                catatan: "Tidak dipilih sebagai bank pembiaya",
                tanggal_keputusan: new Date(),
              },
            });

            await tx.pengajuanKPRLog.create({
              data: {
                pengajuan_id: other.id,
                status_sebelum: other.status,
                status_sesudah: "DIBATALKAN",
                actor_id: actorId,
                catatan: "Tidak dipilih sebagai bank pembiaya",
              },
            });
          }

          const chosenApp = existingTrx.pengajuan_kpr.find(
            (p) => p.id === chosenPengajuanId
          );
          const chosenBankName = chosenApp?.bank?.nama || "Bank";

          await logActivity(tx, {
            entityType: "PENGAJUAN_KPR",
            entityId: chosenPengajuanId,
            action: "KPR_BANK_SELECTED",
            leadId: existingTrx.itj?.lead_id || null,
            transaksiId: existingTrx.id,
            tahapDetail: toDetail,
            actorId,
            summaryContext: {
              actorName: actorUser?.nama,
              bankName: chosenBankName,
              cancelledCount: othersToCancel.length,
              blok: existingTrx.unit?.blok,
            },
            after: {
              pengajuan_id: chosenPengajuanId,
              bank_nama: chosenBankName,
              cancelled_count: othersToCancel.length,
            },
          });
        }
      }
    }

    // C. Payment Settlement Gates (Cash)
    const totalPaid = existingTrx.pembayaran.reduce(
      (sum, p) => sum + Number(p.nominal),
      0
    );
    const hargaDeal = Number(existingTrx.harga_deal);

    if (toDetail === "PEMBAYARAN_BERTAHAP" && existingTrx.metode_bayar === "CASH_TEMPO") {
      const itjPaid = existingTrx.pembayaran
        .filter((p) => p.jenis_pembayaran === "ITJ")
        .reduce((sum, p) => sum + Number(p.nominal), 0);
      const targetItj = Number(existingTrx.target_itj);
      if (itjPaid < targetItj) {
        throw new Error(
          `Tahap Pembayaran Bertahap belum dapat dimulai: Pembayaran ITJ (Rp ${itjPaid.toLocaleString(
            "id-ID"
          )}) belum memenuhi target ITJ (Rp ${targetItj.toLocaleString("id-ID")}).`
        );
      }
    }

    if (toDetail === "PELUNASAN") {
      if (totalPaid < hargaDeal) {
        const sisa = hargaDeal - totalPaid;
        throw new Error(
          `Tahap Pelunasan belum dapat dicatat: Total penerimaan yang sah (Rp ${totalPaid.toLocaleString(
            "id-ID"
          )}) belum melunasi harga deal (Rp ${hargaDeal.toLocaleString(
            "id-ID"
          )}). Sisa tagihan: Rp ${sisa.toLocaleString("id-ID")}.`
        );
      }
    }

    if (toDetail === "AKAD" && existingTrx.metode_bayar !== "KPR") {
      if (totalPaid < hargaDeal) {
        throw new Error(
          `Akad (Cash) belum dapat diproses: Pembayaran belum lunas 100%. Sisa tagihan: Rp ${(
            hargaDeal - totalPaid
          ).toLocaleString("id-ID")}.`
        );
      }

      if (!tglAkad?.trim() && !existingTrx.tgl_akad) {
        throw new Error("Tanggal pelaksanaan Akad wajib diisi.");
      }

      if (!namaNotaris?.trim() && !existingTrx.nama_notaris) {
        throw new Error("Nama Notaris / PPAT pembuat akta wajib diisi.");
      }
    }

    // D. BAST Handover Checklist Gates
    if (toDetail === "BAST") {
      if (userRole && userRole !== "ADMIN") {
        throw new Error("Hanya Admin yang berwenang menyelesaikan serah terima (BAST).");
      }

      const isKavling = existingTrx.unit?.tipe?.kategori === "KAVLING";
      if (isKavling) {
        if (!tglBast?.trim() && !existingTrx.tgl_bast) {
          throw new Error("Tanggal serah terima (BAST) fisik lahan wajib diisi.");
        }
      } else {
        const allItemEnums = Object.values(ItemBAST);
        const currentChecklists = await tx.checklistBAST.findMany({
          where: { transaksi_id: existingTrx.id },
        });
        const checklistMap = new Map<ItemBAST, StatusBAST>(
          currentChecklists.map((b) => [b.item, b.status])
        );
        const incomplete = allItemEnums.filter(
          (item) => checklistMap.get(item) !== "LENGKAP"
        );
        if (incomplete.length > 0) {
          throw new Error(
            `Serah Terima (BAST) gagal: Masih terdapat ${incomplete.length} dari ${allItemEnums.length} item checklist serah terima unit yang belum lengkap.`
          );
        }
      }
    }

    // 8. Actual Date Milestone Validation
    const todayStr = todayWIB();
    const closingStr = toWibDay(existingTrx.closing_at);

    // if (tglAkad?.trim()) {
    //   const akadStr = tglAkad.trim();
    //   if (akadStr > todayStr) {
    //     throw new Error("Tanggal pelaksanaan Akad tidak boleh di masa depan.");
    //   }
    //   if (closingStr && akadStr < closingStr) {
    //     throw new Error(
    //       `Tanggal Akad (${akadStr}) tidak boleh mendahului tanggal closing ITJ (${closingStr}).`
    //     );
    //   }
    // }

    // if (tglBast?.trim()) {
    //   const bastStr = tglBast.trim();
    //   if (bastStr > todayStr) {
    //     throw new Error("Tanggal pelaksanaan BAST tidak boleh di masa depan.");
    //   }
    //   const effectiveAkad = tglAkad?.trim() || toWibDay(existingTrx.tgl_akad);
    //   if (effectiveAkad && bastStr < effectiveAkad) {
    //     throw new Error(
    //       `Tanggal BAST (${bastStr}) tidak boleh mendahului tanggal Akad (${effectiveAkad}).`
    //     );
    //   }
    //   if (closingStr && bastStr < closingStr) {
    //     throw new Error(
    //       `Tanggal BAST (${bastStr}) tidak boleh mendahului tanggal closing ITJ (${closingStr}).`
    //     );
    //   }
    // }

    if (lunasAt?.trim()) {
      const lunasStr = lunasAt.trim();
      if (lunasStr > todayStr) {
        throw new Error("Tanggal pelunasan tidak boleh di masa depan.");
      }
    }

    // 9. Build Transaksi Update Payload
    const updateData: Prisma.TransaksiUpdateInput = {
      tahap_detail: toDetail,
    };

    if (namaNotaris !== undefined) {
      updateData.nama_notaris = namaNotaris?.trim() || null;
    }

    if (jenisAkad !== undefined) {
      updateData.jenis_akad = (jenisAkad as JenisAkad) ?? null;
    }

    if (catatanAdmin !== undefined) {
      updateData.catatan_admin = catatanAdmin?.trim() || null;
    }

    if (rencanaAkadAt !== undefined) {
      updateData.rencana_akad_at = rencanaAkadAt?.trim()
        ? parseDateOnlyUTC(rencanaAkadAt)
        : null;
    }

    if (rencanaBastAt !== undefined) {
      updateData.rencana_bast_at = rencanaBastAt?.trim()
        ? parseDateOnlyUTC(rencanaBastAt)
        : null;
    }

    // Set actual milestone dates when entering corresponding stages
    if (toDetail === "AKAD") {
      const actualAkad = tglAkad?.trim()
        ? parseDateOnlyUTC(tglAkad)
        : existingTrx.tgl_akad || todayDateOnlyUTC();
      updateData.tgl_akad = actualAkad;
      if (existingTrx.metode_bayar === "KPR") {
        updateData.pengajuan_kpr_terpilih = chosenPengajuanId
          ? { connect: { id: chosenPengajuanId } }
          : undefined;
      }
      // If jenis_akad not set yet, default to AJB for Cash, or PPJB for KPR if unspecified
      if (!updateData.jenis_akad && !existingTrx.jenis_akad) {
        updateData.jenis_akad = existingTrx.metode_bayar === "KPR" ? "PPJB" : "AJB";
      }
    }

    if (toDetail === "PELUNASAN") {
      const actualLunas = lunasAt?.trim()
        ? parseDateOnlyUTC(lunasAt)
        : existingTrx.lunas_at || todayDateOnlyUTC();
      updateData.lunas_at = actualLunas;
    }

    if (toDetail === "BAST") {
      const actualBast = tglBast?.trim()
        ? parseDateOnlyUTC(tglBast)
        : existingTrx.tgl_bast || todayDateOnlyUTC();
      updateData.tgl_bast = actualBast;
    }

    // If regressing backwards, reset dates beyond target
    if (isRegression) {
      if (toDetail !== "BAST") {
        updateData.tgl_bast = null;
      }
      if (toDetail !== "AKAD" && toDetail !== "BAST") {
        updateData.tgl_akad = null;
        updateData.pengajuan_kpr_terpilih = { disconnect: true };
      }
      if (toDetail === "PEMBERKASAN" || toDetail === "PROSES_BANK" || toDetail === "PEMBAYARAN_BERTAHAP") {
        updateData.lunas_at = null;
      }
    }

    // Cancellation side effects
    if (isCancellation) {
      updateData.cancelled_at = new Date();
      updateData.alasan_batal = (alasanBatal || catatanAdmin || "").trim() || "Dibatalkan";
      updateData.active_unit = { disconnect: true };

      // Set all active pengajuan KPR to DIBATALKAN with active_bank_id = null
      const activePengajuanList = existingTrx.pengajuan_kpr.filter(
        (p) => p.status !== "DITOLAK" && p.status !== "DIBATALKAN"
      );
      for (const p of activePengajuanList) {
        await tx.pengajuanKPR.update({
          where: { id: p.id },
          data: {
            status: "DIBATALKAN",
            active_bank_id: null,
            catatan: "Transaksi dibatalkan",
            tanggal_keputusan: new Date(),
          },
        });
      }

      // Batalkan SPR aktif jika ada
      const activeSprToCancel = await tx.spr.findUnique({
        where: { active_transaksi_id: transaksiId },
      });
      if (activeSprToCancel) {
        await tx.spr.update({
          where: { id: activeSprToCancel.id },
          data: {
            status: "DIBATALKAN",
            active_transaksi_id: null,
          },
        });
        await logActivity(tx, {
          entityType: "SPR",
          entityId: activeSprToCancel.id,
          action: "SPR_CANCELLED",
          leadId: existingTrx.itj?.lead_id || null,
          transaksiId,
          tahapDetail: "BATAL",
          actorId,
          summaryContext: {
            nomorSpr: activeSprToCancel.nomor_spr,
            blok: existingTrx.unit.blok,
            alasan: updateData.alasan_batal,
          },
        });
      }

      // Lepaskan primary_active_transaksi_id
      await tx.pemohonTransaksi.updateMany({
        where: {
          transaksi_id: transaksiId,
          primary_active_transaksi_id: { not: null },
        },
        data: {
          primary_active_transaksi_id: null,
        },
      });
    }

    // 10. Execute atomic update with Concurrency Guard
    const affected = await tx.transaksi.updateMany({
      where: {
        id: transaksiId,
        tahap_detail: fromDetail,
        version: version,
      },
      data: {
        tahap_detail: toDetail,
        tahap_since: isSameStage ? undefined : new Date(),
        nama_notaris: updateData.nama_notaris,
        jenis_akad: (updateData.jenis_akad as JenisAkad) ?? existingTrx.jenis_akad,
        catatan_admin: updateData.catatan_admin,
        rencana_akad_at: updateData.rencana_akad_at,
        rencana_bast_at: updateData.rencana_bast_at,
        tgl_akad: updateData.tgl_akad,
        lunas_at: updateData.lunas_at,
        tgl_bast: updateData.tgl_bast,
        cancelled_at: updateData.cancelled_at,
        alasan_batal: updateData.alasan_batal,
        active_unit_id: isCancellation ? null : existingTrx.active_unit_id,
        pengajuan_kpr_terpilih_id:
          toDetail === "AKAD" && existingTrx.metode_bayar === "KPR"
            ? chosenPengajuanId
            : isRegression && toDetail !== "BAST"
              ? null
              : existingTrx.pengajuan_kpr_terpilih_id,
        version: { increment: 1 },
      },
    });

    if (affected.count !== 1) {
      throw new Error(
        "Data transaksi telah diubah oleh pengguna lain. Halaman akan dimuat ulang."
      );
    }

    // 11. Unit Inventory Status Management
    if (toDetail === "AKAD") {
      await tx.masterUnit.update({
        where: { id: existingTrx.unit_id },
        data: { status_unit: "SOLD" },
      });
    }

    if (
      (existingTrx.tahap_detail === "AKAD" ||
        (existingTrx.tahap_detail as string) === "AKAD_KREDIT" ||
        (existingTrx.tahap_detail as string) === "AJB") &&
      isRegression
    ) {
      await tx.masterUnit.update({
        where: { id: existingTrx.unit_id },
        data: { status_unit: "BOOKED" },
      });
    }

    if (isCancellation) {
      const otherActive = await tx.transaksi.findFirst({
        where: {
          unit_id: existingTrx.unit_id,
          id: { not: existingTrx.id },
          tahap_detail: { not: "BATAL" },
        },
      });

      if (!otherActive) {
        await tx.masterUnit.update({
          where: { id: existingTrx.unit_id },
          data: { status_unit: "AVAILABLE" },
        });
      } else {
        const isSold =
          otherActive.tahap_detail === "AKAD" ||
          (otherActive.tahap_detail as string) === "AKAD_KREDIT" ||
          (otherActive.tahap_detail as string) === "AJB" ||
          otherActive.tahap_detail === "BAST";
        await tx.masterUnit.update({
          where: { id: existingTrx.unit_id },
          data: { status_unit: isSold ? "SOLD" : "BOOKED" },
        });
      }
    }

    // 12. Audit Logging: TransaksiTahapLog & Aktivitas
    if (!isSameStage || isCancellation) {
      let finalLogCatatan = (catatanAdmin || "").trim() || null;
      if (toDetail === "BAST" && existingTrx.unit?.tipe?.kategori === "KAVLING") {
        const kavlingNote =
          "Serah terima fisik lahan dikonfirmasi: patok batas dan aksesibilitas lahan terverifikasi.";
        finalLogCatatan = finalLogCatatan
          ? `${finalLogCatatan} • ${kavlingNote}`
          : kavlingNote;
      }

      await tx.transaksiTahapLog.create({
        data: {
          transaksi_id: existingTrx.id,
          actor_id: actorId,
          detail_sebelum: fromDetail,
          detail_sesudah: toDetail,
          catatan: finalLogCatatan,
        },
      });

      // Record Unified ActivityLog
      let stageAction: ActivityAction = "STAGE_ADVANCED";
      if (isCancellation) {
        stageAction = "TRANSAKSI_CANCELLED";
      } else if (isRegression) {
        stageAction = "STAGE_REVERTED";
      } else if (toDetail === "AKAD") {
        stageAction = "AKAD_CONFIRMED";
      } else if (toDetail === "BAST") {
        stageAction = "BAST_CONFIRMED";
      }

      const toIsoOrNull = (val: unknown): string | null => {
        if (!val) return null;
        if (val instanceof Date) return val.toISOString();
        if (typeof val === "string") return val;
        return null;
      };

      const toWibOrNull = (val: unknown): string | null => {
        if (!val) return null;
        if (val instanceof Date || typeof val === "string") return toWibDay(val);
        return null;
      };

      const actualLeadId = existingTrx.itj?.lead_id;

      await logActivity(tx, {
        entityType: "TRANSAKSI",
        entityId: existingTrx.id,
        action: stageAction,
        leadId: actualLeadId || null,
        transaksiId: existingTrx.id,
        tahapDetail: toDetail,
        actorId,
        summaryContext: {
          actorName: actorUser?.nama,
          blok: existingTrx.unit?.blok,
          stageName: MAKRO_OF[toDetail],
          prevStageName: MAKRO_OF[fromDetail],
          alasan: alasanBatal || catatanAdmin,
          isKavling: existingTrx.unit?.tipe?.kategori === "KAVLING",
        },
        before: {
          tahap_detail: fromDetail,
        },
        after: {
          tahap_detail: toDetail,
          tgl_akad: toWibOrNull(updateData.tgl_akad),
          lunas_at: toWibOrNull(updateData.lunas_at),
          tgl_bast: toWibOrNull(updateData.tgl_bast),
          cancelled_at: toIsoOrNull(updateData.cancelled_at),
        },
      });
    }

    // Return updated transaction
    return await tx.transaksi.findUniqueOrThrow({
      where: { id: transaksiId },
      include: {
        customer: true,
        unit: { include: { tipe: true } },
        itj: true,
        pengajuan_kpr_terpilih: { include: { bank: true } },
      },
    });
  });
}
