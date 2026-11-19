import React from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireDirectorPage } from "@/lib/dashboard/guard";
import { getDirectorLeads } from "@/actions/director.action";
import { DirectorLeadTable } from "@/components/director/director-lead-table";

export const metadata: Metadata = {
  title: "Daftar Lead & Prospek | NPKR Portal",
  description:
    "Pantau performa calon konsumen, sumber prospek, dan aktivitas follow-up tim penjualan.",
};

export default async function DirectorLeadPage() {
  // Opt out of static rendering
  await connection();

  // Enforce DIRECTOR role server-side (redirects to /login or throws 404)
  await requireDirectorPage();

  const data = await getDirectorLeads({ page: 1, limit: 20 });

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-7xl mx-auto">
      {/* ─── Page Header ─── */}
      <div className="bg-white p-4 sm:p-6 rounded-xl sm:rounded-2xl border border-mist shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold text-carbon-ink tracking-tight">
            Daftar Lead &amp; Prospek
          </h1>
          <p className="text-[11px] md:text-xs text-slate mt-0.5 sm:mt-1">
            Daftar calon konsumen dan riwayat tindak lanjut prospek marketing (akses read-only eksekutif).
          </p>
        </div>
      </div>

      {/* ─── Lead Table & Filter Controls ─── */}
      <DirectorLeadTable initialData={data} />
    </div>
  );
}
