// User exclusions ("Гриби", "стегн"): case-insensitive substring match, shared by the planner (recipe
// titles and ingredients) and the cheapening step (replacement product names).
// A general word also excludes its kinds: "Гриби" must exclude "печериці", or a buckwheat-with-champignons
// dish slips through. Product names are data; this only widens what the user asked to exclude.

const normalize = (value: string): string => value.trim().toLocaleLowerCase("uk").replace(/[’ʼ`]/g, "'");

// Chicken cuts named with "куряче"/"курячі" in either word order. Not "куряче"/"курячі" alone: "яйце куряче",
// "яйця курячі" are eggs. "куряча"/"курячий" are never eggs, so they stay plain stems.
const CHICKEN_NEUTER_CUTS = ["філе", "стегно", "крило", "серце", "м'ясо", "філе-гриль"] as const;
const CHICKEN_PLURAL_CUTS = [
  "стегна", "крильця", "крила", "гомілки", "гомілочки", "серця", "шлунки", "ніжки", "печінки", "грудки", "тушки", "філе",
] as const;
const chickenCutStems = (adjective: string, cuts: readonly string[]): string[] =>
  cuts.flatMap((cut) => [`${adjective} ${cut}`, `${cut} ${adjective}`]);

/** An exclusion starting with `key` also excludes these stems (lower case, apostrophe as "'"). */
const EXCLUSION_GROUPS: ReadonlyArray<{ keys: readonly string[]; stems: readonly string[] }> = [
  { keys: ["гриб"], stems: ["гриб", "печериц", "шампіньйон", "глив", "опеньк", "опеньок", "лисичк", "маслюк"] },
  { keys: ["риб"], stems: ["риб", "хек", "тунець", "тунц", "лосос", "сьомг", "форел", "скумбрі", "оселед", "минта", "тріск", "сардин", "шпрот", "короп", "судак"] },
  { keys: ["морепродукт"], stems: ["морепродукт", "кревет", "мідії", "мідій", "кальмар", "краб", "восьмин", "устриц"] },
  // The light stem of "яйце" ("яйц") is too short to be safe in general, so eggs get their own group.
  { keys: ["яйц", "яєц", "яєчн"], stems: ["яйц", "яєць", "яєчн"] },
  {
    // Not the bare "курк"/"курку" (куркума) or "куряч" (яйця курячі).
    keys: ["курк", "курят", "курин", "курч"],
    stems: [
      "курка", "курки", "куркою", "курці", "курятин", "курин", "курчат", "курячий", "куряча",
      ...chickenCutStems("куряче", CHICKEN_NEUTER_CUTS), ...chickenCutStems("курячі", CHICKEN_PLURAL_CUTS),
    ],
  },
  {
    keys: ["м'яс", "мяс"],
    stems: ["м'яс", "мяс", "курк", "куряч", "курин", "свинин", "свиняч", "ялович", "телят", "індич", "індик", "баранин", "кролик", "фарш", "бекон", "ковбас", "сосиск", "шинк"],
  },
];

const INFLECTION_VOWEL = /[аяиіїеєуюо]$/u;

/** Shorter stems start too many other words: "сало" → "сал" would hit "салат", "кава" → "кав" "кавун". */
const MIN_STEM_LENGTH = 4;

/**
 * A light stem of one typed word, so other forms match: "банани" → "банан", "огірок" → "огірк".
 * Phrases, and words whose stem would be shorter than MIN_STEM_LENGTH, stay as typed.
 */
function lightStem(word: string): string | null {
  if (/[\s-]/u.test(word)) return null;
  let stem: string | null = null;
  if (word.endsWith("ок")) stem = `${word.slice(0, -2)}к`;
  else if (INFLECTION_VOWEL.test(word)) stem = word.slice(0, -1);
  return stem !== null && stem.length >= MIN_STEM_LENGTH ? stem : null;
}

export function normalizeExclusions(exclusions: readonly string[]): string[] {
  const expanded = exclusions.map(normalize).filter((value) => value.length > 0).flatMap((excluded) => {
    const group = EXCLUSION_GROUPS.find(({ keys }) => keys.some((key) => excluded.startsWith(key)));
    if (group) return [excluded, ...group.stems];
    const stem = lightStem(excluded);
    return stem ? [excluded, stem] : [excluded];
  });
  return [...new Set(expanded)];
}

/** `exclusions` must already be normalized with normalizeExclusions. */
export function matchesExclusion(name: string, exclusions: readonly string[]): boolean {
  const normalized = normalize(name);
  return exclusions.some((excluded) => normalized.includes(excluded));
}
