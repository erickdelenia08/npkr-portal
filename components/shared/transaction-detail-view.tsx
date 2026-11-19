import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { toWibDay } from "@/lib/date/wib";
import { MAKRO_OF } from "@/lib/transaksi/stage-map";
import { DynamicActionPanel } from "@/components/forms/dynamic-action-panel";
import { QuickPrintActions } from "@/components/forms/quick-print-actions";
import { HandoverTransaksiDialog } from "@/components/forms/handover-dialog";
import { buildTransactionJourney } from "@/lib/journey/journey-service";
import { TransactionJourneyView } from "@/components/journey/transaction-journey-view";
import { TransactionCustomerUnitAccordions } from "@/components/shared/transaction-customer-unit-accordions";
import {
  TransactionFinancialSummary,
  TransactionPaymentTable,
  type PlainPaymentItem,
} from "@/components/shared/transaction-financial-summary";

export interface TransactionDetailViewProps {
  trxId: number;
  backHref?: string;
  backLabel?: string;
}

export async function TransactionDetailView({
  trxId,
  backHref = "/admin/transaksi",
  backLabel = "Kembali ke Pantauan Transaksi",
}: TransactionDetailViewProps) {
  if (!Number.isSafeInteger(trxId) || trxId <= 0) {
    notFound();
  }

  const session = await auth();
  const currentUserId = Number(session?.user?.id);
  const currentUserRole = session?.user?.role;
  const isManager = currentUserRole === "MANAGER";

  const transaksi = await prisma.transaksi.findUnique({
    where: { id: trxId },
    include: {
      customer: true,
      itj: {
        select: {
          id: true,
          lead_id: true,
        },
      },
      dokumen: true,
      pemohon_transaksi: {
        include: {
          dokumen_pemohon: true,
        },
        orderBy: {
          urutan: "asc",
        },
      },
      pengajuan_kpr: {
        include: {
          bank: true,
          pemohon_transaksi: true,
          dokumen: true,
          dokumen_tambahan: true,
          logs: {
            include: {
              actor: {
                select: {
                  nama: true,
                },
              },
            },
            orderBy: {
              created_at: "desc",
            },
          },
        },
        orderBy: {
          nomor_pengajuan: "desc",
        },
      },
      riwayat_pemohon: {
        include: {
          bank: true,
          pemohon_lama: {
            select: {
              id: true,
              nama: true,
              nik: true,
            },
          },
          pemohon_baru: {
            select: {
              id: true,
              nama: true,
              nik: true,
            },
          },
          pengajuan_lama: {
            select: {
              id: true,
              nomor_pengajuan: true,
              status: true,
            },
          },
          pengajuan_baru: {
            select: {
              id: true,
              nomor_pengajuan: true,
              status: true,
            },
          },
          actor: {
            select: {
              id: true,
              nama: true,
            },
          },
        },
        orderBy: {
          created_at: "desc",
        },
      },
      checklist_bast: true,
      spr: {
        where: { status: "AKTIF" },
        take: 1,
      },
      unit: {
        include: {
          tipe: true,
        },
      },
      pic: {
        select: {
          id: true,
          nama: true,
          no_hp: true,
        },
      },
      pembayaran: {
        include: {
          penerima: {
            select: {
              id: true,
              nama: true,
            },
          },
        },
        orderBy: [{ tgl_bayar: "desc" }, { id: "desc" }],
      },
    },
  });

  if (!transaksi) {
    notFound();
  }

  // PIC-based Access Control
  const canEdit =
    (Number.isSafeInteger(currentUserId) && currentUserId === transaksi.pic_id) ||
    currentUserRole === "ADMIN";

  const canHandover = canEdit || currentUserRole === "MANAGER";
  const canManagePayment = currentUserRole === "ADMIN" || currentUserRole === "MANAGER";

  const primaryPemohon =
    transaksi.pemohon_transaksi.find((p) => p.is_primary && p.status === "AKTIF") ||
    transaksi.pemohon_transaksi.find((p) => p.status === "AKTIF") ||
    transaksi.pemohon_transaksi[0] ||
    null;

  const activeSubmissions = transaksi.pengajuan_kpr.filter(
    (p) => primaryPemohon?.id && p.pemohon_transaksi_id === primaryPemohon.id
  );

  const activeSpr = transaksi.spr[0] || null;
  const hasSp3k = transaksi.pengajuan_kpr.some((p) => p.status === "SP3K");

  // Fetch or auto-seed master bank list
  let masterBanks = await prisma.bank.findMany({
    where: { is_active: true },
    orderBy: { nama: "asc" },
  });

  if (masterBanks.length === 0) {
    await prisma.bank.createMany({
      data: [
        { nama: "Bank BTN", kode: "BTN" },
        { nama: "Bank BRI", kode: "BRI" },
        { nama: "Bank BNI", kode: "BNI" },
      ],
      skipDuplicates: true,
    });
    masterBanks = await prisma.bank.findMany({
      where: { is_active: true },
      orderBy: { nama: "asc" },
    });
  }

  const journeyData = isManager ? await buildTransactionJourney(transaksi.id) : null;

  const formatDate = (date: Date): string =>
    new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);

  // Financial calculations (excluding voided payments)
  const hargaDeal = Number(transaksi.harga_deal);
  const targetItj = Number(transaksi.target_itj);
  const targetDp = Number(transaksi.target_dp);

  const validPayments = transaksi.pembayaran.filter((p) => !p.is_void);

  const itjPaid = validPayments
    .filter((p) => p.jenis_pembayaran === "ITJ")
    .reduce((sum, p) => sum + Number(p.nominal), 0);

  const dpPaid = validPayments
    .filter((p) => p.jenis_pembayaran === "DP")
    .reduce((sum, p) => sum + Number(p.nominal), 0);

  const totalPaid = validPayments.reduce(
    (sum, p) => sum + Number(p.nominal),
    0
  );

  const sisaItj = Math.max(0, targetItj - itjPaid);
  const sisaDp = Math.max(0, targetDp - dpPaid);
  const sisaPelunasan = Math.max(0, hargaDeal - totalPaid);

  const lastPayment =
    validPayments.length > 0
      ? [...validPayments].sort(
        (a, b) =>
          new Date(b.tgl_bayar).getTime() - new Date(a.tgl_bayar).getTime()
      )[0]
      : null;
  const lastPaymentDate = lastPayment
    ? lastPayment.tgl_bayar.toISOString()
    : null;

  const payments: PlainPaymentItem[] = transaksi.pembayaran.map((p) => ({
    id: p.id,
    tanggal: p.tgl_bayar ? p.tgl_bayar.toISOString() : p.created_at.toISOString(),
    jenis: p.jenis_pembayaran,
    noKwitansi: p.no_kwitansi,
    nominal: Number(p.nominal),
    penerima: p.penerima?.nama || "Admin",
    catatan: p.catatan || "",
    isVoid: p.is_void,
    voidReason: p.void_reason || null,
  }));

  function getInitials(name: string) {
    if (!name) return "NN";
    // Pecah berdasarkan spasi, ambil karakter pertama dari maksimal 2 kata pertama
    const words = name.trim().split(/\s+/);
    if (words.length === 1) return words[0].substring(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  function formatName(name?: string | null): string {
    if (!name) return "-";
    return name
      .toLowerCase()
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      {/* ─── 1. HEADER & READ-ONLY BANNER ─── */}
      {/* Header Card */}
      {/* Header Card */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-mist shadow-subtle flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 sm:gap-5">

        {/* Bagian Kiri: Avatar, Informasi Konsumen, Unit & Status */}
        <div className="flex items-center gap-3 sm:gap-4">

          {/* Avatar Inisial (Center Vertikal Terjamin) */}
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-teal-50 text-deep-teal border border-teal-100 flex items-center justify-center text-lg sm:text-xl font-bold shrink-0">
            {getInitials(transaksi.customer.nama_ktp)}
          </div>

          {/* Teks & Meta (Bungkus flex-1 agar teks tidak mendorong avatar) */}
          <div className="space-y-1.5 sm:space-y-2 flex-1 min-w-0">
            {/* Nama & Badges */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
              <h1 className="text-xl sm:text-2xl font-bold text-carbon-ink tracking-tight truncate">
                {formatName(transaksi.customer.nama_ktp)}
              </h1>

              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-bold tracking-wide bg-bone text-graphite border border-mist shrink-0">
                  Blok {transaksi.unit.blok}
                </span>
                <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-bold tracking-wide bg-teal-50 text-deep-teal border border-teal-200 shrink-0">
                  {MAKRO_OF[transaksi.tahap_detail]}
                </span>
              </div>
            </div>

            {/* Metadata Tanggal & PIC */}
            <p className="text-[11px] sm:text-xs text-slate font-medium flex items-center gap-1.5 flex-wrap">
              <span>Dibuat {formatDate(transaksi.created_at)}</span>
              <span className="text-fog">•</span>
              <span>
                PIC: <span className="font-bold text-carbon-ink">{transaksi.pic.nama}</span>
              </span>
            </p>
          </div>
        </div>

        {/* Bagian Kanan: Quick Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-4 lg:pt-0 border-t lg:border-t-0 border-mist w-full lg:w-auto">
          {canHandover && (
            <div className="w-full sm:w-auto">
              <HandoverTransaksiDialog
                transaksiId={transaksi.id}
                blokUnit={transaksi.unit.blok}
                currentPicId={transaksi.pic_id}
                currentPicName={transaksi.pic.nama}
                isLocked={
                  transaksi.tahap_detail === "BAST" ||
                  transaksi.tgl_bast !== null ||
                  transaksi.tahap_detail === "BATAL" ||
                  transaksi.cancelled_at !== null
                }
                lockedReason={
                  transaksi.tahap_detail === "BATAL" || transaksi.cancelled_at !== null
                    ? "Transaksi dibatalkan, penugasan PIC terkunci."
                    : "Transaksi selesai (BAST), penugasan PIC terkunci."
                }
              />
            </div>
          )}
          <div className="w-full sm:w-auto">
            <QuickPrintActions
              transaksiId={transaksi.id}
              hasPembayaran={transaksi.pembayaran.length > 0}
              activeSprNumber={activeSpr?.nomor_spr ?? null}
            />
          </div>
        </div>
      </div>

      {/* ─── 2. CUSTOMER & UNIT INFO ACCORDIONS ─── */}
      {/* Mobile: Urutan 4 | Desktop: Urutan 2 */}
      <div className="order-2">
        <TransactionCustomerUnitAccordions
          customer={{
            nama_ktp: transaksi.customer.nama_ktp,
            nik: transaksi.customer.nik,
            tempat_lahir: transaksi.customer.tempat_lahir,
            tgl_lahir: transaksi.customer.tgl_lahir,
            alamat_ktp: transaksi.customer.alamat_ktp,
            no_hp: transaksi.customer.no_hp,
          }}
          unit={{
            blok: transaksi.unit.blok,
            tipe: {
              nama_tipe: transaksi.unit.tipe.nama_tipe,
              kategori: transaksi.unit.tipe.kategori,
            },
            metode_bayar: transaksi.metode_bayar,
            tenor_bulan: transaksi.tenor_bulan,
          }}
          transaksiId={transaksi.id}
          unitId={transaksi.unit_id}
          canEdit={canEdit && transaksi.tahap_detail !== "BATAL" && transaksi.tahap_detail !== "BAST"}
          hasSp3k={hasSp3k}
          hasActiveSpr={!!activeSpr}
        />
      </div>

      {/* ─── TRANSACTION JOURNEY (Khusus Role MANAGER) ─── */}
      {isManager && journeyData && (
        <div className="order-5 lg:order-3">
          <TransactionJourneyView journey={journeyData} />
        </div>
      )}

      {/* ─── 3. KARTU PEMBAYARAN KOMPAK (DENGAN SHEET RIWAYAT MOBILE) ─── */}
      {/* Mobile: Urutan 2 | Desktop: Urutan 4 */}
      <div className="order-2 lg:order-4">
        <TransactionFinancialSummary
          transaksiId={transaksi.id}
          hargaDeal={hargaDeal}
          targetItj={targetItj}
          targetDp={targetDp}
          sisaPelunasan={sisaPelunasan}
          totalPaid={totalPaid}
          sisaItj={sisaItj}
          sisaDp={sisaDp}
          payments={payments}
          canEdit={canManagePayment}
        />
      </div>

      {/* ─── 4. PANEL PROGRES TRANSAKSI ─── */}
      {/* Mobile: Urutan 3 | Desktop: Urutan 5 */}
      <div className="order-3 lg:order-5">
        <DynamicActionPanel
          transaksiId={transaksi.id}
          leadId={transaksi.itj.lead_id}
          version={transaksi.version}
          canEdit={canEdit}
          metodeBayar={transaksi.metode_bayar}
          kategoriUnit={transaksi.unit.tipe.kategori}
          statusPernikahan={primaryPemohon?.status_pernikahan ?? null}
          statusPekerjaan={primaryPemohon?.status_pekerjaan ?? null}
          currentTahapDetail={transaksi.tahap_detail}
          initialNotaris={transaksi.nama_notaris}
          initialTglAkad={
            transaksi.tgl_akad ? transaksi.tgl_akad.toISOString() : null
          }
          initialTglBast={
            transaksi.tgl_bast ? transaksi.tgl_bast.toISOString() : null
          }
          initialLunasAt={
            transaksi.lunas_at ? transaksi.lunas_at.toISOString() : null
          }
          initialRencanaAkad={
            transaksi.rencana_akad_at ? transaksi.rencana_akad_at.toISOString() : null
          }
          initialRencanaBast={
            transaksi.rencana_bast_at ? transaksi.rencana_bast_at.toISOString() : null
          }
          initialPengajuanTerpilihId={transaksi.pengajuan_kpr_terpilih_id}
          initialCatatan={transaksi.catatan_admin}
          initialVerifiedDocs={[
            ...transaksi.dokumen
              .filter((d) => d.status === "SUDAH")
              .map((d) => d.jenis),
            ...(primaryPemohon?.dokumen_pemohon
              .filter((d) => d.status === "SUDAH")
              .map((d) => d.jenis) ?? []),
            ...activeSubmissions.flatMap((p) => [
              ...(p.dokumen || [])
                .filter((d) => d.status === "SUDAH")
                .map((d) => `${d.jenis}_${p.id}`),
              ...(p.dokumen_tambahan || [])
                .filter((d) => d.status === "SUDAH")
                .map((d) => `${d.nama_dokumen}_${p.id}`),
            ]),
          ]}
          initialDokumenInfo={[
            ...transaksi.dokumen.map((d) => ({
              jenis: d.jenis,
              diterima_at: d.diterima_at ? toWibDay(d.diterima_at) : null,
            })),
            ...(primaryPemohon?.dokumen_pemohon.map((d) => ({
              jenis: d.jenis,
              diterima_at: d.diterima_at ? toWibDay(d.diterima_at) : null,
            })) ?? []),
            ...activeSubmissions.flatMap((p) => [
              ...(p.dokumen || []).map((d) => ({
                jenis: `${d.jenis}_${p.id}`,
                diterima_at: d.diterima_at ? toWibDay(d.diterima_at) : null,
              })),
              ...(p.dokumen_tambahan || []).map((d) => ({
                jenis: `${d.nama_dokumen}_${p.id}`,
                diterima_at: d.diterima_at ? toWibDay(d.diterima_at) : null,
              })),
            ]),
          ]}
          initialChecklistBast={transaksi.checklist_bast.map((b) => ({
            item: b.item,
            status: b.status,
          }))}
          initialPengajuanKpr={transaksi.pengajuan_kpr}
          masterBanks={masterBanks}
          financialSummary={{
            hargaDeal,
            totalPaid,
            targetDp,
            dpPaid,
            sisaPelunasan,
            sisaDp,
            lastPaymentDate,
          }}
          applicants={transaksi.pemohon_transaksi.map((p) => ({
            id: p.id,
            nama: p.nama,
            nik: p.nik,
            is_primary: p.is_primary,
            status: p.status,
            status_pernikahan: p.status_pernikahan,
            status_pekerjaan: p.status_pekerjaan,
            dokumen_pemohon: p.dokumen_pemohon.map((d) => ({
              jenis: d.jenis,
              status: d.status,
              diterima_at: d.diterima_at ? toWibDay(d.diterima_at) : null,
            })),
          }))}
          riwayatPemohon={transaksi.riwayat_pemohon.map((r) => ({
            id: r.id,
            transaksi_id: r.transaksi_id,
            pemohon_lama_id: r.pemohon_lama_id,
            pemohon_baru_id: r.pemohon_baru_id,
            bank_id: r.bank_id,
            pengajuan_lama_id: r.pengajuan_lama_id,
            pengajuan_baru_id: r.pengajuan_baru_id,
            alasan: r.alasan,
            actor_id: r.actor_id,
            created_at: r.created_at,
            bank: r.bank ? { nama: r.bank.nama, kode: r.bank.kode } : null,
            pemohon_lama: r.pemohon_lama ? { id: r.pemohon_lama.id, nama: r.pemohon_lama.nama, nik: r.pemohon_lama.nik } : null,
            pemohon_baru: r.pemohon_baru ? { id: r.pemohon_baru.id, nama: r.pemohon_baru.nama, nik: r.pemohon_baru.nik } : null,
            pengajuan_lama: r.pengajuan_lama ? { id: r.pengajuan_lama.id, nomor_pengajuan: r.pengajuan_lama.nomor_pengajuan, status: r.pengajuan_lama.status } : null,
            pengajuan_baru: r.pengajuan_baru ? { id: r.pengajuan_baru.id, nomor_pengajuan: r.pengajuan_baru.nomor_pengajuan, status: r.pengajuan_baru.status } : null,
            actor: r.actor ? { id: r.actor.id, nama: r.actor.nama } : null,
          }))}
        />
      </div>

      {/* ─── 5. TABEL RIWAYAT PEMBAYARAN (DESKTOP INLINE) ─── */}
      {/* Mobile: Hidden | Desktop: Urutan 6 */}
      <div className="hidden lg:block lg:order-6">
        <TransactionPaymentTable
          transaksiId={transaksi.id}
          sisaItj={sisaItj}
          sisaDp={sisaDp}
          totalPaid={totalPaid}
          payments={payments}
          canEdit={canManagePayment}
        />
      </div>
    </div>
  );
}
