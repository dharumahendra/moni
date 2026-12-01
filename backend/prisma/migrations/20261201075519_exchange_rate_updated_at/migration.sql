-- AlterTable
ALTER TABLE "exchange_rates" ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Baris lama: anggap terakhir diperbarui saat dibuat, supaya /health/ready tidak langsung
-- menganggap kurs segar hanya karena migration baru saja jalan.
UPDATE "exchange_rates" SET "updated_at" = "created_at";