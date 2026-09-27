-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('male', 'female', 'unspecified');

-- CreateEnum
CREATE TYPE "MealPlanStatus" AS ENUM ('DRAFT_GENERATING', 'DRAFT_READY', 'VALIDATING', 'MATCHING_PRODUCTS', 'READY', 'OVER_BUDGET', 'CART_CONFIRMED', 'FAILED');

-- CreateEnum
CREATE TYPE "NutritionSource" AS ENUM ('PRODUCT', 'REFERENCE_ESTIMATE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "Unit" AS ENUM ('G', 'KG', 'ML', 'L', 'PCS');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "githubId" TEXT,
    "displayName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserPreferences" (
    "userId" UUID NOT NULL,
    "sex" "Sex" NOT NULL,
    "ageYears" INTEGER NOT NULL,
    "heightCm" DECIMAL(5,2) NOT NULL,
    "weightKg" DECIMAL(6,2) NOT NULL,
    "targetWeightKg" DECIMAL(6,2),
    "activityLevel" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "manualOverride" JSONB,
    "isDemoProfile" BOOLEAN NOT NULL DEFAULT true,
    "appliances" TEXT[],
    "budgetPerDay" DECIMAL(10,2) NOT NULL,
    "budgetLevel" TEXT,
    "servings" INTEGER NOT NULL,
    "maxCookingMinutes" INTEGER NOT NULL,
    "allergens" TEXT[],
    "exclusions" TEXT[],
    "goalFreeText" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPreferences_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "StoreSelection" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "cityOrDistrict" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreSelection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealPlan" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" "MealPlanStatus" NOT NULL,
    "budget" DECIMAL(10,2) NOT NULL,
    "servings" INTEGER NOT NULL,
    "goal" TEXT NOT NULL,
    "totalPrice" DECIMAL(10,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MealPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Meal" (
    "id" UUID NOT NULL,
    "mealPlanId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" JSONB NOT NULL,
    "minutes" INTEGER NOT NULL,
    "kcalEstimate" DECIMAL(10,2),
    "proteinEstimate" DECIMAL(10,2),

    CONSTRAINT "Meal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ingredient" (
    "id" UUID NOT NULL,
    "mealId" UUID NOT NULL,
    "canonicalName" TEXT NOT NULL,
    "amount" DECIMAL(12,3) NOT NULL,
    "unit" "Unit" NOT NULL,
    "optional" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Ingredient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductMatch" (
    "id" UUID NOT NULL,
    "ingredientId" UUID NOT NULL,
    "providerProductId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "packageSize" DECIMAL(12,3) NOT NULL,
    "packageUnit" "Unit" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "nutritionJson" JSONB,
    "nutritionSource" "NutritionSource" NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiRun" (
    "id" UUID NOT NULL,
    "mealPlanId" UUID NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "latencyMs" INTEGER NOT NULL,
    "outcome" TEXT NOT NULL,
    "validationErrors" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_githubId_key" ON "User"("githubId");

-- CreateIndex
CREATE INDEX "StoreSelection_userId_idx" ON "StoreSelection"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreSelection_userId_provider_branchId_key" ON "StoreSelection"("userId", "provider", "branchId");

-- CreateIndex
CREATE INDEX "MealPlan_userId_createdAt_idx" ON "MealPlan"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Meal_mealPlanId_idx" ON "Meal"("mealPlanId");

-- CreateIndex
CREATE INDEX "Ingredient_mealId_idx" ON "Ingredient"("mealId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductMatch_ingredientId_key" ON "ProductMatch"("ingredientId");

-- CreateIndex
CREATE INDEX "ProductMatch_providerProductId_idx" ON "ProductMatch"("providerProductId");

-- CreateIndex
CREATE INDEX "AiRun_mealPlanId_idx" ON "AiRun"("mealPlanId");

-- AddForeignKey
ALTER TABLE "UserPreferences" ADD CONSTRAINT "UserPreferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreSelection" ADD CONSTRAINT "StoreSelection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealPlan" ADD CONSTRAINT "MealPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meal" ADD CONSTRAINT "Meal_mealPlanId_fkey" FOREIGN KEY ("mealPlanId") REFERENCES "MealPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ingredient" ADD CONSTRAINT "Ingredient_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "Meal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductMatch" ADD CONSTRAINT "ProductMatch_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiRun" ADD CONSTRAINT "AiRun_mealPlanId_fkey" FOREIGN KEY ("mealPlanId") REFERENCES "MealPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
