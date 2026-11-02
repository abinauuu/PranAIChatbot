-- CreateTable
CREATE TABLE "InsuranceVerificationLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "payerId" TEXT NOT NULL,
    "memberIdSuffix" TEXT,
    "dateOfService" TEXT,
    "eligibilityStatus" TEXT,
    "coverageSummary" JSONB,
    "mock" BOOLEAN NOT NULL,
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InsuranceVerificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InsuranceVerificationLog_userId_createdAt_idx" ON "InsuranceVerificationLog"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "InsuranceVerificationLog" ADD CONSTRAINT "InsuranceVerificationLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
