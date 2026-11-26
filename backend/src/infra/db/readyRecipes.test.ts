import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { RECIPES } from "../../domain/planning/recipes.js";
import { PrismaRecipeRepository } from "./PrismaRecipeRepository.js";

describe("ready recipe library", () => {
  it("queries manual and confirmed recipes and accepts older optional-ingredient metadata", async () => {
    const findMany = vi.fn().mockResolvedValue([{ template: RECIPES[0] }, { template: { title: "invalid" } }]);
    const client = { recipe: { findMany } } as unknown as PrismaClient;
    const [recipe, ...remaining] = await new PrismaRecipeRepository(client).listReady();
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { OR: [{ source: "manual" }, { source: "codex", confirmedAt: { not: null } }] },
    }));
    expect(recipe?.id).toBe(RECIPES[0]?.id);
    expect(recipe?.ingredients[0]?.optional).toBe(false);
    expect(remaining).toHaveLength(0);
  });
});
