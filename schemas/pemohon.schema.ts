import { z } from "zod";
import {
  StatusPernikahanEnum,
  StatusPekerjaanEnum,
} from "./transaksi.schema";

export const StatusPemohonEnum = z.enum(["AKTIF", "DIGANTI", "TIDAK_DIPAKAI"]);
export type StatusPemohonType = z.infer<typeof StatusPemohonEnum>;

export const tambahPemohonSchema = z.object({
  transaksiId: z.number().int().positive("ID Transaksi tidak valid"),
  nama: z.string().trim().min(2, "Nama pemohon minimal 2 karakter"),
  nik: z
    .string()
    .trim()
    .regex(/^\d{16}$/, "NIK harus terdiri dari 16 digit angka"),
  noHp: z
    .string()
    .trim()
    .min(8, "Nomor HP minimal 8 karakter")
    .optional()
    .nullable(),
  email: z.string().trim().email("Format email tidak valid").optional().nullable(),
  alamat: z.string().trim().optional().nullable(),
  pekerjaan: z.string().trim().optional().nullable(),
  statusPernikahan: StatusPernikahanEnum.optional().nullable(),
  statusPekerjaan: StatusPekerjaanEnum.optional().nullable(),
  isPrimary: z.boolean().optional().default(false),
});
export type TambahPemohonInput = z.infer<typeof tambahPemohonSchema>;

export const updatePemohonSchema = z.object({
  transaksiId: z.number().int().positive("ID Transaksi tidak valid"),
  pemohonId: z.number().int().positive("ID Pemohon tidak valid"),
  nama: z.string().trim().min(2, "Nama pemohon minimal 2 karakter").optional(),
  nik: z
    .string()
    .trim()
    .regex(/^\d{16}$/, "NIK harus terdiri dari 16 digit angka")
    .optional(),
  noHp: z
    .string()
    .trim()
    .min(8, "Nomor HP minimal 8 karakter")
    .optional()
    .nullable(),
  email: z.string().trim().email("Format email tidak valid").optional().nullable(),
  alamat: z.string().trim().optional().nullable(),
  pekerjaan: z.string().trim().optional().nullable(),
  statusPernikahan: StatusPernikahanEnum.optional().nullable(),
  statusPekerjaan: StatusPekerjaanEnum.optional().nullable(),
});
export type UpdatePemohonInput = z.infer<typeof updatePemohonSchema>;

export const gantiPemohonKprSchema = z.object({
  transaksiId: z.number().int().positive("ID Transaksi tidak valid"),
  pemohonLamaId: z.number().int().positive("ID Pemohon lama tidak valid"),
  nama: z.string().trim().min(2, "Nama pemohon baru minimal 2 karakter"),
  nik: z
    .string()
    .trim()
    .regex(/^\d{16}$/, "NIK harus terdiri dari 16 digit angka"),
  noHp: z
    .string()
    .trim()
    .min(8, "Nomor HP minimal 8 karakter")
    .optional()
    .nullable(),
  email: z.string().trim().email("Format email tidak valid").optional().nullable(),
  alamat: z.string().trim().optional().nullable(),
  pekerjaan: z.string().trim().optional().nullable(),
  statusPernikahan: StatusPernikahanEnum.optional().nullable(),
  statusPekerjaan: StatusPekerjaanEnum.optional().nullable(),
});
export type GantiPemohonKprInput = z.infer<typeof gantiPemohonKprSchema>;

export const gantiPemohonSchema = z.object({
  transaksiId: z.number().int().positive("ID Transaksi tidak valid"),
  pemohonLamaId: z.number().int().positive("ID Pemohon lama tidak valid"),
  alasan: z
    .string()
    .trim()
    .min(5, "Alasan penggantian pemohon minimal 5 karakter"),
  // Data pemohon baru
  nama: z.string().trim().min(2, "Nama pemohon baru minimal 2 karakter"),
  nik: z
    .string()
    .trim()
    .regex(/^\d{16}$/, "NIK harus terdiri dari 16 digit angka"),
  noHp: z
    .string()
    .trim()
    .min(8, "Nomor HP minimal 8 karakter")
    .optional()
    .nullable(),
  email: z.string().trim().email("Format email tidak valid").optional().nullable(),
  alamat: z.string().trim().optional().nullable(),
  pekerjaan: z.string().trim().optional().nullable(),
  statusPernikahan: StatusPernikahanEnum.optional().nullable(),
  statusPekerjaan: StatusPekerjaanEnum.optional().nullable(),
});
export type GantiPemohonInput = z.infer<typeof gantiPemohonSchema>;

export const gantiPembeliSchema = z.object({
  transaksiId: z.number().int().positive("ID Transaksi tidak valid"),
  pembeliBaruId: z.number().int().positive("Pilih pembeli baru"),
  alasan: z
    .string()
    .trim()
    .min(5, "Alasan perubahan pembeli transaksi minimal 5 karakter"),
});
export type GantiPembeliInput = z.infer<typeof gantiPembeliSchema>;

export const gantiPemohonBankSchema = z
  .object({
    transaksiId: z.number().int().positive("ID Transaksi tidak valid"),
    pengajuanLamaId: z.number().int().positive("ID Pengajuan KPR lama tidak valid"),
    alasan: z
      .string()
      .trim()
      .min(5, "Alasan penggantian pemohon minimal 5 karakter"),
    pemohonBaruId: z.number().int().positive().optional().nullable(),
    dataPemohonBaru: z
      .object({
        nama: z.string().trim().min(2, "Nama pemohon baru minimal 2 karakter"),
        nik: z
          .string()
          .trim()
          .regex(/^\d{16}$/, "NIK harus terdiri dari 16 digit angka"),
        noHp: z
          .string()
          .trim()
          .min(8, "Nomor HP minimal 8 karakter")
          .optional()
          .nullable(),
        email: z.string().trim().email("Format email tidak valid").optional().nullable(),
        alamat: z.string().trim().optional().nullable(),
        pekerjaan: z.string().trim().optional().nullable(),
        statusPernikahan: StatusPernikahanEnum.optional().nullable(),
        statusPekerjaan: StatusPekerjaanEnum.optional().nullable(),
      })
      .optional()
      .nullable(),
    catatanPengajuan: z.string().trim().optional().nullable(),
  })
  .refine(
    (data) => Boolean(data.pemohonBaruId) || Boolean(data.dataPemohonBaru),
    {
      message: "Pilih pemohon terdaftar atau masukkan data pemohon baru",
      path: ["pemohonBaruId"],
    }
  );
export type GantiPemohonBankInput = z.infer<typeof gantiPemohonBankSchema>;


