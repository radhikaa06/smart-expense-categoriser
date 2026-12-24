-- CreateEnum
CREATE TYPE "CategorySource" AS ENUM ('MODEL', 'RULE', 'USER');

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "categorySource" "CategorySource",
ADD COLUMN     "confidence" DOUBLE PRECISION,
ADD COLUMN     "needsReview" BOOLEAN NOT NULL DEFAULT false;


-- Older rows without a real category stay in the review list.
UPDATE "Transaction" SET "needsReview" = true WHERE "category" IS NULL OR "category" = 'Other';
