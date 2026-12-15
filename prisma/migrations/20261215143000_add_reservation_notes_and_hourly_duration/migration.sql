-- AlterTable: Add optional notes column to Reservation
ALTER TABLE "Reservation" ADD COLUMN IF NOT EXISTS "notes" TEXT;

-- AlterTable: Update default durationStepMinutes to 60 (1 hour)
ALTER TABLE "Setting" ALTER COLUMN "durationStepMinutes" SET DEFAULT 60;
UPDATE "Setting" SET "durationStepMinutes" = 60 WHERE "durationStepMinutes" < 60;
