import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BudgetMeter, { budgetUsage } from "./BudgetMeter.js";

describe("budget utilization", () => {
  it("uses actual totals and changes tone at the near-limit threshold", () => {
    expect(budgetUsage(250, 200)).toEqual({ fraction: 0.8, percent: 80, tone: "within" });
    expect(budgetUsage(250, 212.5)?.tone).toBe("near");
    expect(budgetUsage(250, 250)?.tone).toBe("near");
    expect(budgetUsage(250, 300)).toEqual({ fraction: 1, percent: 120, tone: "over" });
  });
  it("keeps an overspent meter bounded while announcing the real amount", () => {
    const html = renderToStaticMarkup(<BudgetMeter budget={150} total={216.4} />);
    expect(html).toContain('role="meter"');
    expect(html).toContain('aria-valuenow="100"');
    expect(html).toContain('aria-valuetext="144% · 216,40 грн із 150,00 грн"');
    expect(html).not.toContain("scaleX(1.44");
  });
  it.each([0, -10, Number.NaN, Number.POSITIVE_INFINITY])("omits utilization for an invalid budget %s", (budget) => {
    expect(renderToStaticMarkup(<BudgetMeter budget={budget} total={216.4} />)).toBe("");
  });
  it("supports a valid zero spend and omits invalid totals", () => {
    expect(budgetUsage(250, 0)?.fraction).toBe(0);
    expect(budgetUsage(250, Number.NaN)).toBeNull();
    expect(budgetUsage(250, -1)).toBeNull();
  });
});
