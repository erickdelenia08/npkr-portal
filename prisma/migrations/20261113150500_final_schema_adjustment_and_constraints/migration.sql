-- DropForeignKey
ALTER TABLE `checklistbast` DROP FOREIGN KEY `checklistbast_transaksi_id_fkey`;

-- DropForeignKey
ALTER TABLE `pengajuankpr` DROP FOREIGN KEY `pengajuankpr_bank_id_fkey`;

-- AlterTable
ALTER TABLE `pengajuankpr` MODIFY `nama_pemohon_snapshot` VARCHAR(100) NULL,
    MODIFY `nik_pemohon_snapshot` VARCHAR(16) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `dokumen_tambahan_pengajuan_bank_pengajuan_kpr_id_nama_dokume_key` ON `dokumen_tambahan_pengajuan_bank`(`pengajuan_kpr_id`, `nama_dokumen`);

-- AddForeignKey
ALTER TABLE `checklistbast` ADD CONSTRAINT `checklistbast_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey (with ON UPDATE RESTRICT to allow bank_id in MySQL CHECK constraint)
ALTER TABLE `pengajuankpr` ADD CONSTRAINT `pengajuankpr_bank_id_fkey` FOREIGN KEY (`bank_id`) REFERENCES `bank`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Custom DDL: Single Primary Active Applicant
-- Note: MySQL InnoDB rejects STORED generated columns on columns participating in foreign keys (Error 1215).
-- VIRTUAL generated column is fully supported by InnoDB and enforces UNIQUE KEY constraint identically.
ALTER TABLE `pemohontransaksi`
  ADD COLUMN `primary_active_lock_id` INT GENERATED ALWAYS AS (
    IF(`is_primary` = 1 AND `status` = 'AKTIF', `transaksi_id`, NULL)
  ) VIRTUAL,
  ADD UNIQUE KEY `uq_one_primary_active_applicant` (`primary_active_lock_id`);

-- Custom DDL: Active Bank Consistency
ALTER TABLE `pengajuankpr`
  ADD CONSTRAINT `chk_pengajuan_active_bank` CHECK (
    (`status` IN ('DITOLAK', 'DIBATALKAN') AND `active_bank_id` IS NULL)
    OR
    (`status` NOT IN ('DITOLAK', 'DIBATALKAN') AND `active_bank_id` IS NOT NULL AND `active_bank_id` = `bank_id`)
  );
