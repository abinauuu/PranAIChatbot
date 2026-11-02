-- CreateTable
CREATE TABLE "ChatWorkflowState" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "userId" TEXT,
    "currentWorkflow" TEXT NOT NULL DEFAULT 'GENERAL',
    "step" TEXT,
    "data" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChatWorkflowState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChatWorkflowState_threadId_key" ON "ChatWorkflowState"("threadId");

-- CreateIndex
CREATE INDEX "ChatWorkflowState_userId_idx" ON "ChatWorkflowState"("userId");
