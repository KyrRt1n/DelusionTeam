import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AvatarPicker from "./AvatarPicker.js";

describe("profile avatar picker", () => {
  it("shows the account identity and keeps the collection collapsed initially", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const html = renderToStaticMarkup(<AvatarPicker avatarId="mushroom" displayName="Михайло" userId={id} onSave={async () => {}} />);
    expect(html).toContain("Михайло");
    expect(html).toContain(id);
    expect(html).toContain('data-avatar="mushroom"');
    expect(html).not.toContain("Гриб");
    expect(html).toMatch(/aria-label="Змінити іконку профілю" aria-expanded="false"/);
    expect(html).not.toContain('class="avatar-options"');
    expect(html).not.toContain("Зберегти іконку");
    expect(html).toContain("--avatar-tint:#eee7df");
  });
});
