import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import BudgetSummary from "./BudgetSummary.js";

describe("BudgetSummary", () => {
  it("shows the selected budget and an explicit shortfall without a negative remainder", () => {
    const html = renderToStaticMarkup(<BudgetSummary budget={150} total={216.4} />);
    expect(html).toContain("150,00 грн");
    expect(html).toContain("Не вистачає");
    expect(html).toContain("66,40 грн");
    expect(html).not.toContain("-66,40");
    expect(html).not.toContain("250,00");
  });

  it.each([[300, "83,60 грн"], [216.4, "0,00 грн"]])("shows a nonnegative remainder for budget %s", (budget, remaining) => {
    const html = renderToStaticMarkup(<BudgetSummary budget={budget} total={216.4} />);
    expect(html).toContain("Залишок");
    expect(html).toContain(remaining);
    expect(html).not.toContain("Не вистачає");
  });
});
