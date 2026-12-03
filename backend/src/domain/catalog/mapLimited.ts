/** Catalog calls in flight at the same time: keeps a real store's rate limit out of reach. */
export const CATALOG_CONCURRENCY = 3;

/** Runs `run` over `items` with at most `limit` calls at once; results keep the input order. */
export async function mapLimited<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
