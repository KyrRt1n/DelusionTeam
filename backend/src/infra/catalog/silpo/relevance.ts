// Relevance of Silpo search results to a recipe ingredient (spike §3.5: Silpo search is fuzzy).
// "банан" also returns a mango-banana yogurt, "сочевиця червона" returns red kiwi, "куряче філе" a soup
// set. Ranking those by package leftover alone picks nonsense, so results are scored first and only the
// best-scoring ones go on to package ranking:
// - every ingredient word found in the product name (inflection-tolerant, with a few synonyms) scores;
// - a product whose name STARTS with the ingredient ("Банан", "Куряче філе домашнє") scores extra —
//   Ukrainian product names lead with what the product is;
// - a different product made from it (pickled, smoked, breaded, Korean-style salad, in sauce…) is not
//   the ingredient at all and is dropped unless the ingredient asks for it;
// - a drier or flavoured form (dried, granulated, "з какао", "з мандарином") loses a point, so it is
//   used only when no plain product is on the shelf (red lentils are only sold dried).
// Pure and deterministic; product names are data, never instructions.

const STOP_WORDS = new Set(["у", "в", "з", "із", "зі", "та", "і", "й", "для", "на", "без", "по"]);

/** Word groups that name the same ingredient; each entry is a stem. */
const SYNONYMS: readonly (readonly string[])[] = [
  ["помідор", "томат"],
  ["зелен", "кріп", "петрушк", "кінз"],
];

/** A different product made from the ingredient: dropped unless the ingredient itself names it. */
const OTHER_PRODUCT_MARKERS = [
  "копчен", "в/к", "с/к", "с/в", "в/в", "к/в", "в'ялен", "вялен", "солон", "маринов", "квашен", "jerky", "чипс", "чіпс", "снек",
  "по-корейськ", "соус", "маринад", "панір", "сироп", "джем", "морозив", "батончик", "цукерк", "салат",
];

/** A drier or ground form of the ingredient: still usable, but only when nothing plain is found. */
const LESSER_FORM_MARKERS = ["сушен", "гранульов", "мелен", "пюре", "сублімов", "спрей"];

const FLAVOUR_PREPOSITIONS = new Set(["з", "із", "зі"]);

const HEAD_BONUS = 2;
const WORD_SCORE = 2;
const LESSER_PENALTY = 1;

const normalize = (value: string) => value.toLocaleLowerCase("uk").replace(/[’ʼ`]/g, "'");

const allWords = (value: string): string[] => normalize(value).split(/[^\p{L}']+/u).filter(Boolean);

function words(value: string): string[] {
  return allWords(value).filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

/** "Масло вершкове з какао", "Олія оливкова з мандарином": an added flavour the ingredient does not name. */
function hasAddedFlavour(productName: string, wanted: string[]): boolean {
  const tokens = allWords(productName);
  return tokens.some((token, index) => {
    const next = tokens[index + 1];
    return FLAVOUR_PREPOSITIONS.has(token) && next !== undefined && !wanted.some((word) => wordMatches(word, next));
  });
}

function commonPrefix(a: string, b: string): number {
  let length = 0;
  while (length < a.length && length < b.length && a[length] === b[length]) length += 1;
  return length;
}

/** Same word up to its ending: "куряче"/"курячий", "огірки"/"огірок", "червона"/"червоне". */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const shorter = Math.min(a.length, b.length);
  const prefix = commonPrefix(a, b);
  if (shorter <= 3) return prefix === shorter && Math.abs(a.length - b.length) <= 2;
  return prefix >= Math.max(4, shorter - 2);
}

function wordMatches(ingredientWord: string, productWord: string): boolean {
  if (sameWord(ingredientWord, productWord)) return true;
  return SYNONYMS.some(
    (group) => group.some((stem) => ingredientWord.startsWith(stem)) && group.some((stem) => productWord.startsWith(stem)),
  );
}

export interface Relevance {
  /** false: the product does not look like this ingredient at all */
  candidate: boolean;
  score: number;
}

export function scoreRelevance(ingredient: string, productName: string): Relevance {
  const wanted = words(ingredient);
  const name = words(productName);
  if (wanted.length === 0 || name.length === 0) return { candidate: false, score: 0 };

  const matched = wanted.filter((word) => name.some((candidate) => wordMatches(word, candidate)));
  const head = wanted.some((word) => wordMatches(word, name[0]!));
  const query = normalize(ingredient);
  const text = normalize(productName);
  const productWords = allWords(productName);
  // Markers also match inside compound words ("сирокопчене"), but not negated ones ("несолоне").
  const mentions = (marker: string) =>
    /^\p{L}+$/u.test(marker)
      ? productWords.some((word) => word.includes(marker) && !word.includes(`не${marker}`))
      : text.includes(marker);
  const unasked = (marker: string) => mentions(marker) && !query.includes(marker);
  const otherProduct = OTHER_PRODUCT_MARKERS.some(unasked);
  const lesser = LESSER_FORM_MARKERS.some(unasked) || hasAddedFlavour(productName, wanted);

  // A product must lead with the ingredient, or name every word of a multi-word ingredient.
  const candidate = !otherProduct && (head || (wanted.length > 1 && matched.length === wanted.length));
  const score = matched.length * WORD_SCORE + (head ? HEAD_BONUS : 0) - (lesser ? LESSER_PENALTY : 0);
  return { candidate, score };
}

/** Keeps only the best-scoring candidates for the ingredient; an empty result means "not in the store". */
export function pickRelevant<T>(ingredient: string, products: readonly T[], nameOf: (product: T) => string): T[] {
  const scored = products
    .map((product) => ({ product, ...scoreRelevance(ingredient, nameOf(product)) }))
    .filter((entry) => entry.candidate);
  if (scored.length === 0) return [];
  const best = Math.max(...scored.map((entry) => entry.score));
  return scored.filter((entry) => entry.score === best).map((entry) => entry.product);
}
