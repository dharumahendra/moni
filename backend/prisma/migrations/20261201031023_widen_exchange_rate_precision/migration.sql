/*
  Warnings:

  - You are about to alter the column `rate` on the `exchange_rates` table. The data in that column could be lost. The data in that column will be cast from `Decimal(18,6)` to `Decimal(20,12)`.
  - You are about to alter the column `predicted_rate` on the `saving_calculations` table. The data in that column could be lost. The data in that column will be cast from `Decimal(18,6)` to `Decimal(20,12)`.


  Aman: semua kurs berbasis IDR bernilai < 1, jadi 8 digit bilangan bulat masih jauh dari cukup.
  Data lama yang sudah terlanjur terpotong 6 desimal tidak bisa dipulihkan dari DB -- jalankan
  ulang `npm run db:backfill-rates` (idempotent, meng-update kolom rate) setelah migration ini.
*/
-- AlterTable
ALTER TABLE "exchange_rates" ALTER COLUMN "rate" SET DATA TYPE DECIMAL(20,12);

-- AlterTable
ALTER TABLE "saving_calculations" ALTER COLUMN "predicted_rate" SET DATA TYPE DECIMAL(20,12);
