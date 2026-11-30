import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

import type { ProfileFormFields } from "./planRequest.js";
import type { DemoProduct, MealPlanForm } from "./types.js";
import { clearStoreOnCatalogChange, createPlanningDraft, isProfileField, prefillFromProfile, reachPlanningStep, updatePlanningDraft, type PlanningStep, type ProfilePrefill } from "./planningDraft.js";

export type SelectedStore = { branchId: string; name: string; meta: string; provider: "mock" | "silpo" | null };

type MealPlanContextValue = {
  form: MealPlanForm;
  reachedStep: PlanningStep;
  markPlanningStepReached: (step: PlanningStep) => void;
  startNewPlan: () => void;
  updateForm: <Key extends keyof MealPlanForm>(key: Key, value: MealPlanForm[Key]) => void;
  /** Changes the servings from the latest value, so quick repeated clicks all count. */
  changeServings: (delta: number, max: number) => void;
  /**
   * Fills the wizard from the saved profile (version = profile.updatedAt). Ignored once the user has edited
   * those fields in this draft, so their answers are never overwritten; a new plan starts from the profile again.
   */
  applyProfile: (fields: ProfileFormFields, version: string) => void;
  /** Bumped by startNewPlan, so the profile is applied again to the fresh draft. */
  prefillEpoch: number;
  selectStore: (store: SelectedStore) => void;
  /** Tells the draft which catalog the user has now; a branch picked in another catalog is cleared. */
  syncCatalogProvider: (provider: "mock" | "silpo") => void;
  /** true after a catalog switch cleared the chosen store, until another store is picked */
  storeClearedByCatalogChange: boolean;
  toggleAppliance: (appliance: string) => void;
  /** Fixed products of the frontend-only demo dish/cart pages. */
  products: DemoProduct[];
  total: number;
  remaining: number;
  confirmedCartId: DemoCartId | null;
  setCartConfirmed: (cartId: DemoCartId, confirmed: boolean) => void;
  showPartial: boolean;
  setShowPartial: (showPartial: boolean) => void;
};

export type DemoCartId = "chicken" | "omelette";

const demoProducts: DemoProduct[] = [
  { icon: "poultry", name: "Філе куряче охолоджене", meta: "500 г · потрібно 400 г · залишок 100 г", price: 119.5 },
  { icon: "grain", name: "Крупа гречана", meta: "800 г · потрібно 160 г · залишок 640 г", price: 42 },
  { icon: "vegetables", name: "Суміш овочева заморожена", meta: "400 г · потрібно 300 г · залишок 100 г", price: 54.9 },
  { icon: "oil", name: "Олія оливкова", meta: "25 мл із домашніх запасів", price: 0 },
];
const demoTotal = demoProducts.reduce((sum, product) => sum + product.price, 0);

const MealPlanContext = createContext<MealPlanContextValue | null>(null);


export function MealPlanProvider({ children, initialForm }: { children: ReactNode; initialForm?: Partial<MealPlanForm> }) {
  const [draft, setDraft] = useState(() => {
    const fresh = createPlanningDraft();
    return initialForm ? { ...fresh, form: { ...fresh.form, ...initialForm } } : fresh;
  });
  const { form, reachedStep } = draft;
  const [confirmedCartId, setConfirmedCartId] = useState<DemoCartId | null>(null);
  const [showPartial, setShowPartial] = useState(false);
  const [storeClearedByCatalogChange, setStoreCleared] = useState(false);
  const prefill = useRef<ProfilePrefill>({ version: null, touched: false });
  const [prefillEpoch, setPrefillEpoch] = useState(0);

  const markPlanningStepReached = useCallback((step: PlanningStep) => {
    setDraft((current) => reachPlanningStep(current, step));
  }, []);

  const startNewPlan = useCallback(() => {
    setDraft(createPlanningDraft());
    setConfirmedCartId(null);
    setShowPartial(false);
    setStoreCleared(false);
    prefill.current = { version: null, touched: false };
    setPrefillEpoch((epoch) => epoch + 1);
  }, []);

  const updateForm = <Key extends keyof MealPlanForm>(key: Key, value: MealPlanForm[Key]) => {
    if (isProfileField(key)) prefill.current.touched = true;
    setDraft((current) => updatePlanningDraft(current, key, value));
    setConfirmedCartId(null);
  };

  const changeServings = useCallback((delta: number, max: number) => {
    prefill.current.touched = true;
    setDraft((current) => updatePlanningDraft(current, "servings", Math.min(max, Math.max(1, current.form.servings + delta))));
    setConfirmedCartId(null);
  }, []);

  const applyProfile = useCallback((fields: ProfileFormFields, version: string) => {
    setDraft((current) => {
      const next = prefillFromProfile(current, prefill.current, fields, version);
      if (!next) return current;
      prefill.current = next.prefill;
      return next.draft;
    });
  }, []);

  // The chosen branch lives in the same in-memory draft as the other wizard answers; POST /api/meal-plans sends its id.
  const selectStore = useCallback((store: SelectedStore) => {
    setDraft((current) => ({ ...current, form: { ...current.form, storeId: store.branchId, storeName: store.name, storeMeta: store.meta, storeProvider: store.provider } }));
    setStoreCleared(false);
  }, []);

  const syncCatalogProvider = useCallback((provider: "mock" | "silpo") => {
    setDraft((current) => {
      const next = clearStoreOnCatalogChange(current, provider);
      if (next !== current) setStoreCleared(true);
      return next;
    });
  }, []);

  const toggleAppliance = (appliance: string) => {
    prefill.current.touched = true;
    setDraft((current) => updatePlanningDraft(current, "appliances", current.form.appliances.includes(appliance)
      ? current.form.appliances.filter((item) => item !== appliance)
      : [...current.form.appliances, appliance]));
    setConfirmedCartId(null);
  };

  return (
    <MealPlanContext.Provider
      value={{
        form,
        reachedStep,
        markPlanningStepReached,
        startNewPlan,
        updateForm,
        changeServings,
        applyProfile,
        prefillEpoch,
        selectStore,
        syncCatalogProvider,
        storeClearedByCatalogChange,
        toggleAppliance,
        products: demoProducts,
        total: demoTotal,
        remaining: form.budget - demoTotal,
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
