// Developer tool, not part of the server: prints recipe drafts for hand curation (ADR 0010).
// Usage: npm run recipes:import --workspace=backend -- <recipe-url> [<recipe-url> ...]
// Only pages of trusted recipe sites are fetched; the output goes to stdout and is never committed as-is.

import { buildRecipeDraft, TRUSTED_RECIPE_HOSTS } from "./jsonLdRecipe.js";

function trustedUrl(value: string): URL {
  const url = new URL(value);
  const host = url.hostname.replace(/^www\./, "");
  if (url.protocol !== "https:" || !TRUSTED_RECIPE_HOSTS.includes(host)) {
    throw new Error(`Not a trusted recipe site: ${value} (allowed: ${TRUSTED_RECIPE_HOSTS.join(", ")})`);
  }
  return url;
}

async function importOne(value: string): Promise<unknown> {
  const url = trustedUrl(value);
  const response = await fetch(url, { headers: { "User-Agent": "Cooksi recipe importer (student project)" }, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`${url.href}: HTTP ${response.status}`);
  const draft = buildRecipeDraft(await response.text(), url.href);
  if (!draft) throw new Error(`${url.href}: no schema.org Recipe found`);
  return draft;
}

const urls = process.argv.slice(2);
if (urls.length === 0) {
  process.stderr.write("Usage: npm run recipes:import --workspace=backend -- <recipe-url> [...]\n");
  process.exitCode = 1;
} else {
  for (const url of urls) {
    try {
      process.stdout.write(`${JSON.stringify(await importOne(url), null, 2)}\n`);
    } catch (error) {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    }
  }
}
