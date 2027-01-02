ALTER TABLE "StoreSettings"
  ADD COLUMN "creditMaxInstallments" INTEGER NOT NULL DEFAULT 3 CHECK ("creditMaxInstallments" BETWEEN 1 AND 24),
  ADD COLUMN "creditInterestBps" INTEGER NOT NULL DEFAULT 0 CHECK ("creditInterestBps" BETWEEN 0 AND 10000);
ALTER TABLE "Order" ADD COLUMN "creditInterestCents" INTEGER NOT NULL DEFAULT 0 CHECK ("creditInterestCents" >= 0);
ALTER TABLE "Order" DROP CONSTRAINT "Order_creditInstallments_check";
ALTER TABLE "Order" ADD CONSTRAINT "Order_creditInstallments_check"
  CHECK ("creditInstallments" IS NULL OR ("paymentMethod" = 'credit' AND "creditInstallments" BETWEEN 1 AND 24));
UPDATE "StoreSettings" SET "installmentMessage" = ''
WHERE "installmentMessage" = 'Cartão de crédito em até 3x com juros';
