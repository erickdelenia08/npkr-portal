"use server";

import { auth } from "@/auth";
import { buildTransactionJourney } from "@/lib/journey/journey-service";
import { TransactionJourneyData } from "@/lib/journey/types";

export interface TransactionJourneyResult {
  success: boolean;
  data?: TransactionJourneyData;
  error?: string;
}

/**
 * Server Action: Fetches the complete chronological Transaction Journey
 * for a specific transaction. Protected strictly for Manager and Admin roles.
 */
export async function getTransactionJourney(
  transaksiId: number
): Promise<TransactionJourneyResult> {
  try {
    const session = await auth();

    if (!session?.user) {
      return { success: false, error: "Silakan login terlebih dahulu." };
    }

    const role = session.user.role;
    if (role !== "MANAGER" && role !== "ADMIN") {
      return {
        success: false,
        error: "Akses ditolak: Fitur Transaction Journey khusus untuk Manager dan Admin.",
      };
    }

    if (!Number.isSafeInteger(transaksiId) || transaksiId <= 0) {
      return { success: false, error: "ID Transaksi tidak valid." };
    }

    const journeyData = await buildTransactionJourney(transaksiId);

    if (!journeyData) {
      return { success: false, error: "Transaksi tidak ditemukan." };
    }

    return {
      success: true,
      data: journeyData,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan saat memuat Transaction Journey.";
    return {
      success: false,
      error: message,
    };
  }
}

