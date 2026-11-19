/*
  Warnings:

  - You are about to drop the column `primary_active_lock_id` on the `pemohontransaksi` table. All the data in the column will be lost.
  - You are about to drop the column `status_verifikasi` on the `pemohontransaksi` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE `pemohontransaksi` DROP FOREIGN KEY `pemohontransaksi_transaksi_id_fkey`;

-- DropIndex
DROP INDEX `pemohontransaksi_transaksi_id_status_verifikasi_idx` ON `pemohontransaksi`;

-- DropIndex
DROP INDEX `uq_one_primary_active_applicant` ON `pemohontransaksi`;

-- AlterTable
ALTER TABLE `pemohontransaksi` DROP COLUMN `primary_active_lock_id`,
    DROP COLUMN `status_verifikasi`;

-- AddForeignKey
ALTER TABLE `pemohontransaksi` ADD CONSTRAINT `pemohontransaksi_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
