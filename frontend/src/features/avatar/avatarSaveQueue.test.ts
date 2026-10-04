import { describe, expect, it, vi } from "vitest";
import { createAvatarSaveQueue } from "./avatarSaveQueue.js";

describe("avatar auto-save", () => {
  it("serializes fast choices and persists the final choice after the first request", async () => {
    let release = () => {};
    const save = vi.fn<(id: string) => Promise<void>>()
      .mockImplementationOnce(() => new Promise<void>((resolve) => { release = resolve; }))
      .mockResolvedValue(undefined);
    const changed = vi.fn();
    const queue = createAvatarSaveQueue("avocado", save, changed);
    queue.choose("lemon");
    queue.choose("tomato");
    queue.choose("mushroom");
    expect(save.mock.calls).toEqual([["lemon"]]);
    release();
    await vi.waitFor(() => expect(changed).toHaveBeenLastCalledWith({ selected: "mushroom", saving: false, error: "" }));
    expect(save.mock.calls).toEqual([["lemon"], ["mushroom"]]);
  });

  it("restores the persisted avatar on failure and allows retrying the same choice", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const changed = vi.fn();
    const queue = createAvatarSaveQueue("egg", save, changed);
    queue.choose("toast");
    await vi.waitFor(() => expect(changed).toHaveBeenLastCalledWith({ selected: "egg", saving: false, error: expect.any(String) }));
    queue.choose("toast");
    await vi.waitFor(() => expect(changed).toHaveBeenLastCalledWith({ selected: "toast", saving: false, error: "" }));
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("continues with a newer choice if an earlier request fails", async () => {
    let reject = (_error: Error) => {};
    const save = vi.fn<(id: string) => Promise<void>>()
      .mockImplementationOnce(() => new Promise<void>((_resolve, fail) => { reject = fail; }))
      .mockResolvedValue(undefined);
    const changed = vi.fn();
    const queue = createAvatarSaveQueue("egg", save, changed);
    queue.choose("toast");
    queue.choose("pear");
    reject(new Error("offline"));
    await vi.waitFor(() => expect(changed).toHaveBeenLastCalledWith({ selected: "pear", saving: false, error: "" }));
  });
});
