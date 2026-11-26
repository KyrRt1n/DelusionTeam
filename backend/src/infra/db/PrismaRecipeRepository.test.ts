import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import type { Prisma, PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { RECIPES } from "../../domain/planning/recipes.js";
import type { RecipeTemplate } from "../../domain/planning/types.js";
import { createPilotPrisma, pilotDatabaseUrl } from "./pilotDatabase.js";
import { PrismaRecipeRepository } from "./PrismaRecipeRepository.js";

const provenance = { cliVersion: "codex-cli 1.0.0", modelId: "synthetic-test-model", promptVersion: "test-v1" };
const confirmedAt = new Date("2026-11-26T12:00:00.000Z");
const draft = (id: string, title = "Овочі   з рисом"): RecipeTemplate => ({
  id,
  title,
  mealSlot: "lunch",
  requiredAppliances: ["stove"],
  minutes: 20,
  ingredients: [
    { canonicalName: "рис", amountPerServing: 80, unit: "g" },
    { canonicalName: "овочева суміш", amountPerServing: 120, unit: "g" },
  ],
  steps: ["Відваріть рис.", "Прогрійте овочі та змішайте з рисом."],
  containsAllergens: [],
});

describe("pilot database URL", () => {
  it.each(["localhost", "127.0.0.1", "[::1]"])("accepts the local pilot database at %s", (host) => {
    const url = `postgresql://pilot@${host}:5432/cooksi_codex_pilot?schema=public`;
    expect(pilotDatabaseUrl(url)).toBe(url);
  });

  it.each([
    "",
    "postgresql://pilot@localhost/cooksi",
    "postgresql://pilot@db.example.com/cooksi_codex_pilot",
    "postgresql://pilot@localhost/cooksi_codex_pilot?host=db.example.com",
    "postgresql://pilot@localhost/cooksi_codex_pilot?schema=other",
    "postgresql://pilot@localhost/cooksi_codex_pilot?options=-c%20search_path%3Dother",
    "https://localhost/cooksi_codex_pilot",
  ])("rejects URLs outside the pilot database: %s", (url) => {
    expect(() => pilotDatabaseUrl(url)).toThrow("COOKSI_PILOT_DATABASE_URL");
  });
});

describe("pilot Prisma commands", () => {
  it.each(["migrate", "studio"])("rejects the application database before running %s", (command) => {
    const script = fileURLToPath(new URL("./runPilotPrisma.ts", import.meta.url));
    const result = spawnSync(process.execPath, ["--import", "tsx", script, command], {
      encoding: "utf8",
      env: { ...process.env, COOKSI_PILOT_DATABASE_URL: "postgresql://pilot@localhost/cooksi" },
      timeout: 5_000,
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Set COOKSI_PILOT_DATABASE_URL to the local PostgreSQL database cooksi_codex_pilot.");
  });
});

describe("PrismaRecipeRepository", () => {
  it("passes every manual template with its Git provenance and preserves existing rows", async () => {
    const createMany = vi.fn().mockResolvedValue({ count: RECIPES.length });
    const client = { recipe: { createMany } } as unknown as PrismaClient;
    await new PrismaRecipeRepository(client).importManual();

    expect(createMany).toHaveBeenCalledOnce();
    expect(createMany).toHaveBeenCalledWith({
      data: RECIPES.map((recipe) => ({
        id: recipe.id,
        template: recipe,
        source: "manual",
        addedBy: "mykhailopulov",
        sourceCommit: "eb08180d91f616697729aec9dc80abb8b20c24bf",
      })),
      skipDuplicates: true,
    });
  });

  it("uses the same fingerprint for normalized content and provenance across confirmations", async () => {
    const createMany = vi.fn().mockResolvedValue({ count: 1 });
    const count = vi.fn().mockResolvedValue(1);
    const tx = { recipe: { createMany, count } } as unknown as Prisma.TransactionClient;
    const client = { $transaction: (run: (tx: Prisma.TransactionClient) => unknown) => run(tx) } as PrismaClient;
    const repository = new PrismaRecipeRepository(client);
    const original = draft("first");
    const equivalent = draft("retry", "  ОВОЧІ з рисом  ");
    equivalent.ingredients = equivalent.ingredients.reverse().map((ingredient) => ({ ...ingredient, optional: false }));

    await repository.saveCodex([original], provenance, confirmedAt);
    await repository.saveCodex([equivalent], provenance, new Date("2026-11-27T12:00:00.000Z"));
    await repository.saveCodex([equivalent], { ...provenance, modelId: "other-model" }, confirmedAt);

    const [first, retry, other] = createMany.mock.calls.map(([params]) => params.data[0]);
    expect(first).toMatchObject({ id: original.id, template: original, source: "codex", ...provenance, confirmedAt });
    expect(first.fingerprint).toBe(retry.fingerprint);
    expect(first.fingerprint).not.toBe(other.fingerprint);
  });

  it("rejects an error from the database while the whole batch transaction is open", async () => {
    const failure = new Error("database error after insert");
    const createMany = vi.fn().mockResolvedValue({ count: 2 });
    const count = vi.fn().mockRejectedValue(failure);
    const tx = { recipe: { createMany, count } } as unknown as Prisma.TransactionClient;
    const $transaction = vi.fn((run: (tx: Prisma.TransactionClient) => unknown) => run(tx));
    const client = { $transaction } as unknown as PrismaClient;

    await expect(new PrismaRecipeRepository(client).saveCodex([draft("a"), draft("b", "Інша назва")], provenance, confirmedAt))
      .rejects.toBe(failure);
    expect($transaction).toHaveBeenCalledOnce();
    expect(createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ id: "a" }), expect.objectContaining({ id: "b" })],
      skipDuplicates: true,
    });
    expect(count).toHaveBeenCalledOnce();
  });
});

