import { createInterface } from "node:readline";
import { toMealPlanResult } from "../http/schemas/mealPlans.js";
import { createPilotPrisma } from "../infra/db/pilotDatabase.js";
import { PrismaRecipeRepository } from "../infra/db/PrismaRecipeRepository.js";
import { LlmClient } from "../infra/llm/LlmClient.js";
import { confirmPilotRecipes, PILOT_NUTRITION_TARGETS, previewPilot } from "./codexRecipePilot.js";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const saveRequested = args.length === 1 && args[0] === "--save";
  if (args.length && !saveRequested) {
    console.error("Використання: npm run llm:smoke --workspace=backend -- [--save]");
    process.exitCode = 1;
    return;
  }

  const preview = await previewPilot({
    generate: (input) => new LlmClient({
      binaryPath: process.env.COOKSI_PILOT_CODEX_BIN ?? "",
      codexHome: process.env.COOKSI_PILOT_CODEX_HOME ?? "",
      modelId: process.env.COOKSI_PILOT_CODEX_MODEL ?? "",
      reasoningEffort: process.env.COOKSI_PILOT_CODEX_EFFORT,
    }).generate(input),
  });
  console.log(JSON.stringify({
    source: preview.source,
    ...(preview.source === "codex" ? { provenance: preview.provenance } : { fallbackReason: preview.reason }),
    nutritionTargetsPerServing: PILOT_NUTRITION_TARGETS,
    plan: toMealPlanResult(preview.plan),
  }, null, 2));
  console.log("Дані каталогу демонстраційні. Перевіряйте склад і етикетки продуктів при алергіях.");
  if (!saveRequested || preview.source !== "codex") return;

  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const answers = input[Symbol.asyncIterator]();
  try {
    const result = await confirmPilotRecipes(preview, async (question) => {
      console.log(`${question}.`);
      return (await answers.next()).value;
    }, async (recipes, provenance, confirmedAt) => {
      const prisma = createPilotPrisma();
      try {
        return await new PrismaRecipeRepository(prisma).saveCodex(recipes, provenance, confirmedAt);
      } finally {
        await prisma.$disconnect();
      }
    });
    console.log(result ? `Нових записів: ${result.count}.` : "Запис скасовано.");
  } finally {
    input.close();
  }
}

void main().catch(() => {
  console.error("Помилка пілота. Для запису перевірте COOKSI_PILOT_DATABASE_URL і міграцію локальної БД.");
  process.exitCode = 1;
});
