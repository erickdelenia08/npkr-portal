import React from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireDirectorPage } from "@/lib/dashboard/guard";
import { getDirectorAgendaData, AgendaTab } from "@/actions/director.action";
import { DirectorAgendaClient } from "@/components/director/director-agenda-client";

export const metadata: Metadata = {
  title: "Agenda Akad & BAST | NPKR Portal",
  description:
    "Pantau agenda rencana dan realisasi akad kredit serta serah terima unit (BAST) perumahan.",
};

interface DirectorAgendaPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function DirectorAgendaPage({
  searchParams,
}: DirectorAgendaPageProps) {
  // Opt out of static rendering
  await connection();

  // Enforce DIRECTOR role server-side (redirects to /login or throws 404)
  await requireDirectorPage();

  const resolvedParams = await searchParams;
  const rawTab =
    typeof resolvedParams.tab === "string" ? resolvedParams.tab.toLowerCase() : "akad";
  const activeTab: AgendaTab = rawTab === "bast" ? "bast" : "akad";

  const data = await getDirectorAgendaData(activeTab);

  return <DirectorAgendaClient initialData={data} activeTab={activeTab} />;
}