describe.runIf(Boolean(process.env.COOKSI_PILOT_DATABASE_URL))("PostgreSQL recipe library", () => {
  let prisma: PrismaClient;
  let repository: PrismaRecipeRepository;

  beforeAll(() => {
    prisma = createPilotPrisma();
    repository = new PrismaRecipeRepository(prisma);
  });
  afterAll(() => prisma?.$disconnect());

  it("imports each template exactly once with its id, current content and known provenance", async () => {
    await repository.importManual();
    const before = await prisma.recipe.findMany({ where: { source: "manual" }, orderBy: { id: "asc" } });
    await expect(repository.importManual()).resolves.toEqual({ count: 0 });
    const after = await prisma.recipe.findMany({ where: { source: "manual" }, orderBy: { id: "asc" } });

    expect(after).toEqual(before);
    expect(after.filter((row) => RECIPES.some((recipe) => recipe.id === row.id))).toHaveLength(RECIPES.length);
    for (const recipe of RECIPES) {
      const row = after.find((row) => row.id === recipe.id);
      expect(row?.template).toEqual(recipe);
      expect(row).toMatchObject({
        addedBy: "mykhailopulov",
        sourceCommit: "eb08180d91f616697729aec9dc80abb8b20c24bf",
        author: null,
        cliVersion: null,
        modelId: null,
        promptVersion: null,
        confirmedAt: null,
      });
    }
  });

  it("deduplicates a confirmation retry and retains the first confirmation's data", async () => {
    const ids: [string, string] = [randomUUID(), randomUUID()];
    const title = `Тест повтору ${ids[0]}`;
    try {
      await expect(repository.saveCodex([draft(ids[0], title)], provenance, confirmedAt)).resolves.toEqual({ count: 1 });
      await expect(repository.saveCodex([draft(ids[1], ` ${title.toUpperCase()} `)], provenance, new Date())).resolves.toEqual({ count: 0 });
      const rows = await prisma.recipe.findMany({ where: { id: { in: ids } } });
      expect(rows).toHaveLength(1);
      expect(rows[0]?.template).toEqual(draft(ids[0], title));
      expect(rows[0]).toMatchObject({ id: ids[0], source: "codex", ...provenance, confirmedAt });
    } finally {
      await prisma.recipe.deleteMany({ where: { id: { in: ids } } });
    }
  });

  it("rolls back the whole batch when the database reports a conflicting recipe ID", async () => {
    const existingId = randomUUID();
    const selectedId = randomUUID();
    try {
      await repository.saveCodex([draft(existingId, `Тест наявного запису ${existingId}`)], provenance, confirmedAt);
      await expect(repository.saveCodex([
        draft(selectedId, `Тест відкату ${selectedId}`),
        draft(existingId, `Тест конфлікту ${existingId}`),
      ], provenance, confirmedAt)).rejects.toThrow("already in use");

      expect(await prisma.recipe.findUnique({ where: { id: selectedId } })).toBeNull();
      expect(await prisma.recipe.findUnique({ where: { id: existingId } })).toMatchObject({
        template: { title: `Тест наявного запису ${existingId}` },
      });
    } finally {
      await prisma.recipe.deleteMany({ where: { id: { in: [existingId, selectedId] } } });
    }
  });
});
