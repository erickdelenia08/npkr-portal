import { z } from "zod";
import { StatusSpr } from "@/generated/prisma/client";

export const terbitkanSprSchema = z.object({
  transaksiId: z.number().int().positive("ID transaksi tidak valid"),
});

export type TerbitkanSprInput = z.infer<typeof terbitkanSprSchema>;

export const getSprRegisterSchema = z.object({
  page: z.number().int().positive().optional().default(1),
  limit: z.number().int().positive().optional().default(10),
  status: z.enum(["AKTIF", "DIGANTIKAN", "DIBATALKAN"] as const).optional(),
  search: z.string().optional(),
});

export type GetSprRegisterInput = z.infer<typeof getSprRegisterSchema>;

export const getSprDetailSchema = z.object({
  sprId: z.number().int().positive("ID SPR tidak valid"),
});

export type GetSprDetailInput = z.infer<typeof getSprDetailSchema>;

