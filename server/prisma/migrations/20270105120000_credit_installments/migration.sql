ALTER TABLE "Order" ADD COLUMN "creditInstallments" INTEGER;
ALTER TABLE "Order" ADD CONSTRAINT "Order_creditInstallments_check"
  CHECK ("creditInstallments" IS NULL OR ("paymentMethod" = 'credit' AND "creditInstallments" BETWEEN 1 AND 3));
UPDATE "StoreSettings" SET "installmentMessage" = 'Cartão de crédito em até 3x com juros'
WHERE lower("installmentMessage") IN ('parcele em até 12x no cartão', 'parcele em até 12x');
