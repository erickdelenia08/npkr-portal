-- AlterTable
ALTER TABLE `pembayaran` MODIFY `admin_id` INTEGER NULL;

-- Custom DDL: Restore Single Primary Active Applicant Guard
ALTER TABLE `pemohontransaksi`
  ADD COLUMN `primary_active_lock_id` INT GENERATED ALWAYS AS (
    IF(`is_primary` = 1 AND `status` = 'AKTIF', `transaksi_id`, NULL)
  ) VIRTUAL,
  ADD UNIQUE KEY `uq_one_primary_active_applicant` (`primary_active_lock_id`);

