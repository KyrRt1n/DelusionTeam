// Allergen check of a store product against the allergens the user selected (US-5.5, US-6.3).
// Pure and deterministic: keyword search in the product name and composition (Ukrainian & English), never an LLM.
// It is an automated hint, not a safety guarantee: uncertainty becomes a warning, never "safe".

import type { Allergen } from "../profile/types.js";

/** contains: named in the product; may_contain: only in a "may contain / traces" clause;
 *  unknown: no composition to check; absent: composition present and nothing found. */
export type AllergenVerdict = "contains" | "may_contain" | "unknown" | "absent";

export type AllergenWarningReason =
  | "product_not_matched"
  | "composition_missing"
  | "possible_trace"
  | "composition_unrecognized";

export interface AllergenRisk {
  status: "none_detected" | "warning";
  relevantAllergens: Allergen[];
  warningReasons: AllergenWarningReason[];
}

export interface ProductText {
  name: string;
  composition?: string | null | undefined;
}

/** Word stems (lower case) per allergen. "other" cannot be recognized automatically. */
export const ALLERGEN_KEYWORDS: Readonly<Record<Exclude<Allergen, "other">, readonly string[]>> = {
  peanuts: ["арахіс", "земляний горіх", "земляні горіх", "peanut", "groundnut", "arachis"],
  tree_nuts: [
    "горіх", "горіш", "мигдал", "фундук", "кеш'ю", "кешью", "фісташ", "пекан", "макадамі", "кедров",
    "nut$", "nuts$", "almond", "hazelnut", "walnut", "cashew", "pistachio", "pecan", "macadamia", "pine nut", "brazil nut", "chestnut",
  ],
  // "сир$" etc. are whole words: "сир" must not match "сироп" or "сирий".
  lactose: [
    "молок", "молоч", "лактоз", "вершк", "сироватк", "йогурт", "кефір", "сметан", "сирн", "сирок", "сир$", "сиру$", "сири$", "сиром$", "сирі$", "сирів$", "казеїн", "ряжанк", "масло вершк",
    "milk", "dairy", "lactose", "cream", "whey", "yogurt", "yoghurt", "kefir", "sour cream", "cheese", "casein", "butter$",
  ],
  gluten: [
    "пшени", "борошн", "глютен", "клейковин", "жит", "ячмін", "ячмен", "овес", "вівся", "манн", "спельт", "макарон", "спагеті", "сухар",
    "wheat", "flour", "gluten", "rye$", "barley", "oat$", "oats$", "oatmeal", "spelt", "semolina", "pasta", "spaghetti", "breadcrumb", "couscous", "bulgur",
  ],
  seafood: [
    "риб", "тунець", "тунц", "лосос", "сьомг", "форел", "скумбрі", "оселед", "хек", "тріск", "минта", "сардин", "шпрот", "анчоус",
    "короп", "судак", "пангасіус", "дорад", "кревет", "мідії", "мідій", "кальмар", "краб", "молюск", "ракоподібн", "морепродукт", "ікр",
    "fish$", "fishes$", "tuna", "salmon", "trout", "mackerel", "herring", "hake", "cod$", "pollock", "sardine", "anchovy", "carp$",
    "shrimp", "prawn", "mussel", "squid", "calamari", "crab$", "shellfish", "mollusc", "crustacean", "seafood", "caviar", "roe$",
  ],
  eggs: [
    "яйц", "яєц", "яєч", "яйк", "жовток", "жовтк", "меланж",
    "egg$", "eggs$", "egg yolk", "egg white", "yolk", "albumin", "mayonnaise",
  ],
  soy: [
    "соя", "сої", "соєв", "соєю",
    "soy$", "soya$", "soybean", "soymilk", "tofu", "edamame", "soy lecithin",
  ],
};

const TRACE_MARKERS = [
  "може містити", "можуть містити", "може мати сліди", "сліди", "слідові кількості", "можлива наявність",
  "may contain", "may contain traces", "traces of", "traces", "trace amounts", "manufactured in a facility", "produced in a facility",
];

