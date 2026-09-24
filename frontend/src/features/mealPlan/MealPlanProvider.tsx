import { createContext, useContext, useState, type ReactNode } from "react";

import { alternatives, initialMealPlanForm, stores, turkeyAlternative } from "./demoData.js";
import type { Alternative, DemoProduct, MealPlanForm } from "./types.js";

type MealPlanContextValue = {
  form: MealPlanForm;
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
  const [form, setForm] = useState<MealPlanForm>(initialMealPlanForm);
  const [replacementApplied, setReplacementApplied] = useState(false);
  const [selectedAlternativeId, setSelectedAlternativeIdState] = useState<Alternative["id"]>("turkey");
  const [confirmedCartId, setConfirmedCartId] = useState<DemoCartId | null>(null);
  const [showPartial, setShowPartial] = useState(false);

  const updateForm = <Key extends keyof MealPlanForm>(key: Key, value: MealPlanForm[Key]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setConfirmedCartId(null);
  };

  const setSelectedAlternativeId = (id: Alternative["id"]) => {
    setSelectedAlternativeIdState(id);
    setConfirmedCartId(null);
  };

  const applyReplacement = () => {
    setReplacementApplied(true);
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
  const proteinName = replacementApplied ? selectedAlternative.name : "Філе куряче охолоджене";
  const proteinPrice = replacementApplied ? selectedAlternative.price : 119.5;
  const total = proteinPrice + 42 + 54.9;
  const remaining = form.budget - total;
  const products: DemoProduct[] = [
    {
      icon: "▤",
      name: proteinName,
      meta: replacementApplied ? selectedAlternative.pack : "500 г · потрібно 400 г · залишок 100 г",
      price: proteinPrice,
    },
    { icon: "⠿", name: "Крупа гречана", meta: "800 г · потрібно 160 г · залишок 640 г", price: 42 },
    { icon: "◯", name: "Суміш овочева заморожена", meta: "400 г · потрібно 300 г · залишок 100 г", price: 54.9 },
    { icon: "▥", name: "Олія оливкова", meta: "25 мл із домашніх запасів", price: 0 },
  ];

  return (
    <MealPlanContext.Provider
      value={{
        form,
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
