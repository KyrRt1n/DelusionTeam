import { PrismaClient } from "@prisma/client";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const REQUIRED_PATH = "/cooksi_codex_pilot";
const INVALID_URL = "Set COOKSI_PILOT_DATABASE_URL to the local PostgreSQL database cooksi_codex_pilot.";

export function pilotDatabaseUrl(value = process.env.COOKSI_PILOT_DATABASE_URL): string {
  let url: URL;
  try {
    url = new URL(value ?? "");
  } catch {
    throw new Error(INVALID_URL);
  }

  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !LOOPBACK_HOSTS.has(url.hostname) ||
    url.pathname !== REQUIRED_PATH ||
    url.hash ||
    // Disallow alternate hosts, schemas and libpq options in the connection string.
    (url.search !== "" && url.search !== "?schema=public")
  ) {
    throw new Error(INVALID_URL);
  }

  return url.href;
}

export function createPilotPrisma(value?: string): PrismaClient {
  return new PrismaClient({ datasourceUrl: pilotDatabaseUrl(value) });
}
