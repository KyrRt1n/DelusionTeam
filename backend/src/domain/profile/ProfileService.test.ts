import { describe, expect, it } from "vitest";
import { ProfileService, type ProfileRepository } from "./ProfileService.js";
import type { ProfileUpdateInput, UserProfile } from "./types.js";

class MemoryProfileRepository implements ProfileRepository {
  private profile: UserProfile | null = null;

  findByUserId(userId: string): Promise<UserProfile | null> {
    return Promise.resolve(this.profile?.userId === userId ? this.profile : null);
  }

  save(profile: UserProfile): Promise<UserProfile> {
    this.profile = profile;
    return Promise.resolve(profile);
  }
}

const input: ProfileUpdateInput = {
  sex: "male",
  ageYears: 25,
  heightCm: 180,
  weightKg: 73,
  targetWeightKg: null,
  activityLevel: "moderate",
  goal: "maintain",
  manualOverride: null,
  isDemoProfile: true,
  appliances: ["stove", "microwave"],
  budgetPerDay: 250,
  budgetLevel: "economy",
  servings: 2,
  maxCookingMinutes: 30,
  allergens: ["peanuts"],
  exclusions: [],
  goalFreeText: "more protein",
};

describe("ProfileService", () => {
  it("stores validated profile data with server-controlled identity and timestamp", async () => {
    const repository = new MemoryProfileRepository();
    const service = new ProfileService(
      repository,
      () => new Date("2026-09-23T12:00:00.000Z"),
    );

    const saved = await service.update("3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d", input);

    expect(saved.userId).toBe("3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d");
    expect(saved.updatedAt).toBe("2026-09-23T12:00:00.000Z");
    await expect(service.get(saved.userId)).resolves.toEqual(saved);
  });

  it("returns null when the user has no saved profile", async () => {
    const service = new ProfileService(new MemoryProfileRepository());

    await expect(service.get("3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d")).resolves.toBeNull();
  });
});
