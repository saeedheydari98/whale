-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "whalePayEligible" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "WhalePaySetting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "paymentInstructions" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhalePaySetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhalePayPlan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "allProducts" BOOLEAN NOT NULL DEFAULT true,
    "productIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "installmentCount" INTEGER NOT NULL DEFAULT 4,
    "firstPaymentAtCheckout" BOOLEAN NOT NULL DEFAULT true,
    "intervalDays" INTEGER NOT NULL DEFAULT 30,
    "dueDay" INTEGER,
    "minimumAmount" INTEGER NOT NULL DEFAULT 1,
    "maximumAmount" INTEGER NOT NULL DEFAULT 2000000000,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhalePayPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhalePayCreditRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "baseCredit" INTEGER NOT NULL DEFAULT 0,
    "purchaseCountStep" INTEGER NOT NULL DEFAULT 1,
    "creditPerCountStep" INTEGER NOT NULL DEFAULT 0,
    "purchaseAmountStep" INTEGER NOT NULL DEFAULT 1,
    "creditPerAmountStep" INTEGER NOT NULL DEFAULT 0,
    "maximumCredit" INTEGER NOT NULL DEFAULT 2000000000,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhalePayCreditRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhalePayAccount" (
    "userId" INTEGER NOT NULL,
    "manualCredit" INTEGER NOT NULL DEFAULT 0,
    "manualMode" TEXT NOT NULL DEFAULT 'add',
    "blocked" BOOLEAN NOT NULL DEFAULT false,
    "outstanding" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhalePayAccount_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "WhalePayContract" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "orderId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'awaiting_payment',
    "planSnapshot" JSONB NOT NULL,
    "principal" INTEGER NOT NULL,
    "upfrontAmount" INTEGER NOT NULL,
    "outstanding" INTEGER NOT NULL,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhalePayContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhalePayInstallment" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "principalAmount" INTEGER NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "WhalePayInstallment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhalePayPayment" (
    "id" TEXT NOT NULL,
    "installmentId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "submittedBy" INTEGER NOT NULL,
    "reviewedBy" INTEGER,
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "WhalePayPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhalePayLedger" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "actorId" INTEGER,
    "type" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "reference" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhalePayLedger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhalePayContract_orderId_key" ON "WhalePayContract"("orderId");

-- CreateIndex
CREATE INDEX "WhalePayContract_userId_createdAt_idx" ON "WhalePayContract"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhalePayContract_userId_requestKey_key" ON "WhalePayContract"("userId", "requestKey");

-- CreateIndex
CREATE INDEX "WhalePayInstallment_dueAt_paidAt_cancelledAt_idx" ON "WhalePayInstallment"("dueAt", "paidAt", "cancelledAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhalePayInstallment_contractId_sequence_key" ON "WhalePayInstallment"("contractId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "WhalePayPayment_reference_key" ON "WhalePayPayment"("reference");

-- CreateIndex
CREATE INDEX "WhalePayPayment_status_createdAt_idx" ON "WhalePayPayment"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhalePayLedger_reference_key" ON "WhalePayLedger"("reference");

-- CreateIndex
CREATE INDEX "WhalePayLedger_userId_createdAt_idx" ON "WhalePayLedger"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "WhalePayAccount" ADD CONSTRAINT "WhalePayAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhalePayContract" ADD CONSTRAINT "WhalePayContract_userId_fkey" FOREIGN KEY ("userId") REFERENCES "WhalePayAccount"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhalePayContract" ADD CONSTRAINT "WhalePayContract_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhalePayInstallment" ADD CONSTRAINT "WhalePayInstallment_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "WhalePayContract"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhalePayPayment" ADD CONSTRAINT "WhalePayPayment_installmentId_fkey" FOREIGN KEY ("installmentId") REFERENCES "WhalePayInstallment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhalePayLedger" ADD CONSTRAINT "WhalePayLedger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "WhalePayAccount"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