const normalize = (value: string): string => ` ${value.toLocaleLowerCase("uk").replace(/[’ʼ`]/g, "'").replace(/\s+/g, " ")} `;

/** True when a stem occurs and is not negated by a preceding "без"/"without"/"no" or trailing "-free"/" free". */
function mentions(text: string, pattern: string): boolean {
  const wholeWord = pattern.endsWith("$");
  const stem = wholeWord ? pattern.slice(0, -1) : pattern;
  let from = 0;
  for (;;) {
    const index = text.indexOf(stem, from);
    if (index < 0) return false;
    const before = text.slice(Math.max(0, index - 8), index);
    const after = text.slice(index + stem.length, index + stem.length + 6);
    // A stem must start a word ("риб" is not inside "грибний"); a "$" pattern must also end one.
    const startsWord = index === 0 || /[\s,.;:()«»"'\-/%\d]/.test(text.charAt(index - 1));
    const endsWord = !wholeWord || !/[\p{L}']/u.test(text.charAt(index + stem.length));
    const negated = /(?:без|without|no)\s$/.test(before) || /^[\s-]free(?=$|[\s,.;:()«»"'\-/%\d])/.test(after);
    if (startsWord && endsWord && !negated) return true;
    from = index + stem.length;
  }
}

/** Splits a composition into the main part and the "may contain traces" part. */
function splitTraces(composition: string): { main: string; traces: string } {
  const text = normalize(composition);
  let cut = -1;
  for (const marker of TRACE_MARKERS) {
    const index = text.indexOf(marker);
    if (index >= 0 && (cut < 0 || index < cut)) cut = index;
  }
  return cut < 0 ? { main: text, traces: "" } : { main: text.slice(0, cut), traces: text.slice(cut) };
}

export function checkAllergen(allergen: Allergen, product: ProductText): AllergenVerdict {
  const composition = product.composition?.trim() ?? "";
  if (allergen === "other") return "unknown";
  const stems = ALLERGEN_KEYWORDS[allergen];
  const name = normalize(product.name);
  if (stems.some((stem) => mentions(name, stem))) return "contains";
  if (!composition) return "unknown";
  const { main, traces } = splitTraces(composition);
  if (stems.some((stem) => mentions(main, stem))) return "contains";
  if (traces && stems.some((stem) => mentions(traces, stem))) return "may_contain";
  return "absent";
}

export function checkAllergens(allergens: readonly Allergen[], product: ProductText): Map<Allergen, AllergenVerdict> {
  return new Map(allergens.map((allergen) => [allergen, checkAllergen(allergen, product)] as const));
}

/** A direct conflict: the product must never be offered for this user (AC-US-6.3-02). */
export function hasDirectConflict(allergens: readonly Allergen[], product: ProductText): boolean {
  return allergens.some((allergen) => checkAllergen(allergen, product) === "contains");
}

/** Risk of one plan line for the response (contract AllergenRisk). `product` null = not matched. */
export function assessAllergenRisk(allergens: readonly Allergen[], product: ProductText | null): AllergenRisk {
  if (allergens.length === 0) return { status: "none_detected", relevantAllergens: [], warningReasons: [] };
  if (!product) {
    return { status: "warning", relevantAllergens: [...allergens], warningReasons: ["product_not_matched"] };
  }
  const relevant = new Set<Allergen>();
  const reasons = new Set<AllergenWarningReason>();
  for (const [allergen, verdict] of checkAllergens(allergens, product)) {
    if (verdict === "absent") continue;
    relevant.add(allergen);
    if (verdict === "may_contain") reasons.add("possible_trace");
    if (verdict === "contains") reasons.add("composition_unrecognized");
    if (verdict === "unknown") reasons.add(product.composition?.trim() ? "composition_unrecognized" : "composition_missing");
  }
  return {
    status: reasons.size > 0 ? "warning" : "none_detected",
    relevantAllergens: [...relevant],
    warningReasons: [...reasons],
  };
}
