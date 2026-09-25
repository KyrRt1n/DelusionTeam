// Single entry point into the Prisma Client.
// All backend code that needs DB access imports from here, not from @prisma/client directly.
import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();
