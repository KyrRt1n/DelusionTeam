-- AlterTable
ALTER TABLE "MealPlan" ADD COLUMN     "branchId" TEXT,
ADD COLUMN     "portionScale" DECIMAL(6,3) NOT NULL DEFAULT 1,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "SilpoConnection" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "accessTokenEnc" TEXT NOT NULL,
    "refreshTokenEnc" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SilpoConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SilpoConnection_userId_key" ON "SilpoConnection"("userId");

-- AddForeignKey
ALTER TABLE "SilpoConnection" ADD CONSTRAINT "SilpoConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
