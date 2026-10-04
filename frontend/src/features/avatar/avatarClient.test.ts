import { describe, expect, it, vi } from "vitest";
import { saveAvatar } from "./avatarClient.js";

describe("account avatar client", () => {
  it("saves only the avatar using the authenticated session", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ avatarId: "lemon" })));
    await expect(saveAvatar("lemon", request)).resolves.toBe("lemon");
    expect(request).toHaveBeenCalledWith("/api/account/avatar", {
      method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ avatarId: "lemon" }),
    });
  });

  it.each([401, 500])("does not report a failed %s save as success", async (status) => {
    await expect(saveAvatar("toast", async () => new Response(null, { status }))).rejects.toThrow("Unable to save");
  });

  it.each([{ avatarId: "invalid" }, {}, null])("rejects an invalid successful response %j", async (result) => {
    await expect(saveAvatar("toast", async () => new Response(JSON.stringify(result)))).rejects.toThrow("Invalid avatar");
  });
});
