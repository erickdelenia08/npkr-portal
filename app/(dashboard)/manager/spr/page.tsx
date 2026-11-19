import React from "react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { FileCheck2, FileText, CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { ManagerSprTable, SprRegisterRow } from "@/components/tables/manager-spr-table";

export const metadata = {
  title: "Register Dokumen SPR | NPKR Portal",
  description: "Daftar penomoran resmi dan snapshot Surat Pemesanan Rumah (SPR)",
};

export default async function ManagerSprPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const role = session.user.role;
  if (role !== "ADMIN" && role !== "MANAGER" && role !== "DIRECTOR") {
    notFound();
  }

  // Fetch initial statistics
  const [totalCount, activeCount, replacedCount, cancelledCount] = await Promise.all([
    prisma.spr.count(),
    prisma.spr.count({ where: { status: "AKTIF" } }),
    prisma.spr.count({ where: { status: "DIGANTIKAN" } }),
    prisma.spr.count({ where: { status: "DIBATALKAN" } }),
  ]);

  // Fetch initial data (latest 50 items)
  const sprItems = await prisma.spr.findMany({
    take: 50,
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
  });

  const formattedItems: SprRegisterRow[] = sprItems.map((s) => ({
    ...s,
    created_by: s.created_by,
    transaksi: s.transaksi,
    harga_deal: Number(s.harga_deal),
    target_dp: Number(s.target_dp),
    target_itj: s.target_itj ? Number(s.target_itj) : null,
    plafond_kpr: s.plafond_kpr ? Number(s.plafond_kpr) : null,
  }));

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-deep-teal flex items-center justify-center">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold font-heading text-carbon-ink">
              Buku Register SPR
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate mt-1">
            Penomoran berurutan resmi Surat Pemesanan Rumah (SPR) dan snapshot data identitas transaksi.
          </p>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-lg bg-white border border-mist shadow-subtle flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-carbon-ink flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate block">Total Diterbitkan</span>
            <span className="text-lg font-bold font-mono text-carbon-ink">{totalCount}</span>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-white border border-mist shadow-subtle flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate block">SPR Aktif</span>
            <span className="text-lg font-bold font-mono text-emerald-600">{activeCount}</span>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-white border border-mist shadow-subtle flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <RefreshCw className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate block">Digantikan (Re-issue)</span>
            <span className="text-lg font-bold font-mono text-amber-600">{replacedCount}</span>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-white border border-mist shadow-subtle flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <XCircle className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate block">Dibatalkan</span>
            <span className="text-lg font-bold font-mono text-rose-600">{cancelledCount}</span>
          </div>
        </div>
      </div>

      {/* Main Table Component */}
      <ManagerSprTable
        initialData={formattedItems}
        total={totalCount}
        page={1}
        limit={50}
        totalPages={Math.ceil(totalCount / 50) || 1}
      />
    </div>
  );
}
