// User exclusions ("Гриби", "стегн"): case-insensitive substring match, shared by the planner (recipe
// titles and ingredients) and the cheapening step (replacement product names).
// A general word also excludes its kinds: "Гриби" must exclude "печериці", or a buckwheat-with-champignons
// dish slips through. Product names are data; this only widens what the user asked to exclude.

const normalize = (value: string): string => value.trim().toLocaleLowerCase("uk").replace(/[’ʼ`]/g, "'");

/** An exclusion starting with `key` also excludes these stems (lower case, apostrophe as "'"). */
const EXCLUSION_GROUPS: ReadonlyArray<{ keys: readonly string[]; stems: readonly string[] }> = [
  { keys: ["гриб"], stems: ["гриб", "печериц", "шампіньйон", "глив", "опеньк", "опеньок", "лисичк", "маслюк"] },
  { keys: ["риб"], stems: ["риб", "хек", "тунець", "тунц", "лосос", "сьомг", "форел", "скумбрі", "оселед", "минта", "тріск", "сардин", "шпрот", "короп", "судак"] },
  { keys: ["морепродукт"], stems: ["морепродукт", "кревет", "мідії", "мідій", "кальмар", "краб", "восьмин", "устриц"] },
  {
    keys: ["м'яс", "мяс"],
    stems: ["м'яс", "мяс", "курк", "куряч", "курин", "свинин", "свиняч", "ялович", "телят", "індич", "індик", "баранин", "кролик", "фарш", "бекон", "ковбас", "сосиск", "шинк"],
  },
];

export function normalizeExclusions(exclusions: readonly string[]): string[] {
  const expanded = exclusions.map(normalize).filter((value) => value.length > 0).flatMap((excluded) => {
    const group = EXCLUSION_GROUPS.find(({ keys }) => keys.some((key) => excluded.startsWith(key)));
    return group ? [excluded, ...group.stems] : [excluded];
  });
  return [...new Set(expanded)];
}

/** `exclusions` must already be normalized with normalizeExclusions. */
export function matchesExclusion(name: string, exclusions: readonly string[]): boolean {
  const normalized = normalize(name);
  return exclusions.some((excluded) => normalized.includes(excluded));
}
