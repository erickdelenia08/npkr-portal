import React from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireDirectorPage } from "@/lib/dashboard/guard";
import { getDirectorTransactions } from "@/actions/director.action";
import { DirectorTransactionTable } from "@/components/director/director-transaction-table";

export const metadata: Metadata = {
  title: "Pantauan Transaksi | Direksi NPKR Portal",
  description:
    "Monitoring menyeluruh perjalanan transaksi unit, pemberkasan, approval bank, hingga akad dan BAST.",
};

export default async function DirectorTransaksiPage() {
  await connection();
  await requireDirectorPage();

  const data = await getDirectorTransactions({ page: 1, limit: 15 });

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-7xl mx-auto">
      {/* ─── Page Header ─── */}
      <div className="bg-white p-4 sm:p-6 rounded-xl sm:rounded-2xl border border-mist shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold text-carbon-ink tracking-tight">
            Pantauan Transaksi Unit
          </h1>
          <p className="text-[11px] md:text-xs text-slate mt-0.5 sm:mt-1">
            Monitoring seluruh transaksi berjalan, approval bank, status akad, serah terima unit (BAST), dan nilai deal (akses read-only).
          </p>
        </div>
      </div>

      {/* ─── Transaction Table & Filters ─── */}
      <DirectorTransactionTable initialData={data} />
    </div>
  );
}
