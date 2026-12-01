import { describe, expect, it, vi } from "vitest";
import { AuditService, REDACTED, type AuditLogEntry } from "./AuditService.js";

describe("AuditService", () => {
  it("emits structured entries with timestamp, event, and safe technical metadata", () => {
    const entries: AuditLogEntry[] = [];
    const audit = new AuditService((entry) => entries.push(entry));

    const returned = audit.log("meal_plan.created", {
      planId: "plan-123",
      outcome: "accepted",
      latencyMs: 420,
      provider: "mock",
      modelId: "gpt-6.1-terra",
      promptVersion: "cooksi-recipes-v2",
    });

    expect(entries).toHaveLength(1);
    expect(entries[0]).toEqual(returned);
    expect(Date.parse(returned.timestamp)).not.toBeNaN();
    expect(returned.event).toBe("meal_plan.created");
    expect(returned.metadata).toEqual({
      planId: "plan-123",
      outcome: "accepted",
      latencyMs: 420,
      provider: "mock",
      modelId: "gpt-6.1-terra",
      promptVersion: "cooksi-recipes-v2",
    });
  });

  it("redacts sensitive keys at top level and inside nested objects/arrays without mutating input", () => {
    const writer = vi.fn();
    const audit = new AuditService(writer);
    const input = {
      planId: "plan-1",
      accessToken: "secret-oauth-token",
      refreshToken: "secret-refresh",
      llmApiKey: "sk-1234567890",
      exactAddress: "вул. Хрещатик, 1, кв. 10",
      nested: {
        userEmail: "user@example.com",
        phoneNumber: "+380501234567",
        authorization: "Bearer abc.def.ghi",
        safeCount: 2,
      },
      items: [{ street: "Main St", branchId: "vasylkivska" }],
    };

    const entry = audit.log("auth.checked", input);

    expect(entry.metadata).toEqual({
      planId: "plan-1",
      accessToken: REDACTED,
      refreshToken: REDACTED,
      llmApiKey: REDACTED,
      exactAddress: REDACTED,
      nested: {
        userEmail: REDACTED,
        phoneNumber: REDACTED,
        authorization: REDACTED,
        safeCount: 2,
      },
      items: [{ street: REDACTED, branchId: "vasylkivska" }],
    });
    expect(input.accessToken).toBe("secret-oauth-token");
    expect(input.nested.userEmail).toBe("user@example.com");
    expect(writer).toHaveBeenCalledWith(entry);
  });

  it("redacts inline tokens, JWTs, emails, and phone numbers in string values", () => {
    const entries: AuditLogEntry[] = [];
    const audit = new AuditService((entry) => entries.push(entry));

    const entry = audit.log("upstream.error", {
      message: "Failed with Bearer mySecretToken123 for user@example.com (+380 67 123 45 67)",
      jwt: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U",
      githubPat: "ghp_abcdefghijklmnopqrstuvwxyz1234",
    });

    expect(entry.metadata.message).toBe(`Failed with ${REDACTED} for ${REDACTED} (${REDACTED})`);
    expect(entry.metadata.jwt).toBe(REDACTED);
    expect(entry.metadata.githubPat).toBe(REDACTED);
  });

  it("keeps UUIDs whose segments happen to be all digits", () => {
    const entries: AuditLogEntry[] = [];
    const audit = new AuditService((entry) => entries.push(entry));
    const planId = "6c99bafd-4468-4518-bc64-b5ed1ac444b0";
    const entry = audit.log("meal_plan_created", { planId, note: `plan ${planId} saved, call +380 67 123 45 67` });
    expect(entry.metadata.planId).toBe(planId);
    expect(entry.metadata.note).toBe(`plan ${planId} saved, call ${REDACTED}`);
  });
});
