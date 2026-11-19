/*
  Warnings:

  - The values [PENGUMPULAN_DOKUMEN,AKAD_KREDIT,PEMBERKASAN_LEGALITAS,MENUNGGU_PELUNASAN,PEMBERKASAN_PPJB,PEMBAYARAN_DP,CICILAN_BERJALAN,AJB] on the enum `activitylog_tahap_detail` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `primary_active_lock_id` on the `pemohontransaksi` table. All the data in the column will be lost.
  - The values [PENGUMPULAN_DOKUMEN,AKAD_KREDIT,PEMBERKASAN_LEGALITAS,MENUNGGU_PELUNASAN,PEMBERKASAN_PPJB,PEMBAYARAN_DP,CICILAN_BERJALAN,AJB] on the enum `activitylog_tahap_detail` will be removed. If these variants are still used in the database, this will fail.
  - The values [PENGUMPULAN_DOKUMEN,AKAD_KREDIT,PEMBERKASAN_LEGALITAS,MENUNGGU_PELUNASAN,PEMBERKASAN_PPJB,PEMBAYARAN_DP,CICILAN_BERJALAN,AJB] on the enum `activitylog_tahap_detail` will be removed. If these variants are still used in the database, this will fail.
  - The values [PENGUMPULAN_DOKUMEN,AKAD_KREDIT,PEMBERKASAN_LEGALITAS,MENUNGGU_PELUNASAN,PEMBERKASAN_PPJB,PEMBAYARAN_DP,CICILAN_BERJALAN,AJB] on the enum `activitylog_tahap_detail` will be removed. If these variants are still used in the database, this will fail.

*/
-- DropIndex
DROP INDEX `uq_one_primary_active_applicant` ON `pemohontransaksi`;

-- AlterTable
ALTER TABLE `activitylog` MODIFY `tahap_detail` ENUM('PEMBERKASAN', 'PROSES_BANK', 'PEMBAYARAN_BERTAHAP', 'PELUNASAN', 'AKAD', 'BAST', 'BATAL') NULL;

-- AlterTable
ALTER TABLE `pemohontransaksi` DROP COLUMN `primary_active_lock_id`;

-- AlterTable
ALTER TABLE `transaksi` ADD COLUMN `jenis_akad` ENUM('AJB', 'PPJB') NULL,
    MODIFY `tahap_detail` ENUM('PEMBERKASAN', 'PROSES_BANK', 'PEMBAYARAN_BERTAHAP', 'PELUNASAN', 'AKAD', 'BAST', 'BATAL') NOT NULL;

-- AlterTable
ALTER TABLE `transaksitahaplog` MODIFY `detail_sebelum` ENUM('PEMBERKASAN', 'PROSES_BANK', 'PEMBAYARAN_BERTAHAP', 'PELUNASAN', 'AKAD', 'BAST', 'BATAL') NULL,
    MODIFY `detail_sesudah` ENUM('PEMBERKASAN', 'PROSES_BANK', 'PEMBAYARAN_BERTAHAP', 'PELUNASAN', 'AKAD', 'BAST', 'BATAL') NOT NULL;
