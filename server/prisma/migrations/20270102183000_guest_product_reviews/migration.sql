ALTER TABLE "ProductReview" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "ProductReview" ADD COLUMN "guestHash" TEXT;
ALTER TABLE "ProductReview"
  ADD CONSTRAINT "ProductReview_one_author_check"
  CHECK (("userId" IS NULL) <> ("guestHash" IS NULL));
CREATE UNIQUE INDEX "ProductReview_productId_guestHash_key" ON "ProductReview"("productId", "guestHash");
