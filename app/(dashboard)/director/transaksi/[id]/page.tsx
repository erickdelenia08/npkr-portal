import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireDirectorPage } from "@/lib/dashboard/guard";
import { getDirectorTransactionDetail } from "@/actions/director.action";
import { DirectorTransactionDetailClient } from "@/components/director/director-transaction-detail-client";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Detail Perjalanan Transaksi #${id} | Direksi NPKR Portal`,
    description: `Pantauan perjalanan transaksi unit #${id} untuk Direksi.`,
  };
}

export default async function DirectorTransactionDetailPage({ params }: PageProps) {
  await connection();
  await requireDirectorPage();

  const { id } = await params;
  const trxId = parseInt(id, 10);
  if (isNaN(trxId) || trxId <= 0) {
    notFound();
  }

  const data = await getDirectorTransactionDetail(trxId);
  if (!data) {
    notFound();
  }

  return <DirectorTransactionDetailClient data={data} />;
}

