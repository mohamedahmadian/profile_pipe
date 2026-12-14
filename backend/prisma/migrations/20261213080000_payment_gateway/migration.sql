-- CreateEnum
CREATE TYPE "GatewayTxStatus" AS ENUM ('INIT', 'PAID', 'VERIFIED', 'FAILED', 'CANCELED', 'EXPIRED', 'REVERSED');

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "cardPan" TEXT,
ADD COLUMN     "gatewayAuthority" TEXT;

-- CreateTable
CREATE TABLE "GatewayTransaction" (
    "id" TEXT NOT NULL,
    "authority" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "amount" DECIMAL(18,0) NOT NULL,
    "description" TEXT NOT NULL,
    "callbackUrl" TEXT NOT NULL,
    "mobile" TEXT,
    "merchantRef" TEXT,
    "status" "GatewayTxStatus" NOT NULL DEFAULT 'INIT',
    "failReason" TEXT,
    "cardPan" TEXT,
    "cardHash" TEXT,
    "bankName" TEXT,
    "refId" TEXT,
    "traceNo" TEXT,
    "fee" DECIMAL(18,0),
    "otp" TEXT,
    "otpSentAt" TIMESTAMP(3),
    "otpExpiresAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "handledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GatewayTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GatewayTransaction_authority_key" ON "GatewayTransaction"("authority");

-- CreateIndex
CREATE INDEX "GatewayTransaction_status_createdAt_idx" ON "GatewayTransaction"("status", "createdAt");

-- CreateIndex
CREATE INDEX "GatewayTransaction_merchantRef_idx" ON "GatewayTransaction"("merchantRef");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_gatewayAuthority_key" ON "Payment"("gatewayAuthority");

