ALTER TABLE "Order" ALTER COLUMN "userId" DROP NOT NULL,
  ADD COLUMN "guestHash" TEXT,
  ADD CONSTRAINT "Order_one_owner" CHECK (("userId" IS NULL) <> ("guestHash" IS NULL));

CREATE INDEX "Order_guestHash_createdAt_idx" ON "Order" ("guestHash", "createdAt");
