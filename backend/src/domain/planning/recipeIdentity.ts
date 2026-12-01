import type { Appliance } from "../profile/types.js";

const mentions: Record<Appliance, RegExp> = {
  stove: /(?:^|[^\p{L}])(?:плит(?:а|и|і|у|ою)|конфорк\p{L}*|варильн\p{L}* поверхн\p{L}*|stove(?:top)?|hob)(?!\p{L})/iu,
  oven: /(?:^|[^\p{L}])(?:духовк\p{L}*|духовці|духов\p{L}* шаф\p{L}*|печі|піч|oven)(?!\p{L})/iu,
  microwave: /мікрохвильов\p{L}*|\bmicrowave\b/iu,
  slow_cooker: /мультивар(?:к\p{L}*|ці)|повільновар(?:к\p{L}*|ці)|\bslow[ -]?cooker\b/iu,
  air_fryer: /аерофритюр\p{L}*|аерогрил\p{L}*|мультип(?:іч|еч)\p{L}*|\bair[ -]?fryer\b/iu,
  kettle: /чайник\p{L}*|\bkettle\b/iu,
  blender: /блендер\p{L}*|\bblender\b/iu,
  fridge: /холодильник\p{L}*|морозильн\p{L}* камер\p{L}*|морозил\p{L}*|\b(?:fridge|refrigerator|freezer)\b/iu,
};

export function mentionedAppliances(steps: readonly string[]): Appliance[] {
  // A microwave oven names one appliance in either language.
  const normalized = steps.map((step) => step.replace(/(мікрохвильов\p{L}*|\bmicrowave)\s+(?:печ\p{L}*|піч|oven)(?!\p{L})/giu, "$1"));
  return (Object.keys(mentions) as Appliance[]).filter((appliance) =>
    normalized.some((step) => mentions[appliance].test(step)),
  );
}

export const normalizeIngredientName = (name: string): string =>
  name.normalize("NFKC").toLocaleLowerCase("uk").replace(/[’ʼ`]/gu, "'").trim().replace(/\s+/gu, " ");

export interface RecipeIdentity {
  ingredients: string[];
  appliances: Appliance[];
}

export function recipeIdentity(
  recipe: { ingredients: readonly { canonicalName: string }[]; requiredAppliances: readonly Appliance[] },
  steps: readonly string[],
): RecipeIdentity {
  return {
    ingredients: [...new Set(recipe.ingredients.map(({ canonicalName }) => normalizeIngredientName(canonicalName)))].sort(),
    appliances: [...new Set([...recipe.requiredAppliances, ...mentionedAppliances(steps)])].sort(),
  };
}
