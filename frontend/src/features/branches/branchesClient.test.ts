import { describe, expect, it, vi } from "vitest";

import { BranchesHttpError, describeBranch, isBranch, listBranches } from "./branchesClient.js";

const branch = { branchId: "vasylkivska", displayName: "Сільпо, вул. Велика Васильківська", cityOrDistrict: "Голосіївський район", deliveryTypes: ["pickup", "courier"] };
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

describe("branchesClient", () => {
  it("loads all branches without a query and reads the demo-catalog headers", async () => {
    const request = vi.fn().mockResolvedValue(reply([branch], 200, { "x-catalog-provider": "mock", "x-catalog-demo": "true" }));
    expect(await listBranches("  ", request)).toEqual({ branches: [branch], provider: "mock", isDemoData: true });
    expect(request).toHaveBeenCalledWith("/api/branches", { credentials: "include" });
  });

  it("sends the trimmed search text as an encoded query param capped at 100 characters", async () => {
    const request = vi.fn().mockImplementation(async () => reply([], 200, { "x-catalog-provider": "silpo", "x-catalog-demo": "false" }));
    expect(await listBranches(" Печерський р-н ", request)).toEqual({ branches: [], provider: "silpo", isDemoData: false });
    expect(request).toHaveBeenCalledWith(`/api/branches?query=${encodeURIComponent("Печерський р-н")}`, { credentials: "include" });
    await listBranches("x".repeat(150), request);
    expect(request.mock.calls[1]?.[0]).toBe(`/api/branches?query=${"x".repeat(100)}`);
  });

  it("treats a missing demo header as demo data rather than claiming real prices", async () => {
    expect((await listBranches("", vi.fn().mockResolvedValue(reply([branch])))).isDemoData).toBe(true);
  });

  it("rejects malformed branches and surfaces HTTP errors with their code", async () => {
    expect(isBranch({ ...branch, deliveryTypes: ["teleport"] })).toBe(false);
    await expect(listBranches("", vi.fn().mockResolvedValue(reply([{ branchId: "" }])))).rejects.toThrow("Invalid branches response");
    await expect(listBranches("", vi.fn().mockResolvedValue(reply({ error: { code: "PROVIDER_UNAVAILABLE", message: "x" } }, 424))))
      .rejects.toEqual(new BranchesHttpError(424, "PROVIDER_UNAVAILABLE"));
  });

  it("describes a branch by district and delivery options", () => {
    expect(describeBranch({ ...branch, deliveryTypes: ["pickup", "courier"] })).toBe("Голосіївський район · Самовивіз, Кур'єр");
    expect(describeBranch({ ...branch, cityOrDistrict: "", deliveryTypes: [] })).toBe("");
  });
});
