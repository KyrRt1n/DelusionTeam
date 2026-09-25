import type { ProfileUpdateInput, UserProfile } from "./types.js";

export interface ProfileRepository {
  findByUserId(userId: string): Promise<UserProfile | null>;
  save(profile: UserProfile): Promise<UserProfile>;
}

export class ProfileService {
  constructor(
    private readonly repository: ProfileRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  get(userId: string): Promise<UserProfile | null> {
    return this.repository.findByUserId(userId);
  }

  update(userId: string, input: ProfileUpdateInput): Promise<UserProfile> {
    return this.repository.save({
      ...input,
      userId,
      updatedAt: this.now().toISOString(),
    });
  }
}
