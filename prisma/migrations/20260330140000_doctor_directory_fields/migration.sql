-- AlterTable
ALTER TABLE "Doctor" ADD COLUMN "specialtySlug" TEXT;
ALTER TABLE "Doctor" ADD COLUMN "hospital" TEXT;
ALTER TABLE "Doctor" ADD COLUMN "location" TEXT;
ALTER TABLE "Doctor" ADD COLUMN "experience" TEXT;
ALTER TABLE "Doctor" ADD COLUMN "specialization" TEXT;

-- CreateIndex
CREATE INDEX "Doctor_active_specialtySlug_idx" ON "Doctor"("active", "specialtySlug");
