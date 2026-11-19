/*
  Warnings:

  - You are about to drop the column `status_pekerjaan` on the `customer` table. All the data in the column will be lost.
  - You are about to drop the column `status_pernikahan` on the `customer` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `customer` DROP COLUMN `status_pekerjaan`,
    DROP COLUMN `status_pernikahan`;
