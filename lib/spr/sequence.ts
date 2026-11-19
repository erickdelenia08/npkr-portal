import { Prisma } from "@/generated/prisma/client";

/**
 * Generates the next sequential SPR number atomically.
 * Format: SSS/NPKR/LMJ/{MM}/{YYYY}/{counter}
 *
 * Rules:
 * - Single GLOBAL sequence row (name = 'GLOBAL')
 * - Monotonically increasing, NEVER reset per year
 * - Counter padded to 3 digits (e.g. 001, 010, 100, 1000)
 * - Thread-safe and atomic via Prisma's `last_seq: { increment: 1 }`
 */
export async function getNextSprNumber(
  tx: Prisma.TransactionClient,
  tanggalTerbit: Date = new Date()
): Promise<{ nomorSpr: string; sequence: number }> {
  const seqRecord = await tx.sprSequence.upsert({
    where: { name: "GLOBAL" },
    create: { name: "GLOBAL", last_seq: 1 },
    update: { last_seq: { increment: 1 } },
  });

  const sequence = seqRecord.last_seq;
  const mm = String(tanggalTerbit.getMonth() + 1).padStart(2, "0");
  const yyyy = String(tanggalTerbit.getFullYear());
  const counterStr = String(sequence).padStart(3, "0");
  const nomorSpr = `SSS/NPKR/LMJ/${mm}/${yyyy}/${counterStr}`;

  return { nomorSpr, sequence };
}

