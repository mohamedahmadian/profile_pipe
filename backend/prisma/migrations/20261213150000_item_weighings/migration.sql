-- Weighings move from the truck (OrderDriver) to the order item.
-- Per-truck weights cannot be mapped to items, so they are dropped; items that already
-- have a final weight (finalized orders) are backfilled as item weighings.

-- DropForeignKey
ALTER TABLE "Weighing" DROP CONSTRAINT "Weighing_orderDriverId_fkey";

-- DropIndex
DROP INDEX "Weighing_orderDriverId_key";

-- Old per-truck rows
DELETE FROM "Weighing";

-- AlterTable
ALTER TABLE "Weighing" DROP COLUMN "orderDriverId",
ADD COLUMN "orderItemId" TEXT NOT NULL;

-- Backfill from items that already have a final weight
INSERT INTO "Weighing" ("id", "orderId", "orderItemId", "weightKg", "updatedAt")
SELECT 'bf' || md5(random()::text || i."id"), i."orderId", i."id", i."actualWeightKg", CURRENT_TIMESTAMP
FROM "OrderItem" i
WHERE i."actualWeightKg" IS NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Weighing_orderItemId_key" ON "Weighing"("orderItemId");

-- AddForeignKey
ALTER TABLE "Weighing" ADD CONSTRAINT "Weighing_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
