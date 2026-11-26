import { createPilotPrisma } from "./pilotDatabase.js";
import { PrismaRecipeRepository } from "./PrismaRecipeRepository.js";

async function main() {
  const prisma = createPilotPrisma();
  try {
    const imported = await new PrismaRecipeRepository(prisma).importManual();
    console.log(`Manual recipes imported: ${imported.count}. Existing recipes preserved.`);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch(() => {
  console.error("Import failed. Check COOKSI_PILOT_DATABASE_URL and the local pilot migration.");
  process.exitCode = 1;
});
