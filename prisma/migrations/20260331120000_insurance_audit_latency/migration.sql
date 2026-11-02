-- AlterTable
ALTER TABLE "InsuranceVerificationLog" ADD COLUMN     "coverageErrorCode" TEXT,
ADD COLUMN     "eligibilityLatencyMs" INTEGER,
ADD COLUMN     "coverageLatencyMs" INTEGER,
ADD COLUMN     "upstreamCorrelationId" TEXT;
