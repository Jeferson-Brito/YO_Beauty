ALTER TYPE "ProductStatus" ADD VALUE 'DRAFT';
ALTER TABLE "Product" ADD COLUMN "catalogDetails" JSONB;
