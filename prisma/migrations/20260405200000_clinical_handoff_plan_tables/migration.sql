-- CreateTable
CREATE TABLE "ClinicalHandoff" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "authorDoctorUsername" TEXT,
    "fromRole" TEXT NOT NULL,
    "toRole" TEXT NOT NULL,
    "encounterContext" TEXT,
    "summaryStructured" JSONB,
    "freeText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicalHandoff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VitalReading" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "unit" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT NOT NULL DEFAULT 'patient',

    CONSTRAINT "VitalReading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CareAlert" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "vitalType" TEXT,
    "message" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'warn',
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CareAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedicationListSnapshot" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "label" TEXT,

    CONSTRAINT "MedicationListSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedicationReconciliationSession" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "snapshotBeforeId" TEXT,
    "snapshotAfterId" TEXT,
    "diff" JSONB,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MedicationReconciliationSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientPathwayProgress" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "pathwayType" TEXT NOT NULL,
    "pathwayKey" TEXT NOT NULL,
    "progress" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientPathwayProgress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClinicalHandoff_patientId_createdAt_idx" ON "ClinicalHandoff"("patientId", "createdAt");

-- CreateIndex
CREATE INDEX "VitalReading_patientId_recordedAt_idx" ON "VitalReading"("patientId", "recordedAt");

-- CreateIndex
CREATE INDEX "CareAlert_patientId_resolvedAt_idx" ON "CareAlert"("patientId", "resolvedAt");

-- CreateIndex
CREATE INDEX "MedicationListSnapshot_patientId_capturedAt_idx" ON "MedicationListSnapshot"("patientId", "capturedAt");

-- CreateIndex
CREATE INDEX "MedicationReconciliationSession_patientId_idx" ON "MedicationReconciliationSession"("patientId");

-- CreateIndex
CREATE INDEX "PatientPathwayProgress_patientId_idx" ON "PatientPathwayProgress"("patientId");

-- CreateIndex
CREATE UNIQUE INDEX "PatientPathwayProgress_patientId_pathwayType_pathwayKey_key" ON "PatientPathwayProgress"("patientId", "pathwayType", "pathwayKey");
