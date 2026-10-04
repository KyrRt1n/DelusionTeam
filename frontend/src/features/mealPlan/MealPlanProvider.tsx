import { createContext, useCallback, useContext, useReducer, useState, type ReactNode } from "react";

import { alternatives, stores, turkeyAlternative } from "./demoData.js";
import type { Alternative, DemoProduct, MealPlanForm } from "./types.js";
import { initialReplacementState, replacementReducer } from "./replacementState.js";
import { createPlanningDraft, reachPlanningStep, updatePlanningDraft, type PlanningStep } from "./planningDraft.js";

type MealPlanContextValue = {
  form: MealPlanForm;
  reachedStep: PlanningStep;
  markPlanningStepReached: (step: PlanningStep) => void;
  startNewPlan: () => void;
  updateForm: <Key extends keyof MealPlanForm>(key: Key, value: MealPlanForm[Key]) => void;
  toggleAppliance: (appliance: string) => void;
  selectedStore: (typeof stores)[MealPlanForm["storeId"]];
  replacementApplied: boolean;
  selectedAlternative: Alternative;
  selectedAlternativeId: Alternative["id"];
  setSelectedAlternativeId: (id: Alternative["id"]) => void;
  applyReplacement: () => void;
  products: DemoProduct[];
  total: number;
  remaining: number;
  confirmedCartId: DemoCartId | null;
  setCartConfirmed: (cartId: DemoCartId, confirmed: boolean) => void;
  showPartial: boolean;
  setShowPartial: (showPartial: boolean) => void;
};

export type DemoCartId = "chicken" | "omelette";

const MealPlanContext = createContext<MealPlanContextValue | null>(null);

export function MealPlanProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState(createPlanningDraft);
  const { form, reachedStep } = draft;
  const [replacement, dispatchReplacement] = useReducer(replacementReducer, initialReplacementState);
  const selectedAlternativeId = replacement.selectedId;
  const replacementApplied = replacement.appliedId !== null;
  const [confirmedCartId, setConfirmedCartId] = useState<DemoCartId | null>(null);
  const [showPartial, setShowPartial] = useState(false);

  const markPlanningStepReached = useCallback((step: PlanningStep) => {
    setDraft((current) => reachPlanningStep(current, step));
  }, []);

  const startNewPlan = useCallback(() => {
    setDraft(createPlanningDraft());
    dispatchReplacement({ type: "reset" });
    setConfirmedCartId(null);
    setShowPartial(false);
  }, []);

  const updateForm = <Key extends keyof MealPlanForm>(key: Key, value: MealPlanForm[Key]) => {
    setDraft((current) => updatePlanningDraft(current, key, value));
    setConfirmedCartId(null);
  };

  const setSelectedAlternativeId = (id: Alternative["id"]) => {
    dispatchReplacement({ type: "select", id });
    setConfirmedCartId(null);
  };

  const applyReplacement = () => {
    dispatchReplacement({ type: "apply" });
    setConfirmedCartId(null);
  };

  const toggleAppliance = (appliance: string) => {
    updateForm(
      "appliances",
      form.appliances.includes(appliance)
        ? form.appliances.filter((item) => item !== appliance)
        : [...form.appliances, appliance],
    );
  };

  const selectedAlternative = alternatives.find((item) => item.id === selectedAlternativeId) ?? turkeyAlternative;
  const appliedAlternative = alternatives.find((item) => item.id === replacement.appliedId);
  const proteinName = appliedAlternative?.name ?? "Філе куряче охолоджене";
  const proteinPrice = appliedAlternative?.price ?? 119.5;
  const total = proteinPrice + 42 + 54.9;
  const remaining = form.budget - total;
  const products: DemoProduct[] = [
    {
      icon: "poultry",
      name: proteinName,
      meta: appliedAlternative?.pack ?? "500 г · потрібно 400 г · залишок 100 г",
      price: proteinPrice,
    },
    { icon: "grain", name: "Крупа гречана", meta: "800 г · потрібно 160 г · залишок 640 г", price: 42 },
    { icon: "vegetables", name: "Суміш овочева заморожена", meta: "400 г · потрібно 300 г · залишок 100 г", price: 54.9 },
    { icon: "oil", name: "Олія оливкова", meta: "25 мл із домашніх запасів", price: 0 },
  ];

  return (
    <MealPlanContext.Provider
      value={{
        form,
        reachedStep,
        markPlanningStepReached,
        startNewPlan,
        updateForm,
        toggleAppliance,
        selectedStore: stores[form.storeId],
        replacementApplied,
        selectedAlternative,
        selectedAlternativeId,
        setSelectedAlternativeId,
        applyReplacement,
        products,
        total,
        remaining,
        confirmedCartId,
        setCartConfirmed: (cartId, confirmed) => setConfirmedCartId(confirmed ? cartId : null),
        showPartial,
        setShowPartial,
      }}
    >
      {children}
    </MealPlanContext.Provider>
  );
}

export function useMealPlan() {
  const value = useContext(MealPlanContext);
  if (!value) throw new Error("useMealPlan must be used inside MealPlanProvider");
  return value;
}
