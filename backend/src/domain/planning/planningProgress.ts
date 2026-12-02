// Progress of one plan creation, reported while createMealMenu works (shown on the planning screen).
// Stages only move forward: matching products and pricing baskets alternate per candidate dish pair,
// so "basket" starts with the first priced menu and then counts the menus checked.

export type PlanningStage = "dishes" | "products" | "basket";

export interface PlanningProgress {
  stage: PlanningStage;
  /** menus (one dish or a pair) priced so far, including their one cheapening attempt */
  checkedVariants: number;
}

export type PlanningProgressListener = (progress: PlanningProgress) => void;

const ORDER: readonly PlanningStage[] = ["dishes", "products", "basket"];

/** Keeps stages monotonic and never lets a listener error break planning. */
export function progressReporter(listener?: PlanningProgressListener) {
  let stage = -1;
  let checkedVariants = 0;
  const emit = () => {
    const current = ORDER[stage];
    if (!listener || !current) return;
    try {
      listener({ stage: current, checkedVariants });
    } catch {
      // Progress is cosmetic: a closed connection or a broken listener must not fail the plan.
    }
  };
  return {
    reach(next: PlanningStage) {
      const index = ORDER.indexOf(next);
      if (index <= stage) return;
      stage = index;
      emit();
    },
    variantChecked() {
      checkedVariants += 1;
      if (stage < ORDER.indexOf("basket")) stage = ORDER.indexOf("basket");
      emit();
    },
  };
}
