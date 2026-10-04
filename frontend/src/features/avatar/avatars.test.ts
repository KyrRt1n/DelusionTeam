import { afterEach, describe, expect, it, vi } from "vitest";
import { avatars, randomAvatar } from "./avatars.js";

afterEach(() => vi.unstubAllGlobals());

describe("random avatar selection", () => {
  it.each([0, 2 ** 32 - 1])("selects a different, valid avatar at the random boundary %s", (sample) => {
    vi.stubGlobal("crypto", { getRandomValues: (values: Uint32Array) => { values[0] = sample; return values; } });
    for (const avatar of avatars) {
      const next = randomAvatar(avatar.id);
      expect(next).not.toBe(avatar.id);
      expect(avatars.some((candidate) => candidate.id === next)).toBe(true);
    }
  });
});
