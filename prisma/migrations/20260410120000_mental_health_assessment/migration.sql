-- CreateTable
CREATE TABLE "mental_health_assessments" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "level" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "answers" JSONB,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mental_health_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mental_health_assessments_patientId_recordedAt_idx" ON "mental_health_assessments"("patientId", "recordedAt");
