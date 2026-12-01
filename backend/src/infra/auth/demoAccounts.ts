// Local demo accounts (Code Freeze reproducibility): created by `npm run db:seed`, signed in with
// POST /api/auth/demo only when DEMO_LOGIN=true outside production. They have no GitHub identity.

export const DEMO_ACCOUNT_KEYS = ["student", "athlete"] as const;
export type DemoAccountKey = (typeof DEMO_ACCOUNT_KEYS)[number];

export const DEMO_ACCOUNTS: Readonly<Record<DemoAccountKey, { id: string; displayName: string }>> = {
  student: { id: "00000000-0000-4000-8000-00000000d001", displayName: "Демо-студент" },
  athlete: { id: "00000000-0000-4000-8000-00000000d002", displayName: "Демо-спортсмен" },
};

/** Demo sign-in is a local convenience: never on in production, whatever the flag says. */
export function demoLoginEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env["DEMO_LOGIN"] === "true" && env["NODE_ENV"] !== "production";
}
