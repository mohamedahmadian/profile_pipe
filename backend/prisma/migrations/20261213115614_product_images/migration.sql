-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "imageFileIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "logoFileId" TEXT;
