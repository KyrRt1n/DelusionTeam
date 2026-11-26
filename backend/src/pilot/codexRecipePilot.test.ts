import { describe, expect, it, vi } from "vitest";
import { RECIPES } from "../domain/planning/recipes.js";
import { toMealPlanResult } from "../http/schemas/mealPlans.js";
import type { CodexGeneration } from "../infra/llm/LlmClient.js";
import { confirmPilotRecipes, previewPilot } from "./codexRecipePilot.js";

function generation(): CodexGeneration {
  return {
    provenance: { cliVersion: "0.172.0", modelId: "test-model", promptVersion: "test-prompt" },
    recipes: [
      {
        title: "Теплий гарнір з гречки",
        mealSlot: "lunch",
        requiredAppliances: ["stove"],
        minutes: 20,
        ingredients: [{ canonicalName: "гречана крупа", amountPerServing: 70, unit: "g" }],
        steps: ["Зваріть гречану крупу й подайте теплою."],
        containsAllergens: [],
      },
      {
        title: "Картопляні скибочки з духовки",
        mealSlot: "dinner",
        requiredAppliances: ["oven"],
        minutes: 30,
        ingredients: [{ canonicalName: "картопля", amountPerServing: 180, unit: "g" }],
        steps: ["Наріжте картоплю та запечіть до готовності."],
        containsAllergens: [],
      },
    ],
  };
}

describe("Codex recipe pilot", () => {
  it("calculates the preview and warns about allergen traces", async () => {
    const draft = generation();
    const generate = vi.fn().mockResolvedValue(draft);
    const preview = await previewPilot({ generate });
    expect(generate).toHaveBeenCalledOnce();
    expect(preview.source).toBe("codex");
    if (preview.source !== "codex") throw new Error("Expected Codex preview");
    expect(preview.recipes.map((recipe) => recipe.id)).toEqual([expect.any(String), expect.any(String)]);
    expect(preview.plan.dishes.map((dish) => dish.ingredients[0]?.amount)).toEqual([140, 360]);
    expect(preview.recipes.map((recipe) => recipe.ingredients[0]?.amountPerServing)).toEqual([70, 180]);
    const result = toMealPlanResult(preview.plan);
    expect(result.summary.totalPrice).toBeGreaterThan(0);
    expect(result.nutrition.perServing?.kcal).toBeGreaterThan(0);
    expect(result.matchedIngredients[0]?.allergenRisk.warningReasons).toContain("possible_trace");
  });

  it("falls back on provider failure without offering a write", async () => {
    const preview = await previewPilot({ generate: vi.fn().mockRejectedValue(new Error("provider failed")) });
    expect(preview).toMatchObject({ source: "template", reason: "cli_failed" });
    expect(RECIPES.map((recipe) => recipe.title)).toContain(preview.plan.dishes[0]?.title);
    const ask = vi.fn();
    const save = vi.fn();
    expect(await confirmPilotRecipes(preview, ask, save)).toBeNull();
    expect(ask).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it.each([
    { change: { requiredAppliances: ["air_fryer"] }, reason: "draft_rejected" },
    { change: { minutes: 60 }, reason: "draft_rejected" },
    { change: { containsAllergens: ["gluten"] }, reason: "draft_rejected" },
    { change: { title: RECIPES[0]?.title }, reason: "draft_rejected" },
    { change: { ingredients: [{ canonicalName: "невідома крупа", amountPerServing: 70, unit: "g" }] }, reason: "draft_rejected" },
    { change: { ingredients: [{ canonicalName: "гречана крупа", amountPerServing: 10_000, unit: "g" }] }, reason: "plan_ineligible" },
    { change: { ingredients: [{ canonicalName: "макарони", amountPerServing: 200, unit: "g" }] }, reason: "draft_rejected" },
    { change: { ingredients: [{ canonicalName: "гречана крупа", amountPerServing: 0.00001, unit: "g" }] }, reason: "draft_rejected" },
  ])("uses a template for $change", async ({ change, reason }) => {
    const draft = generation();
    const generate = vi.fn().mockResolvedValue({ ...draft, recipes: [{ ...draft.recipes[0], ...change }, draft.recipes[1]] });
    expect(await previewPilot({ generate })).toMatchObject({ source: "template", reason });
  });

  it("does not offer a write if a required ingredient has no match", async () => {
    const preview = await previewPilot({ generate: vi.fn().mockResolvedValue(generation()) });
    preview.plan.lines = preview.plan.lines.slice(1);
    const ask = vi.fn();
    const save = vi.fn();
    expect(await confirmPilotRecipes(preview, ask, save)).toBeNull();
    expect(ask).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it.each([[undefined, undefined], ["", undefined], ["1", "ні"], ["2", undefined]])(
    "cancels on selection %s and confirmation %s",
    async (selection, confirmation) => {
      const preview = await previewPilot({ generate: vi.fn().mockResolvedValue(generation()) });
      const ask = vi.fn().mockResolvedValueOnce(selection).mockResolvedValueOnce(confirmation);
      const save = vi.fn();
      expect(await confirmPilotRecipes(preview, ask, save)).toBeNull();
      expect(save).not.toHaveBeenCalled();
    },
  );

  it.each([["2", [1]], ["1 2", [0, 1]]] as const)("saves only the confirmed selection %s", async (answer, indexes) => {
    const preview = await previewPilot({ generate: vi.fn().mockResolvedValue(generation()) });
    if (preview.source !== "codex") throw new Error("Expected Codex preview");
    const ask = vi.fn().mockResolvedValueOnce(answer).mockResolvedValueOnce("ТАК");
    const save = vi.fn().mockResolvedValue({ count: indexes.length });
    expect(await confirmPilotRecipes(preview, ask, save)).toEqual({ count: indexes.length });
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith(indexes.map((index) => preview.recipes[index]), preview.provenance, expect.any(Date));
  });
});
