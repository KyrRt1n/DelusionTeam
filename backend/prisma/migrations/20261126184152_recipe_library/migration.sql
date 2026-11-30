-- CreateEnum
CREATE TYPE "RecipeSource" AS ENUM ('manual', 'codex');

-- CreateTable
CREATE TABLE "Recipe" (
    "id" TEXT NOT NULL,
    "template" JSONB NOT NULL,
    "source" "RecipeSource" NOT NULL,
    "addedBy" TEXT,
    "sourceCommit" TEXT,
    "author" TEXT,
    "cliVersion" TEXT,
    "modelId" TEXT,
    "promptVersion" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "fingerprint" TEXT,

    CONSTRAINT "Recipe_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Recipe_fingerprint_key" ON "Recipe"("fingerprint");
