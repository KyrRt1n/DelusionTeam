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
  // "сирі" is left out: it is mostly the plural of "сирий" (raw), as in "овочі сирі".
  lactose: [
    "молок", "молоч", "лактоз", "вершк", "сироватк", "йогурт", "кефір", "сметан", "сирн", "сирок", "сир$", "сиру$", "сири$", "сиром$", "сирів$", "казеїн", "ряжанк", "масло вершк",
    // Bare "масло" is dairy butter in Ukrainian labels; plant "масло" (какао, кокосове...) is excluded below.
    "масло$", "масла$", "маслом$", "маслі$",
    "milk", "dairy", "lactose", "cream", "whey", "yogurt", "yoghurt", "kefir", "sour cream", "cheese", "casein", "butter$",
  ],
  gluten: [
    "пшени", "борошн", "глютен", "клейковин", "жит", "ячмін", "ячмен", "овес", "вівся", "манн", "спельт", "макарон", "спагеті", "сухар",
    "кускус", "булгур", "перлов", "ячн", "ячк", "хліб$", "хліба$", "хлібом$", "хлібн", "батон$", "батона$", "батону$", "лаваш", "булк",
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

// Phrases that contain an allergen stem but do not name the allergen ("ікра кабачкова" is squash spread,
// "мускатний горіх" is a spice). They are blanked out before the stems are searched, per allergen.
const W = "(?<=^|[^\\p{L}'])";
const phrase = (source: string): RegExp => new RegExp(`${W}(?:${source})`, "gu");
const PLANT_MILK = "кокос|мигдал|вівся|соєв|рисов";
const MILK_NOUN = "молок\\p{L}*|молочк\\p{L}*|вершк(?!ов)\\p{L}*";
const PLANT_OIL = "какао|кокос|арахіс|горіх|пальм|соняшник|оливк|рослинн|лля|гірчич|кунжут|гарбуз|ріпак";
const NOT_ALLERGEN: Readonly<Partial<Record<Exclude<Allergen, "other">, readonly RegExp[]>>> = {
  seafood: [
    phrase("ікр\\p{L}* (?:кабачк|баклажан|овоч|гриб|буряк|морк|перц)\\p{L}*"),
    phrase("(?:кабачк|баклажан|овоч|гриб|буряк|морк|перц)\\p{L}* ікр\\p{L}*"),
    phrase("рибофлавін\\p{L}*"),
  ],
  lactose: [
    // Only the nouns "молоко"/"молочко"/"вершки" next to a plant adjective: the dairy adjectives
    // "молочн-"/"вершков-" stay ("каша рисова молочна", "морозиво вершкове горіхове" are dairy).
    phrase(`(?:${PLANT_MILK})\\p{L}* (?:${MILK_NOUN})`),
    phrase(`(?:${MILK_NOUN}) (?:${PLANT_MILK})\\p{L}*`),
    phrase(`(?:${PLANT_OIL})\\p{L}* масл\\p{L}*`),
    phrase(`масл\\p{L}* (?:${PLANT_OIL})\\p{L}*`),
    phrase("(?:coconut|almond|oat|soy|soya|rice|cashew|nut|plant)[\\s-](?:milk|cream)"),
    phrase("(?:peanut|cocoa|cacao|shea|nut|almond|cashew|seed)[\\s-]butter"),
  ],
  tree_nuts: [
    phrase("(?:мускатн|кокос|землян)\\p{L}* горіх\\p{L}*"),
    phrase("горіх\\p{L}* (?:мускатн|кокос)\\p{L}*"),
  ],
};

// Explicit "lactose-free" wording: lactose is not an umbrella restriction on milk (COOKBOOK_CONSTRAINTS 4.1).
// It covers only the one word it qualifies ("молоко безлактозне", "lactose-free milk"); that phrase is
// blanked out and the rest of the text is still searched, so other dairy next to it is still found.
// A word of 1-2 letters ("з", "і") is not taken as the qualified noun.
const LACTOSE_FREE_PHRASES: readonly RegExp[] = [
  phrase("([\\p{L}']{3,}) безлактозн\\p{L}*"),
  phrase("([\\p{L}']{3,}) без лактози"),
  phrase("([\\p{L}']{3,}) free from lactose"),
  phrase("безлактозн\\p{L}* ([\\p{L}']+)"),
  phrase("lactose[\\s-]free ([\\p{L}']+)"),
];

/** Blanks lactose-free phrases out of the text and returns the words they qualified. */
function stripLactoseFree(text: string): { text: string; nouns: string[] } {
  const nouns: string[] = [];
  const stripped = LACTOSE_FREE_PHRASES.reduce(
    (acc, pattern) =>
      acc.replace(pattern, (_match: string, noun: string) => {
        nouns.push(noun);
        return " ";
      }),
    text,
  );
  return { text: stripped, nouns };
}

/** A word in the composition is the same food as a lactose-free noun from the name
 *  ("Молоко безлактозне" -> "молоко", "молока"); short nouns must match exactly. */
function sameFood(word: string, noun: string): boolean {
  return noun.length > 5 ? word.startsWith(noun.slice(0, 5)) : word === noun;
}

function stripNamedLactoseFree(text: string, nouns: readonly string[]): string {
  if (nouns.length === 0) return text;
  return text.replace(/[\p{L}']+/gu, (word) => (nouns.some((noun) => sameFood(word, noun)) ? " " : word));
}

const TRACE_MARKERS = [
  "може містити", "можуть містити", "може мати сліди", "сліди", "слідові кількості", "можлива наявність",
  "may contain", "may contain traces", "traces of", "traces", "trace amounts", "manufactured in a facility", "produced in a facility",
];

const normalize = (value: string): string => ` ${value.toLocaleLowerCase("uk").replace(/[’ʼ`]/g, "'").replace(/\s+/g, " ")} `;

const stripNotAllergen = (allergen: Exclude<Allergen, "other">, text: string): string =>
  (NOT_ALLERGEN[allergen] ?? []).reduce((acc, pattern) => acc.replace(pattern, " "), text);

/** True when a stem occurs and is not negated by a preceding "без"/"without"/"no"/"не містить"
 *  or trailing "-free"/" free" (but "free range" is not a negation). */
function mentions(text: string, pattern: string): boolean {
  const wholeWord = pattern.endsWith("$");
  const stem = wholeWord ? pattern.slice(0, -1) : pattern;
  let from = 0;
  for (;;) {
    const index = text.indexOf(stem, from);
    if (index < 0) return false;
    const before = text.slice(Math.max(0, index - 24), index);
    const after = text.slice(index + stem.length, index + stem.length + 16);
    // A stem must start a word ("риб" is not inside "грибний"); a "$" pattern must also end one.
    const startsWord = index === 0 || /[\s,.;:()«»"'\-/%\d]/.test(text.charAt(index - 1));
    const endsWord = !wholeWord || !/[\p{L}']/u.test(text.charAt(index + stem.length));
    const negated =
      /(?:^|[^\p{L}'])(?:без|without|no|не містить|не містять|does not contain|free from|free of)\s$/u.test(before) ||
      /^[\s-]free(?=$|[\s,.;:()«»"'\-/%\d])(?![\s-]range)/.test(after);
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
  const found = (text: string): boolean => {
    const cleaned = stripNotAllergen(allergen, text);
    return stems.some((stem) => mentions(cleaned, stem));
  };
  let name = normalize(product.name);
  const parts = composition ? splitTraces(composition) : { main: "", traces: "" };
  const traces = parts.traces;
  let main = parts.main;
  if (allergen === "lactose") {
    // "Молоко безлактозне" in the name also covers "молоко" in the main composition (not the trace clause).
    const fromName = stripLactoseFree(name);
    name = fromName.text;
    main = stripNamedLactoseFree(stripLactoseFree(main).text, fromName.nouns);
  }
  if (found(name)) return "contains";
  if (!composition) return "unknown";
  if (found(main)) return "contains";
  if (traces && found(traces)) return "may_contain";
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
export function assessAllergenRisk(selected: readonly Allergen[], product: ProductText | null): AllergenRisk {
  // "other" is free text that cannot be checked automatically and is not part of the MVP rule
  // (COOKBOOK_CONSTRAINTS 4.1); the general limitation notice covers it, not a warning on every line.
  const allergens = selected.filter((allergen) => allergen !== "other");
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
