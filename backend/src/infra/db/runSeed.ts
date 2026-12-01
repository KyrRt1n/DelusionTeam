// `npm run db:seed --workspace=backend`: fills a migrated local database with demo data (seedDemoData.ts).

import { prisma } from "./prisma.js";
import { seedDemoData } from "./seedDemoData.js";

try {
  const { users, plans } = await seedDemoData(prisma);
  process.stdout.write(`Seed done: ${users} demo users, ${plans} saved meal plans (mock catalog).\n`);
} catch (error) {
  process.stderr.write(`Seed failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
