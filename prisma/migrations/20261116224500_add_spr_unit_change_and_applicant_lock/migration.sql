-- AlterTable
ALTER TABLE `activitylog` MODIFY `entity_type` ENUM('LEAD', 'TRANSAKSI', 'DOKUMEN', 'BAST_ITEM', 'PEMBAYARAN', 'PENGAJUAN_KPR', 'PEMOHON', 'PEMBELI', 'UNIT', 'SPR') NOT NULL;

-- AlterTable
ALTER TABLE `pemohontransaksi` ADD COLUMN `primary_active_transaksi_id` INTEGER NULL;

-- Backfill primary_active_transaksi_id for active primary applicants
UPDATE `pemohontransaksi` SET `primary_active_transaksi_id` = `transaksi_id` WHERE `is_primary` = 1 AND `status` = 'AKTIF';

-- CreateIndex
CREATE UNIQUE INDEX `pemohontransaksi_primary_active_transaksi_id_key` ON `pemohontransaksi`(`primary_active_transaksi_id`);

-- CreateTable
CREATE TABLE `spr` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nomor_spr` VARCHAR(60) NOT NULL,
    `transaksi_id` INTEGER NOT NULL,
    `pemohon_id` INTEGER NOT NULL,
    `status` ENUM('AKTIF', 'DIGANTIKAN', 'DIBATALKAN') NOT NULL DEFAULT 'AKTIF',
    `tanggal_terbit` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `active_transaksi_id` INTEGER NULL,
    `nama_pemohon` VARCHAR(100) NOT NULL,
    `nik_pemohon` VARCHAR(16) NOT NULL,
    `no_hp_pemohon` VARCHAR(20) NULL,
    `alamat_pemohon` TEXT NULL,
    `tempat_lahir_pemohon` VARCHAR(100) NULL,
    `tgl_lahir_pemohon` DATE NULL,
    `pekerjaan_pemohon` VARCHAR(100) NULL,
    `nama_pembeli` VARCHAR(100) NOT NULL,
    `nik_pembeli` VARCHAR(16) NOT NULL,
    `unit_id` INTEGER NOT NULL,
    `blok` VARCHAR(20) NOT NULL,
    `nomor_unit` VARCHAR(20) NULL,
    `nama_tipe` VARCHAR(50) NOT NULL,
    `kategori_tipe` ENUM('SUBSIDI', 'KOMERSIL', 'KAVLING') NOT NULL,
    `luas_bangunan` INTEGER NULL,
    `luas_tanah` INTEGER NULL,
    `harga_deal` DECIMAL(15, 2) NOT NULL,
    `target_dp` DECIMAL(15, 2) NOT NULL,
    `target_itj` DECIMAL(15, 2) NULL,
    `plafond_kpr` DECIMAL(15, 2) NULL,
    `tenor_bulan` INTEGER NULL,
    `created_by_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `spr_nomor_spr_key`(`nomor_spr`),
    UNIQUE INDEX `spr_active_transaksi_id_key`(`active_transaksi_id`),
    INDEX `spr_transaksi_id_status_idx`(`transaksi_id`, `status`),
    INDEX `spr_pemohon_id_idx`(`pemohon_id`),
    INDEX `spr_nomor_spr_idx`(`nomor_spr`),
    INDEX `spr_tanggal_terbit_idx`(`tanggal_terbit`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sprsequence` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(30) NOT NULL DEFAULT 'GLOBAL',
    `last_seq` INTEGER NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sprsequence_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Initialize GLOBAL sequence row
INSERT IGNORE INTO `sprsequence` (`name`, `last_seq`, `updated_at`) VALUES ('GLOBAL', 0, NOW(3));

-- CreateTable
CREATE TABLE `riwayatunittransaksi` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaksi_id` INTEGER NOT NULL,
    `unit_lama_id` INTEGER NOT NULL,
    `unit_baru_id` INTEGER NOT NULL,
    `jenis` ENUM('GANTI_UNIT', 'SWAP_UNIT') NOT NULL DEFAULT 'GANTI_UNIT',
    `swap_ref` VARCHAR(64) NULL,
    `alasan` TEXT NOT NULL,
    `actor_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `riwayatunittransaksi_transaksi_id_created_at_idx`(`transaksi_id`, `created_at`),
    INDEX `riwayatunittransaksi_swap_ref_idx`(`swap_ref`),
    INDEX `riwayatunittransaksi_unit_lama_id_idx`(`unit_lama_id`),
    INDEX `riwayatunittransaksi_unit_baru_id_idx`(`unit_baru_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `spr` ADD CONSTRAINT `spr_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `spr` ADD CONSTRAINT `spr_pemohon_id_transaksi_id_fkey` FOREIGN KEY (`pemohon_id`, `transaksi_id`) REFERENCES `pemohontransaksi`(`id`, `transaksi_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `spr` ADD CONSTRAINT `spr_unit_id_fkey` FOREIGN KEY (`unit_id`) REFERENCES `masterunit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `spr` ADD CONSTRAINT `spr_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatunittransaksi` ADD CONSTRAINT `riwayatunittransaksi_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatunittransaksi` ADD CONSTRAINT `riwayatunittransaksi_unit_lama_id_fkey` FOREIGN KEY (`unit_lama_id`) REFERENCES `masterunit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatunittransaksi` ADD CONSTRAINT `riwayatunittransaksi_unit_baru_id_fkey` FOREIGN KEY (`unit_baru_id`) REFERENCES `masterunit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatunittransaksi` ADD CONSTRAINT `riwayatunittransaksi_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
