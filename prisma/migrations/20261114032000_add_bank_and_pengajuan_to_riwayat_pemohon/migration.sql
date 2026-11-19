-- AlterTable
ALTER TABLE `riwayatpemohontransaksi`
  ADD COLUMN `bank_id` INT NULL,
  ADD COLUMN `pengajuan_lama_id` INT NULL,
  ADD COLUMN `pengajuan_baru_id` INT NULL,
  ADD INDEX `riwayatpemohontransaksi_bank_id_idx` (`bank_id`),
  ADD INDEX `riwayatpemohontransaksi_pengajuan_lama_id_idx` (`pengajuan_lama_id`),
  ADD INDEX `riwayatpemohontransaksi_pengajuan_baru_id_idx` (`pengajuan_baru_id`),
  ADD CONSTRAINT `riwayatpemohontransaksi_bank_id_fkey` FOREIGN KEY (`bank_id`) REFERENCES `bank`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `riwayatpemohontransaksi_pengajuan_lama_id_fkey` FOREIGN KEY (`pengajuan_lama_id`) REFERENCES `pengajuankpr`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `riwayatpemohontransaksi_pengajuan_baru_id_fkey` FOREIGN KEY (`pengajuan_baru_id`) REFERENCES `pengajuankpr`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

