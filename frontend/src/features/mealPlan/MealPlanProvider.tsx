import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { Button } from "../../components/ui/Button.js";
import { rememberPlanningSignIn } from "../auth/authClient.js";
import { initialProfile, type ProfileUpdate } from "../preferences/preferencesClient.js";
import { usePreferences } from "../preferences/usePreferences.js";
import type { DemoProduct, MealPlanForm } from "./types.js";
import { profileToPlanningConditions } from "./planRequest.js";
import { clearStoreOnCatalogChange, createPlanningDraft, initializePlanningConditions, reachPlanningStep, updatePlanningDraft, type PlanningStep } from "./planningDraft.js";

export type SelectedStore = { branchId: string; name: string; meta: string; provider: "mock" | "silpo" | null };

type MealPlanContextValue = {
  form: MealPlanForm;
  reachedStep: PlanningStep;
  preferencesInitialized: boolean;
  initializePreferences: (profile: ProfileUpdate) => void;
  markPlanningStepReached: (step: PlanningStep) => void;
  startNewPlan: () => void;
  updateForm: <Key extends keyof MealPlanForm>(key: Key, value: MealPlanForm[Key]) => void;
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

  const initializePreferences = useCallback((profile: ProfileUpdate) => {
    setDraft((current) => initializePlanningConditions(current, profile));
  }, []);

  const markPlanningStepReached = useCallback((step: PlanningStep) => {
    setDraft((current) => reachPlanningStep(current, step));
  }, []);

  const startNewPlan = useCallback(() => {
    setDraft(createPlanningDraft());
    setConfirmedCartId(null);
    setShowPartial(false);
    setStoreCleared(false);
  }, []);

  const updateForm = <Key extends keyof MealPlanForm>(key: Key, value: MealPlanForm[Key]) => {
    setDraft((current) => updatePlanningDraft(current, key, value));
    setConfirmedCartId(null);
  };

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
    updateForm(
      "appliances",
      form.appliances.includes(appliance)
        ? form.appliances.filter((item) => item !== appliance)
        : [...form.appliances, appliance],
    );
  };

  return (
    <MealPlanContext.Provider
      value={{
        form,
        reachedStep,
        preferencesInitialized: draft.preferencesInitialized === true,
        initializePreferences,
        markPlanningStepReached,
        startNewPlan,
        updateForm,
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

export function usePlanningPreferences() {
  const { form, preferencesInitialized, initializePreferences } = useMealPlan();
  const preferences = usePreferences();
  const data = preferences.data;
  const savedProfile = data?.status === "ready" ? data.profile : null;
  const profile = savedProfile ?? initialProfile;
  const hasProfileDefaults = data?.status === "ready" || data?.status === "missing";

  useEffect(() => {
    if (hasProfileDefaults && !preferencesInitialized) initializePreferences(profile);
  }, [hasProfileDefaults, preferencesInitialized, initializePreferences, profile]);

  return {
    preferences,
    savedProfile,
    form: hasProfileDefaults && !preferencesInitialized ? { ...form, ...profileToPlanningConditions(profile) } : form,
  };
}

export function PlanningPreferenceFields({ preferences, children }: {
  preferences: ReturnType<typeof usePreferences>;
  children: ReactNode;
}) {
  if (preferences.isPending) return <p className="info-callout" role="status">Завантажуємо ваші умови…</p>;
  if (preferences.isError && !preferences.data) {
    return <div className="field-error" role="alert">Не вдалося завантажити умови. <Button variant="text" onClick={() => void preferences.refetch()}>Спробувати ще раз</Button></div>;
  }
  if (preferences.data?.status === "unauthorized") {
    return (
      <>
        <p className="info-callout">Увійдіть, щоб налаштувати свій план.</p>
        <div className="hero-actions">
          <a className="primary-button" href="/api/auth/github" onClick={rememberPlanningSignIn}>Увійти через GitHub</a>
        </div>
      </>
    );
  }
  return <>{children}</>;
}
