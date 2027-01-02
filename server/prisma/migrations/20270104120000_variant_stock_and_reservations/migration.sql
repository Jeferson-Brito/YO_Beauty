ALTER TABLE "Product" ADD COLUMN "variantStock" JSONB, ADD COLUMN "unallocatedStock" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrderItem" ADD COLUMN "variantStockKey" TEXT;
ALTER TABLE "Order" ADD COLUMN "reservationExpiresAt" TIMESTAMP(3), ADD COLUMN "reservationExpiredAt" TIMESTAMP(3);
CREATE INDEX "Order_orderStatus_reservationExpiresAt_idx" ON "Order"("orderStatus", "reservationExpiresAt");
