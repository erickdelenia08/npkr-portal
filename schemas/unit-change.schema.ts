import { z } from "zod";

export const gantiUnitSchema = z.object({
  transaksiId: z.number().int().positive("ID transaksi tidak valid"),
  unitBaruId: z.number().int().positive("Unit baru harus dipilih"),
  alasan: z.string().trim().min(5, "Alasan penggantian unit minimal 5 karakter"),
});

export type GantiUnitInput = z.infer<typeof gantiUnitSchema>;

export const swapUnitSchema = z.object({
  transaksiAId: z.number().int().positive("ID transaksi pertama tidak valid"),
  transaksiBId: z.number().int().positive("ID transaksi kedua tidak valid"),
  alasan: z.string().trim().min(5, "Alasan swap unit minimal 5 karakter"),
}).refine((data) => data.transaksiAId !== data.transaksiBId, {
  message: "Transaksi target swap harus berbeda dengan transaksi saat ini",
  path: ["transaksiBId"],
});

export type SwapUnitInput = z.infer<typeof swapUnitSchema>;

