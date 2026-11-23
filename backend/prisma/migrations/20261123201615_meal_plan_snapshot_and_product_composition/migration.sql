-- AlterTable
ALTER TABLE "Ingredient" ADD COLUMN     "baseAmount" DECIMAL(12,3);

-- AlterTable
ALTER TABLE "MealPlan" ADD COLUMN     "allergens" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "catalogProvider" TEXT NOT NULL DEFAULT 'mock',
ADD COLUMN     "exclusions" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "ProductMatch" ADD COLUMN     "composition" TEXT;
