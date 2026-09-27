import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it, vi } from "vitest";

import DishCard from "../mealPlan/DishCard.js";
import { Button, ButtonLink } from "./Button.js";
import ConfirmationModal from "./ConfirmationModal.js";
import { InputField } from "./InputField.js";

const render = (node: React.ReactNode) => renderToStaticMarkup(<StaticRouter location="/">{node}</StaticRouter>);

describe("shared UI components", () => {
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
    expect(html).toContain('role="alert"');
  });

  it("renders a reusable dish card with its destination", () => {
    const html = render(<DishCard badge="Рекомендуємо" photoClassName="meal-photo-demo" title="Тестова страва" meta="20 хв" calories="≈ 500" protein="30 г" price="200 грн" remaining="50 грн" to="/dish" />);

    expect(html).toContain("Тестова страва");
    expect(html).toContain('href="/dish"');
    expect(html).toContain("50 грн залишиться");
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
});
