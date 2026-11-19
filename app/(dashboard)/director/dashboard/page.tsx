import React from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireDirectorPage } from "@/lib/dashboard/guard";
import { getDirectorDashboardData } from "@/actions/director.action";
import { DirectorDashboardClient } from "@/components/director/director-dashboard-client";

export const metadata: Metadata = {
  title: "Dashboard Direksi | NPKR Portal",
  description:
    "Ringkasan eksekutif performa bisnis perumahan: metrik lead masuk, proses perbankan, realisasi SP3K, serta jadwal Akad & BAST.",
};

interface DirectorDashboardPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function DirectorDashboardPage({
  searchParams,
}: DirectorDashboardPageProps) {
  // Opt out of static rendering for live business metrics
  await connection();

  // Enforce DIRECTOR role server-side (redirects to /login or throws 404)
  await requireDirectorPage();

  const resolvedParams = await searchParams;
  const rawBulan =
    typeof resolvedParams.bulan === "string" ? resolvedParams.bulan : undefined;

  const data = await getDirectorDashboardData(rawBulan);

  return <DirectorDashboardClient data={data} />;
}

