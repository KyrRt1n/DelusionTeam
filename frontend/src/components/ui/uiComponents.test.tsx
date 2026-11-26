import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it, vi } from "vitest";

import DishCard from "../mealPlan/DishCard.js";
import { Button, ButtonLink } from "./Button.js";
import { AppIcon } from "./AppIcon.js";
import { ChevronDownIcon } from "./ChevronDownIcon.js";
import ConfirmationModal from "./ConfirmationModal.js";
import { displayNumberInputValue, InputField, normalizeNumberInputText, parseNumberInputValue } from "./InputField.js";
import AnimatedSelect from "./AnimatedSelect.js";
import MotionChoices from "./MotionChoices.js";
import DishPhoto from "../mealPlan/DishPhoto.js";
import MobileDishActions from "../mealPlan/MobileDishActions.js";
import SuccessToast from "./SuccessToast.js";

const render = (node: React.ReactNode) => renderToStaticMarkup(<StaticRouter location="/">{node}</StaticRouter>);

describe("shared UI components", () => {
  it("keeps semantic action icons decorative and outside keyboard navigation", () => {
    const html = render(<Button aria-label="Відкрити кошик"><AppIcon name="cart" /> Кошик</Button>);
    const svg = html.match(/<svg\b[^>]*>/)?.[0];
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).toContain('focusable="false"');
    expect(svg).toContain('stroke="currentColor"');
    expect(svg).not.toContain('tabindex=');
    expect(html).toContain('aria-label="Відкрити кошик"');
    expect(html).toContain('> Кошик</button>');
  });

  it("applies the same action variants to buttons and links", () => {
    const html = render(<><Button variant="secondary" fullWidth>Назад</Button><ButtonLink variant="danger" to="/delete">Видалити</ButtonLink></>);

    expect(html).toContain('class="secondary-button full-button"');
    expect(html).toContain('class="danger-button"');
    expect(html).toContain('href="/delete"');
  });

  it("connects field errors and help text to the input", () => {
    const html = render(<InputField id="budget" label="Бюджет" error="Вкажіть бюджет" help="Сума у гривнях" />);

    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="budget-error budget-help"');
    expect(html).toContain('aria-labelledby="budget-label"');
    expect(html).toContain('<span id="budget-label">Бюджет</span>');
    expect(html).toContain('role="alert"');
  });

  it("preserves explicitly supplied field names", () => {
    const html = render(<InputField id="budget" label="Бюджет" aria-label="Бюджет на день" error="Вкажіть бюджет" />);
    expect(html).toContain('aria-label="Бюджет на день"');
    expect(html).not.toContain('aria-labelledby=');
  });

  it("keeps a cleared numeric field empty instead of restoring zero", () => {
    expect(Number.isNaN(parseNumberInputValue(""))).toBe(true);
    expect(parseNumberInputValue("078")).toBe(78);
    expect(normalizeNumberInputText("078")).toBe("78");
    expect(normalizeNumberInputText("0")).toBe("0");
    expect(displayNumberInputValue(Number.NaN)).toBe("");
  });

  it("renders the profile-menu chevron as a centered vector icon", () => {
    const html = render(<ChevronDownIcon />);

    expect(html).toContain('class="chevron-down-icon"');
    expect(html).toContain('viewBox="0 0 12 8"');
    expect(html).toContain('aria-hidden="true"');
  });

  it("renders a reusable dish card with its destination", () => {
    const html = render(<DishCard badge="Рекомендуємо" photoClassName="meal-photo-demo" title="Тестова страва" meta="20 хв" calories="≈ 500" protein="30 г" price="200 грн" remaining="50 грн" to="/dish" />);

    expect(html).toContain("Тестова страва");
    expect(html).toContain('href="/dish"');
    expect(html).toContain("50 грн залишиться");
  });

  it("keeps photo metadata readable and decorative optics out of the accessible content", () => {
    const html = render(<DishPhoto dish="chicken" src="/dish.webp" alt="Страва" className="dish-hero-image" badges={["25 хв", "Плита", "2 порції"]} />);
    expect(html).toContain('alt="Страва"');
    expect(html).toContain("25 хв");
    expect(html).toContain("2 порції");
    expect(html.match(/class="glass-lens" aria-hidden="true"/g)).toHaveLength(3);
    const filters = Array.from(html.matchAll(/<filter[^>]*id="([^"]+)"/g), (match) => match[1]);
    expect(new Set(filters).size).toBe(3);
  });

  it("uses the actual dish total and cart destination in mobile actions", () => {
    const html = render(<MobileDishActions total={198.7} servings={2} to="/plan/cart?dish=omelette" />);
    expect(html).toContain('aria-label="Дії зі стравою"');
    expect(html).toContain("198,70 грн");
    expect(html).toContain('href="/plan/cart?dish=omelette"');
    expect(html).toContain("До списку");
  });

  it("announces success politely and provides an accessible close action", () => {
    const html = render(<SuccessToast open message="Заміна застосована" onDismiss={vi.fn()} />);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-label="Закрити сповіщення"');
    expect(html).toContain("Заміна застосована");
    expect(render(<SuccessToast open={false} message="Приховано" onDismiss={vi.fn()} />)).toBe("");
  });

  it("renders one confirmation dialog contract", () => {
    const html = render(<ConfirmationModal titleId="dialog-title" icon="!" title="Підтвердити дію?" description="Опис дії" confirmLabel="Підтвердити" onCancel={vi.fn()} onConfirm={vi.fn()} />);

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="dialog-title"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain("Підтвердити дію?");
    expect(html).toContain("Скасувати");
  });

  it("omits closed dialogs from the accessible interface", () => {
    expect(render(<ConfirmationModal open={false} titleId="hidden-dialog" icon="!" title="Прихований" description="Опис" confirmLabel="Гаразд" onCancel={vi.fn()} onConfirm={vi.fn()} />)).toBe("");
  });

  it("keeps moving highlights decorative and selection semantics on controls", () => {
    const html = render(<MotionChoices value="quick" className="plans-filters"><button type="button" aria-pressed className="is-selected">Швидкі</button></MotionChoices>);
    expect(html).toContain('class="motion-highlight" aria-hidden="true"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).not.toContain('value="quick"');
  });

  it("names the animated sorting control and displays the current value", () => {
    const html = render(<AnimatedSelect label="Сортування" value="price" options={[{ value: "newest", label: "Нові" }, { value: "price", label: "За ціною" }]} onChange={vi.fn()} />);
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-label="Сортування"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("За ціною");
    expect(html).not.toContain('role="listbox"');
  });
});
