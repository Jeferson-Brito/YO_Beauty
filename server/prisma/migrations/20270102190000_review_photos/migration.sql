ALTER TABLE "ProductReview" ADD COLUMN "photos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "ProductReview"
  ADD CONSTRAINT "ProductReview_max_photos_check" CHECK (cardinality("photos") <= 3);
