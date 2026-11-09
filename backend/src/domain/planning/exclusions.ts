// User exclusions ("Гриби", "стегн"): case-insensitive substring match, shared by the planner (recipe
// titles and ingredients) and the cheapening step (replacement product names).

const normalize = (value: string): string => value.trim().toLocaleLowerCase("uk");

export function normalizeExclusions(exclusions: readonly string[]): string[] {
  return exclusions.map(normalize).filter((value) => value.length > 0);
}

/** `exclusions` must already be normalized with normalizeExclusions. */
export function matchesExclusion(name: string, exclusions: readonly string[]): boolean {
  const normalized = normalize(name);
  return exclusions.some((excluded) => normalized.includes(excluded));
}
