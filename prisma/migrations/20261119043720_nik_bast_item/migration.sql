/*
  Warnings:

  - The values [PONDASI_STRUKTUR,DINDING_PLESTER_CAT,ATAP_PLAFON,LANTAI_KERAMIK,KUSEN_PINTU_JENDELA,KELISTRIKAN,SANITASI_AIR_POMPA,FASAD_KEBERSIHAN] on the enum `checklistbast_item` will be removed. If these variants are still used in the database, this will fail.

*/
-- DropIndex
DROP INDEX `customer_nik_key` ON `customer`;

-- AlterTable
ALTER TABLE `checklistbast` MODIFY `item` ENUM('PINTU', 'JENDELA', 'DINDING', 'LANTAI', 'DAPUR', 'KAMAR_MANDI_WC', 'PLAFON', 'ATAP', 'LISTRIK', 'AIR') NOT NULL;
