-- CreateTable
CREATE TABLE "portal_appointments" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "patientName" TEXT,
    "doctorType" TEXT,
    "doctorName" TEXT NOT NULL,
    "providerId" TEXT,
    "slot" TEXT NOT NULL,
    "slotId" TEXT,
    "symptoms" TEXT,
    "urgency" TEXT NOT NULL,
    "appointmentType" TEXT NOT NULL DEFAULT 'consultation',
    "vaccines" JSONB,
    "hospitalId" TEXT,
    "hospitalName" TEXT,
    "ehr" JSONB,
    "source" TEXT NOT NULL DEFAULT 'local',
    "syncStatus" TEXT,
    "reminderAt" TIMESTAMP(3),
    "reminderSentAt" TIMESTAMP(3),
    "reminderFailureCount" INTEGER NOT NULL DEFAULT 0,
    "lastReminderError" TEXT,
    "lastReminderAttemptAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'Booked',
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL,
    "ehrError" TEXT,

    CONSTRAINT "portal_appointments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "portal_appointments_patientId_createdAt_idx" ON "portal_appointments"("patientId", "createdAt");

-- CreateIndex
CREATE INDEX "portal_appointments_doctorName_idx" ON "portal_appointments"("doctorName");

-- CreateIndex
CREATE INDEX "portal_appointments_status_idx" ON "portal_appointments"("status");
