-- CreateTable
CREATE TABLE `user` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `username` VARCHAR(191) NOT NULL,
    `nama` VARCHAR(191) NOT NULL,
    `no_hp` VARCHAR(191) NOT NULL,
    `password` VARCHAR(191) NOT NULL,
    `role` ENUM('MARKETING', 'DIGITAL_MARKETING', 'FIELD_SUPERVISOR', 'ADMIN', 'MANAGER', 'DIRECTOR') NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_username_key`(`username`),
    UNIQUE INDEX `user_no_hp_key`(`no_hp`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mastertipe` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nama_tipe` VARCHAR(191) NOT NULL,
    `kategori` ENUM('SUBSIDI', 'KOMERSIL', 'KAVLING') NOT NULL,
    `luas_bangunan` INTEGER NULL,
    `luas_tanah` INTEGER NOT NULL,
    `harga_dasar` DECIMAL(15, 2) NOT NULL,

    UNIQUE INDEX `mastertipe_kategori_luas_bangunan_luas_tanah_key`(`kategori`, `luas_bangunan`, `luas_tanah`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `masterunit` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tipe_id` INTEGER NOT NULL,
    `blok` VARCHAR(191) NOT NULL,
    `blok_prefix` VARCHAR(191) NOT NULL DEFAULT '',
    `blok_nomor` INTEGER NOT NULL DEFAULT 0,
    `status_unit` ENUM('AVAILABLE', 'HOLD', 'BOOKED', 'SOLD') NOT NULL DEFAULT 'AVAILABLE',
    `harga_khusus` DECIMAL(15, 2) NULL,

    UNIQUE INDEX `masterunit_blok_key`(`blok`),
    INDEX `masterunit_status_unit_idx`(`status_unit`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `unittipelog` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `unit_id` INTEGER NULL,
    `blok` VARCHAR(191) NOT NULL,
    `tipe_lama_id` INTEGER NOT NULL,
    `tipe_baru_id` INTEGER NOT NULL,
    `harga_khusus_lama` DECIMAL(15, 2) NULL,
    `harga_khusus_direset` BOOLEAN NOT NULL DEFAULT false,
    `alasan` TEXT NOT NULL,
    `actor_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `unittipelog_unit_id_created_at_idx`(`unit_id`, `created_at`),
    INDEX `unittipelog_blok_idx`(`blok`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lead` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `marketing_id` INTEGER NULL,
    `customer_id` INTEGER NULL,
    `nama` VARCHAR(191) NOT NULL,
    `no_hp` VARCHAR(191) NULL,
    `sumber` ENUM('WALK_IN', 'FACEBOOK_ADS', 'TIKTOK', 'INSTAGRAM', 'WA_KANTOR', 'REFERRAL', 'LAINNYA') NOT NULL DEFAULT 'LAINNYA',
    `minat_tipe` VARCHAR(191) NULL,
    `survei_jadwal_at` DATETIME(3) NULL,
    `survei_selesai_at` DATETIME(3) NULL,
    `lost_at` DATETIME(3) NULL,
    `lost_reason` TEXT NULL,
    `last_activity_at` DATETIME(3) NULL,
    `next_follow_up_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `lead_no_hp_idx`(`no_hp`),
    INDEX `lead_marketing_id_created_at_idx`(`marketing_id`, `created_at`),
    INDEX `lead_marketing_id_next_follow_up_at_idx`(`marketing_id`, `next_follow_up_at`),
    INDEX `lead_sumber_idx`(`sumber`),
    INDEX `lead_survei_jadwal_at_idx`(`survei_jadwal_at`),
    INDEX `lead_survei_selesai_at_idx`(`survei_selesai_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `aktivitas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `lead_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `jenis` ENUM('TELEPON', 'WHATSAPP', 'BERTEMU', 'LAINNYA') NOT NULL,
    `hasil` ENUM('TERTARIK', 'MASIH_MIKIR', 'TIDAK_DIJAWAB', 'MINTA_INFO_LAGI', 'TIDAK_JADI') NOT NULL,
    `catatan` TEXT NULL,
    `tgl_follow_up` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `aktivitas_lead_id_tgl_follow_up_idx`(`lead_id`, `tgl_follow_up`),
    INDEX `aktivitas_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `itj` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `lead_id` INTEGER NOT NULL,
    `unit_id` INTEGER NOT NULL,
    `closer_id` INTEGER NULL,
    `nik` VARCHAR(191) NOT NULL,
    `nama_ktp` VARCHAR(191) NOT NULL,
    `nominal` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `metode_bayar` ENUM('KPR', 'CASH_KERAS', 'CASH_TEMPO') NOT NULL,
    `tenor` INTEGER NULL,
    `diajukan_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `itj_unit_id_idx`(`unit_id`),
    INDEX `itj_closer_id_diajukan_at_idx`(`closer_id`, `diajukan_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nama_ktp` VARCHAR(191) NOT NULL,
    `nik` VARCHAR(191) NOT NULL,
    `tempat_lahir` VARCHAR(191) NOT NULL,
    `tgl_lahir` DATE NOT NULL,
    `alamat_ktp` TEXT NOT NULL,
    `no_hp` VARCHAR(191) NULL,
    `status_pernikahan` ENUM('MENIKAH', 'BELUM_MENIKAH', 'CERAI') NULL,
    `status_pekerjaan` ENUM('TETAP', 'TIDAK_TETAP') NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `customer_nik_key`(`nik`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `transaksi` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `customer_id` INTEGER NOT NULL,
    `unit_id` INTEGER NOT NULL,
    `pic_id` INTEGER NOT NULL,
    `itj_id` INTEGER NOT NULL,
    `metode_bayar` ENUM('KPR', 'CASH_KERAS', 'CASH_TEMPO') NOT NULL,
    `harga_deal` DECIMAL(15, 2) NOT NULL,
    `target_itj` DECIMAL(15, 2) NOT NULL,
    `target_dp` DECIMAL(15, 2) NOT NULL,
    `tenor_bulan` INTEGER NULL,
    `tahap_detail` ENUM('PENGUMPULAN_DOKUMEN', 'PROSES_BANK', 'AKAD_KREDIT', 'PEMBERKASAN_LEGALITAS', 'MENUNGGU_PELUNASAN', 'PEMBERKASAN_PPJB', 'PEMBAYARAN_DP', 'CICILAN_BERJALAN', 'PELUNASAN', 'AJB', 'BAST', 'BATAL') NOT NULL,
    `tahap_since` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `nama_notaris` VARCHAR(191) NULL,
    `rencana_akad_at` DATE NULL,
    `rencana_bast_at` DATE NULL,
    `tgl_akad` DATE NULL,
    `lunas_at` DATE NULL,
    `tgl_bast` DATE NULL,
    `closing_at` DATE NOT NULL,
    `cancelled_at` DATETIME(3) NULL,
    `alasan_batal` TEXT NULL,
    `catatan_admin` TEXT NULL,
    `version` INTEGER NOT NULL DEFAULT 0,
    `active_unit_id` INTEGER NULL,
    `pengajuan_kpr_terpilih_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `transaksi_itj_id_key`(`itj_id`),
    UNIQUE INDEX `transaksi_active_unit_id_key`(`active_unit_id`),
    UNIQUE INDEX `transaksi_pengajuan_kpr_terpilih_id_key`(`pengajuan_kpr_terpilih_id`),
    INDEX `transaksi_tahap_detail_updated_at_idx`(`tahap_detail`, `updated_at`),
    INDEX `transaksi_tahap_detail_rencana_akad_at_idx`(`tahap_detail`, `rencana_akad_at`),
    INDEX `transaksi_tahap_detail_rencana_bast_at_idx`(`tahap_detail`, `rencana_bast_at`),
    INDEX `transaksi_closing_at_idx`(`closing_at`),
    INDEX `transaksi_pic_id_tahap_detail_idx`(`pic_id`, `tahap_detail`),
    UNIQUE INDEX `transaksi_pengajuan_kpr_terpilih_id_id_key`(`pengajuan_kpr_terpilih_id`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `riwayatpembelitransaksi` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaksi_id` INTEGER NOT NULL,
    `pembeli_lama_id` INTEGER NOT NULL,
    `pembeli_baru_id` INTEGER NOT NULL,
    `alasan` TEXT NOT NULL,
    `actor_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `riwayatpembelitransaksi_transaksi_id_created_at_idx`(`transaksi_id`, `created_at`),
    INDEX `riwayatpembelitransaksi_pembeli_lama_id_idx`(`pembeli_lama_id`),
    INDEX `riwayatpembelitransaksi_pembeli_baru_id_idx`(`pembeli_baru_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pemohontransaksi` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaksi_id` INTEGER NOT NULL,
    `customer_id` INTEGER NULL,
    `nama` VARCHAR(100) NOT NULL,
    `nik` VARCHAR(16) NOT NULL,
    `no_hp` VARCHAR(20) NULL,
    `email` VARCHAR(100) NULL,
    `alamat` TEXT NULL,
    `pekerjaan` VARCHAR(100) NULL,
    `status_pernikahan` ENUM('MENIKAH', 'BELUM_MENIKAH', 'CERAI') NULL,
    `status_pekerjaan` ENUM('TETAP', 'TIDAK_TETAP') NULL,
    `urutan` INTEGER NOT NULL DEFAULT 1,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('AKTIF', 'DIGANTI', 'TIDAK_DIPAKAI') NOT NULL DEFAULT 'AKTIF',
    `status_verifikasi` ENUM('PERLU_KONFIRMASI', 'TERVERIFIKASI', 'DITOLAK') NOT NULL DEFAULT 'PERLU_KONFIRMASI',
    `verified_at` DATETIME(3) NULL,
    `verified_by_id` INTEGER NULL,
    `created_by_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pemohontransaksi_transaksi_id_status_is_primary_idx`(`transaksi_id`, `status`, `is_primary`),
    INDEX `pemohontransaksi_transaksi_id_status_verifikasi_idx`(`transaksi_id`, `status_verifikasi`),
    INDEX `pemohontransaksi_customer_id_idx`(`customer_id`),
    UNIQUE INDEX `pemohontransaksi_id_transaksi_id_key`(`id`, `transaksi_id`),
    UNIQUE INDEX `pemohontransaksi_transaksi_id_urutan_key`(`transaksi_id`, `urutan`),
    UNIQUE INDEX `pemohontransaksi_transaksi_id_nik_key`(`transaksi_id`, `nik`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bank` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nama` VARCHAR(191) NOT NULL,
    `kode` VARCHAR(191) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `catatan` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `bank_nama_key`(`nama`),
    UNIQUE INDEX `bank_kode_key`(`kode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pengajuankpr` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaksi_id` INTEGER NOT NULL,
    `pemohon_transaksi_id` INTEGER NOT NULL,
    `bank_id` INTEGER NOT NULL,
    `nomor_pengajuan` INTEGER NOT NULL,
    `status` ENUM('DIAJUKAN', 'WAWANCARA', 'OTS', 'VERIFIKASI', 'SP3K', 'DITOLAK', 'DIBATALKAN') NOT NULL DEFAULT 'DIAJUKAN',
    `active_bank_id` INTEGER NULL,
    `tanggal_ajukan` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `tanggal_keputusan` DATETIME(3) NULL,
    `alasan_penolakan` TEXT NULL,
    `catatan` TEXT NULL,
    `nama_pemohon_snapshot` VARCHAR(100) NOT NULL,
    `nik_pemohon_snapshot` VARCHAR(16) NOT NULL,
    `no_hp_pemohon_snapshot` VARCHAR(20) NULL,
    `email_pemohon_snapshot` VARCHAR(100) NULL,
    `alamat_pemohon_snapshot` TEXT NULL,
    `pekerjaan_pemohon_snapshot` VARCHAR(100) NULL,
    `status_pernikahan_snapshot` ENUM('MENIKAH', 'BELUM_MENIKAH', 'CERAI') NULL,
    `status_pekerjaan_snapshot` ENUM('TETAP', 'TIDAK_TETAP') NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pengajuankpr_transaksi_id_status_idx`(`transaksi_id`, `status`),
    INDEX `pengajuankpr_bank_id_status_idx`(`bank_id`, `status`),
    INDEX `pengajuankpr_pemohon_transaksi_id_idx`(`pemohon_transaksi_id`),
    UNIQUE INDEX `pengajuankpr_id_transaksi_id_key`(`id`, `transaksi_id`),
    UNIQUE INDEX `pengajuankpr_transaksi_id_nomor_pengajuan_key`(`transaksi_id`, `nomor_pengajuan`),
    UNIQUE INDEX `pengajuankpr_transaksi_id_active_bank_id_key`(`transaksi_id`, `active_bank_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pengajuankprlog` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pengajuan_id` INTEGER NOT NULL,
    `status_sebelum` ENUM('DIAJUKAN', 'WAWANCARA', 'OTS', 'VERIFIKASI', 'SP3K', 'DITOLAK', 'DIBATALKAN') NULL,
    `status_sesudah` ENUM('DIAJUKAN', 'WAWANCARA', 'OTS', 'VERIFIKASI', 'SP3K', 'DITOLAK', 'DIBATALKAN') NOT NULL,
    `actor_id` INTEGER NOT NULL,
    `catatan` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pengajuankprlog_pengajuan_id_created_at_idx`(`pengajuan_id`, `created_at`),
    INDEX `pengajuankprlog_actor_id_created_at_idx`(`actor_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `riwayatpemohontransaksi` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaksi_id` INTEGER NOT NULL,
    `pemohon_lama_id` INTEGER NOT NULL,
    `pemohon_baru_id` INTEGER NOT NULL,
    `alasan` TEXT NOT NULL,
    `actor_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `riwayatpemohontransaksi_transaksi_id_created_at_idx`(`transaksi_id`, `created_at`),
    INDEX `riwayatpemohontransaksi_pemohon_lama_id_idx`(`pemohon_lama_id`),
    INDEX `riwayatpemohontransaksi_pemohon_baru_id_idx`(`pemohon_baru_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `transaksitahaplog` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaksi_id` INTEGER NOT NULL,
    `detail_sebelum` ENUM('PENGUMPULAN_DOKUMEN', 'PROSES_BANK', 'AKAD_KREDIT', 'PEMBERKASAN_LEGALITAS', 'MENUNGGU_PELUNASAN', 'PEMBERKASAN_PPJB', 'PEMBAYARAN_DP', 'CICILAN_BERJALAN', 'PELUNASAN', 'AJB', 'BAST', 'BATAL') NULL,
    `detail_sesudah` ENUM('PENGUMPULAN_DOKUMEN', 'PROSES_BANK', 'AKAD_KREDIT', 'PEMBERKASAN_LEGALITAS', 'MENUNGGU_PELUNASAN', 'PEMBERKASAN_PPJB', 'PEMBAYARAN_DP', 'CICILAN_BERJALAN', 'PELUNASAN', 'AJB', 'BAST', 'BATAL') NOT NULL,
    `actor_id` INTEGER NOT NULL,
    `catatan` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `transaksitahaplog_transaksi_id_created_at_idx`(`transaksi_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dokumenpemohon` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pemohon_transaksi_id` INTEGER NOT NULL,
    `jenis` ENUM('KTP_SUAMI_ISTRI', 'KTP_PEMOHON', 'KTP_PASANGAN', 'KARTU_KELUARGA', 'NPWP', 'BUKU_NIKAH', 'SURAT_PERNYATAAN_BELUM_MENIKAH', 'AKTA_CERAI', 'SLIP_GAJI', 'SURAT_KET_KERJA', 'REKENING_KORAN', 'SURAT_KET_BELUM_PUNYA_RUMAH', 'SKU_WIRAUSAHA', 'LAPORAN_KEUANGAN', 'LEGALITAS_LAINNYA', 'PAS_FOTO', 'FOTO_TEMPAT_USAHA', 'DENAH_LOKASI_USAHA', 'FOTO_LOKASI_KERJA', 'DENAH_LOKASI_KERJA', 'REKENING_KORAN_USAHA_6BLN', 'SPT_TAHUNAN', 'FORM_APLIKASI_KPR', 'FORM_FPPA', 'BUKU_TABUNGAN', 'SURAT_PENAWARAN_RUMAH', 'SURAT_LUNAS_UANG_MUKA', 'BROSUR_SITEPLAN', 'SERTIFIKAT_IMB') NOT NULL,
    `status` ENUM('BELUM', 'SUDAH') NOT NULL DEFAULT 'BELUM',
    `diterima_at` DATE NULL,
    `catatan` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `dokumenpemohon_pemohon_transaksi_id_status_idx`(`pemohon_transaksi_id`, `status`),
    UNIQUE INDEX `dokumenpemohon_pemohon_transaksi_id_jenis_key`(`pemohon_transaksi_id`, `jenis`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dokumen_tambahan_pengajuan_bank` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pengajuan_kpr_id` INTEGER NOT NULL,
    `nama_dokumen` VARCHAR(150) NOT NULL,
    `status` ENUM('BELUM', 'SUDAH') NOT NULL DEFAULT 'BELUM',
    `diterima_at` DATE NULL,
    `catatan` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `dokumen_tambahan_pengajuan_bank_pengajuan_kpr_id_status_idx`(`pengajuan_kpr_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dokumenpengajuanbank` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaksi_id` INTEGER NOT NULL,
    `pengajuan_kpr_id` INTEGER NOT NULL,
    `jenis` ENUM('KTP_SUAMI_ISTRI', 'KTP_PEMOHON', 'KTP_PASANGAN', 'KARTU_KELUARGA', 'NPWP', 'BUKU_NIKAH', 'SURAT_PERNYATAAN_BELUM_MENIKAH', 'AKTA_CERAI', 'SLIP_GAJI', 'SURAT_KET_KERJA', 'REKENING_KORAN', 'SURAT_KET_BELUM_PUNYA_RUMAH', 'SKU_WIRAUSAHA', 'LAPORAN_KEUANGAN', 'LEGALITAS_LAINNYA', 'PAS_FOTO', 'FOTO_TEMPAT_USAHA', 'DENAH_LOKASI_USAHA', 'FOTO_LOKASI_KERJA', 'DENAH_LOKASI_KERJA', 'REKENING_KORAN_USAHA_6BLN', 'SPT_TAHUNAN', 'FORM_APLIKASI_KPR', 'FORM_FPPA', 'BUKU_TABUNGAN', 'SURAT_PENAWARAN_RUMAH', 'SURAT_LUNAS_UANG_MUKA', 'BROSUR_SITEPLAN', 'SERTIFIKAT_IMB') NOT NULL,
    `status` ENUM('BELUM', 'SUDAH') NOT NULL DEFAULT 'BELUM',
    `diterima_at` DATE NULL,
    `catatan` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `dokumenpengajuanbank_transaksi_id_pengajuan_kpr_id_idx`(`transaksi_id`, `pengajuan_kpr_id`),
    INDEX `dokumenpengajuanbank_pengajuan_kpr_id_status_idx`(`pengajuan_kpr_id`, `status`),
    UNIQUE INDEX `dokumenpengajuanbank_pengajuan_kpr_id_jenis_key`(`pengajuan_kpr_id`, `jenis`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dokumentransaksi` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaksi_id` INTEGER NOT NULL,
    `jenis` ENUM('KTP_SUAMI_ISTRI', 'KTP_PEMOHON', 'KTP_PASANGAN', 'KARTU_KELUARGA', 'NPWP', 'BUKU_NIKAH', 'SURAT_PERNYATAAN_BELUM_MENIKAH', 'AKTA_CERAI', 'SLIP_GAJI', 'SURAT_KET_KERJA', 'REKENING_KORAN', 'SURAT_KET_BELUM_PUNYA_RUMAH', 'SKU_WIRAUSAHA', 'LAPORAN_KEUANGAN', 'LEGALITAS_LAINNYA', 'PAS_FOTO', 'FOTO_TEMPAT_USAHA', 'DENAH_LOKASI_USAHA', 'FOTO_LOKASI_KERJA', 'DENAH_LOKASI_KERJA', 'REKENING_KORAN_USAHA_6BLN', 'SPT_TAHUNAN', 'FORM_APLIKASI_KPR', 'FORM_FPPA', 'BUKU_TABUNGAN', 'SURAT_PENAWARAN_RUMAH', 'SURAT_LUNAS_UANG_MUKA', 'BROSUR_SITEPLAN', 'SERTIFIKAT_IMB') NOT NULL,
    `status` ENUM('BELUM', 'SUDAH') NOT NULL DEFAULT 'BELUM',
    `diterima_at` DATE NULL,
    `catatan` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `dokumentransaksi_transaksi_id_idx`(`transaksi_id`),
    UNIQUE INDEX `dokumentransaksi_transaksi_id_jenis_key`(`transaksi_id`, `jenis`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `checklistbast` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaksi_id` INTEGER NOT NULL,
    `item` ENUM('PONDASI_STRUKTUR', 'DINDING_PLESTER_CAT', 'ATAP_PLAFON', 'LANTAI_KERAMIK', 'KUSEN_PINTU_JENDELA', 'KELISTRIKAN', 'SANITASI_AIR_POMPA', 'FASAD_KEBERSIHAN') NOT NULL,
    `status` ENUM('BELUM_LENGKAP', 'LENGKAP') NOT NULL DEFAULT 'BELUM_LENGKAP',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `checklistbast_transaksi_id_idx`(`transaksi_id`),
    UNIQUE INDEX `checklistbast_transaksi_id_item_key`(`transaksi_id`, `item`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pembayaran` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaksi_id` INTEGER NOT NULL,
    `admin_id` INTEGER NOT NULL,
    `no_kwitansi` VARCHAR(191) NOT NULL,
    `jenis_pembayaran` ENUM('ITJ', 'DP', 'CICILAN', 'PELUNASAN') NOT NULL,
    `cara_bayar` ENUM('TUNAI', 'TRANSFER') NOT NULL DEFAULT 'TRANSFER',
    `nominal` DECIMAL(15, 2) NOT NULL,
    `tgl_bayar` DATE NOT NULL,
    `catatan` TEXT NULL,
    `is_void` BOOLEAN NOT NULL DEFAULT false,
    `void_at` DATETIME(3) NULL,
    `void_by` INTEGER NULL,
    `void_reason` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pembayaran_no_kwitansi_key`(`no_kwitansi`),
    INDEX `pembayaran_transaksi_id_tgl_bayar_idx`(`transaksi_id`, `tgl_bayar`),
    INDEX `pembayaran_is_void_tgl_bayar_idx`(`is_void`, `tgl_bayar`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `activitylog` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `entity_type` ENUM('LEAD', 'TRANSAKSI', 'DOKUMEN', 'BAST_ITEM', 'PEMBAYARAN', 'PENGAJUAN_KPR', 'PEMOHON', 'PEMBELI', 'UNIT') NOT NULL,
    `entity_id` INTEGER NOT NULL,
    `action` VARCHAR(48) NOT NULL,
    `lead_id` INTEGER NULL,
    `transaksi_id` INTEGER NULL,
    `tahap_detail` ENUM('PENGUMPULAN_DOKUMEN', 'PROSES_BANK', 'AKAD_KREDIT', 'PEMBERKASAN_LEGALITAS', 'MENUNGGU_PELUNASAN', 'PEMBERKASAN_PPJB', 'PEMBAYARAN_DP', 'CICILAN_BERJALAN', 'PELUNASAN', 'AJB', 'BAST', 'BATAL') NULL,
    `actor_id` INTEGER NULL,
    `summary` TEXT NOT NULL,
    `before` JSON NULL,
    `after` JSON NULL,
    `is_backfill` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `activitylog_transaksi_id_created_at_idx`(`transaksi_id`, `created_at`),
    INDEX `activitylog_lead_id_created_at_idx`(`lead_id`, `created_at`),
    INDEX `activitylog_actor_id_created_at_idx`(`actor_id`, `created_at`),
    INDEX `activitylog_action_created_at_idx`(`action`, `created_at`),
    INDEX `activitylog_entity_type_created_at_idx`(`entity_type`, `created_at`),
    INDEX `activitylog_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `masterunit` ADD CONSTRAINT `masterunit_tipe_id_fkey` FOREIGN KEY (`tipe_id`) REFERENCES `mastertipe`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `unittipelog` ADD CONSTRAINT `unittipelog_unit_id_fkey` FOREIGN KEY (`unit_id`) REFERENCES `masterunit`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `unittipelog` ADD CONSTRAINT `unittipelog_tipe_lama_id_fkey` FOREIGN KEY (`tipe_lama_id`) REFERENCES `mastertipe`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `unittipelog` ADD CONSTRAINT `unittipelog_tipe_baru_id_fkey` FOREIGN KEY (`tipe_baru_id`) REFERENCES `mastertipe`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `unittipelog` ADD CONSTRAINT `unittipelog_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lead` ADD CONSTRAINT `lead_marketing_id_fkey` FOREIGN KEY (`marketing_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lead` ADD CONSTRAINT `lead_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `aktivitas` ADD CONSTRAINT `aktivitas_lead_id_fkey` FOREIGN KEY (`lead_id`) REFERENCES `lead`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `aktivitas` ADD CONSTRAINT `aktivitas_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `itj` ADD CONSTRAINT `itj_lead_id_fkey` FOREIGN KEY (`lead_id`) REFERENCES `lead`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `itj` ADD CONSTRAINT `itj_unit_id_fkey` FOREIGN KEY (`unit_id`) REFERENCES `masterunit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `itj` ADD CONSTRAINT `itj_closer_id_fkey` FOREIGN KEY (`closer_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transaksi` ADD CONSTRAINT `transaksi_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transaksi` ADD CONSTRAINT `transaksi_unit_id_fkey` FOREIGN KEY (`unit_id`) REFERENCES `masterunit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transaksi` ADD CONSTRAINT `transaksi_active_unit_id_fkey` FOREIGN KEY (`active_unit_id`) REFERENCES `masterunit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transaksi` ADD CONSTRAINT `transaksi_pic_id_fkey` FOREIGN KEY (`pic_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transaksi` ADD CONSTRAINT `transaksi_itj_id_fkey` FOREIGN KEY (`itj_id`) REFERENCES `itj`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transaksi` ADD CONSTRAINT `transaksi_pengajuan_kpr_terpilih_id_id_fkey` FOREIGN KEY (`pengajuan_kpr_terpilih_id`, `id`) REFERENCES `pengajuankpr`(`id`, `transaksi_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatpembelitransaksi` ADD CONSTRAINT `riwayatpembelitransaksi_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatpembelitransaksi` ADD CONSTRAINT `riwayatpembelitransaksi_pembeli_lama_id_fkey` FOREIGN KEY (`pembeli_lama_id`) REFERENCES `customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatpembelitransaksi` ADD CONSTRAINT `riwayatpembelitransaksi_pembeli_baru_id_fkey` FOREIGN KEY (`pembeli_baru_id`) REFERENCES `customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatpembelitransaksi` ADD CONSTRAINT `riwayatpembelitransaksi_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pemohontransaksi` ADD CONSTRAINT `pemohontransaksi_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pemohontransaksi` ADD CONSTRAINT `pemohontransaksi_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pemohontransaksi` ADD CONSTRAINT `pemohontransaksi_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pemohontransaksi` ADD CONSTRAINT `pemohontransaksi_verified_by_id_fkey` FOREIGN KEY (`verified_by_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pengajuankpr` ADD CONSTRAINT `pengajuankpr_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pengajuankpr` ADD CONSTRAINT `pengajuankpr_pemohon_transaksi_id_transaksi_id_fkey` FOREIGN KEY (`pemohon_transaksi_id`, `transaksi_id`) REFERENCES `pemohontransaksi`(`id`, `transaksi_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pengajuankpr` ADD CONSTRAINT `pengajuankpr_bank_id_fkey` FOREIGN KEY (`bank_id`) REFERENCES `bank`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pengajuankprlog` ADD CONSTRAINT `pengajuankprlog_pengajuan_id_fkey` FOREIGN KEY (`pengajuan_id`) REFERENCES `pengajuankpr`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pengajuankprlog` ADD CONSTRAINT `pengajuankprlog_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatpemohontransaksi` ADD CONSTRAINT `riwayatpemohontransaksi_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatpemohontransaksi` ADD CONSTRAINT `riwayatpemohontransaksi_pemohon_lama_id_transaksi_id_fkey` FOREIGN KEY (`pemohon_lama_id`, `transaksi_id`) REFERENCES `pemohontransaksi`(`id`, `transaksi_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatpemohontransaksi` ADD CONSTRAINT `riwayatpemohontransaksi_pemohon_baru_id_transaksi_id_fkey` FOREIGN KEY (`pemohon_baru_id`, `transaksi_id`) REFERENCES `pemohontransaksi`(`id`, `transaksi_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `riwayatpemohontransaksi` ADD CONSTRAINT `riwayatpemohontransaksi_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transaksitahaplog` ADD CONSTRAINT `transaksitahaplog_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transaksitahaplog` ADD CONSTRAINT `transaksitahaplog_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dokumenpemohon` ADD CONSTRAINT `dokumenpemohon_pemohon_transaksi_id_fkey` FOREIGN KEY (`pemohon_transaksi_id`) REFERENCES `pemohontransaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dokumen_tambahan_pengajuan_bank` ADD CONSTRAINT `dokumen_tambahan_pengajuan_bank_pengajuan_kpr_id_fkey` FOREIGN KEY (`pengajuan_kpr_id`) REFERENCES `pengajuankpr`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dokumenpengajuanbank` ADD CONSTRAINT `dokumenpengajuanbank_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dokumenpengajuanbank` ADD CONSTRAINT `dokumenpengajuanbank_pengajuan_kpr_id_transaksi_id_fkey` FOREIGN KEY (`pengajuan_kpr_id`, `transaksi_id`) REFERENCES `pengajuankpr`(`id`, `transaksi_id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dokumentransaksi` ADD CONSTRAINT `dokumentransaksi_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `checklistbast` ADD CONSTRAINT `checklistbast_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pembayaran` ADD CONSTRAINT `pembayaran_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pembayaran` ADD CONSTRAINT `pembayaran_admin_id_fkey` FOREIGN KEY (`admin_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pembayaran` ADD CONSTRAINT `pembayaran_void_by_fkey` FOREIGN KEY (`void_by`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activitylog` ADD CONSTRAINT `activitylog_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activitylog` ADD CONSTRAINT `activitylog_lead_id_fkey` FOREIGN KEY (`lead_id`) REFERENCES `lead`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activitylog` ADD CONSTRAINT `activitylog_transaksi_id_fkey` FOREIGN KEY (`transaksi_id`) REFERENCES `transaksi`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
