import type { PrismaClient } from "@prisma/client";
import type { RecipeTemplate } from "../../domain/planning/types.js";
import { storedRecipeSchema } from "../llm/codexRecipeSchema.js";

export class PrismaRecipeRepository {
  constructor(private readonly client: Pick<PrismaClient, "recipe">) {}

  async listReady(): Promise<RecipeTemplate[]> {
    const rows = await this.client.recipe.findMany({
      where: { OR: [{ source: "manual" }, { source: "codex", confirmedAt: { not: null } }] },
      select: { template: true },
      orderBy: { id: "asc" },
    });
    return rows.flatMap(({ template }) => {
      const parsed = storedRecipeSchema.safeParse(template);
      if (!parsed.success) return [];
      const { ingredients, ...recipe } = parsed.data;
      return [{
        ...recipe,
        ingredients: ingredients.map(({ optional = false, ...ingredient }) => ({ ...ingredient, optional })),
      }];
    });
  }
}
