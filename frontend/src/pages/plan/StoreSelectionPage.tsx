import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { Progress } from "../../components/flow/FlowNavigation.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { Button, ButtonLink } from "../../components/ui/Button.js";
import { InputField } from "../../components/ui/InputField.js";
import MotionChoices from "../../components/ui/MotionChoices.js";
import { currentUserKey, getCurrentUser, rememberPlanningSignIn } from "../../features/auth/authClient.js";
import { BranchesHttpError, deliveryLabel, describeBranch, MAX_BRANCH_QUERY_LENGTH, type Branch, type DeliveryType } from "../../features/branches/branchesClient.js";
import { useBranches } from "../../features/branches/useBranches.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import { hasSelectedStore } from "../../features/mealPlan/planningDraft.js";
import { catalogErrorMessage } from "../../features/silpo/catalogErrors.js";
import { isSilpoLinkLost, silpoSettingsPath } from "../../features/silpo/catalogStatus.js";
import { useSilpoConnection } from "../../features/silpo/useSilpoConnection.js";

export function describeBranchesError(error: unknown): { message: string; signIn: boolean } {
  if (error instanceof BranchesHttpError) {
    if (error.status === 401) return { message: "Щоб обрати магазин, увійдіть через GitHub.", signIn: true };
    const catalog = catalogErrorMessage(error.status);
    if (catalog) return { message: catalog, signIn: false };
  }
  return { message: "Не вдалося завантажити магазини. Перевірте з'єднання й спробуйте ще раз.", signIn: false };
}

export type StoreChoice = {
  branchId: string;
  name: string;
  meta: string;
  provider: "mock" | "silpo" | null;
  /** present for branches of the current list; a store kept from an earlier search has only `meta` */
  district?: string;
  deliveryTypes?: DeliveryType[];
};

/** Splits `text` around case-insensitive matches of `query` so the matched part can be highlighted. */
export function splitByMatch(text: string, query: string): Array<{ text: string; match: boolean }> {
  const needle = query.trim().toLocaleLowerCase("uk-UA");
  if (!needle) return [{ text, match: false }];
  const haystack = text.toLocaleLowerCase("uk-UA");
  const parts: Array<{ text: string; match: boolean }> = [];
  let from = 0;
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) {
    if (at > from) parts.push({ text: text.slice(from, at), match: false });
    parts.push({ text: text.slice(at, at + needle.length), match: true });
    from = at + needle.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts;
}

const deliveryIcon = { pickup: "package", courier: "cart", express: "clock" } as const;

function Highlighted({ text, query }: { text: string; query: string }) {
  return <>{splitByMatch(text, query).map((part, index) => (part.match ? <mark key={index}>{part.text}</mark> : part.text))}</>;
}

/**
 * Cards of the store step. Without a search the backend returns only the central stores; a store the
 * user already picked (found earlier by search) stays on top so the choice is still visible.
 */
export function storeChoices(
  branches: readonly Branch[],
  selected: { storeId: string; storeName: string; storeMeta: string; storeProvider?: "mock" | "silpo" | null },
  search: string,
  provider: "mock" | "silpo" | null = null,
): StoreChoice[] {
  const choices = branches.map((branch) => ({
    branchId: branch.branchId,
    name: branch.displayName,
    meta: describeBranch(branch),
    provider,
    district: branch.cityOrDistrict,
    deliveryTypes: branch.deliveryTypes,
  }));
  const keepSelected = !search.trim() && selected.storeId !== "" && !choices.some((choice) => choice.branchId === selected.storeId);
  return keepSelected
    ? [{ branchId: selected.storeId, name: selected.storeName || selected.storeId, meta: selected.storeMeta, provider: selected.storeProvider ?? null }, ...choices]
    : choices;
}

export default function StoreSelectionPage() {
  const navigate = useNavigate();
  const { form, selectStore, syncCatalogProvider, storeClearedByCatalogChange } = useMealPlan();
  const [search, setSearch] = useState("");
  const [nextAttempted, setNextAttempted] = useState(false);
  const choiceErrorRef = useRef<HTMLParagraphElement>(null);
  const currentUser = useQuery({ queryKey: currentUserKey, queryFn: () => getCurrentUser(), enabled: false });
  const isGuest = currentUser.data === null;
  const branches = useBranches(search, !isGuest);
  const connection = useSilpoConnection(false);
  const refreshConnection = connection.refetch;
  const connected = connection.data?.connected;
  const reconnect = isSilpoLinkLost(connection.data, connection.wasConnected);
  const isSearching = search.trim() !== "";
  const provider = branches.data?.provider ?? null;
  // The branch list is the freshest word on the catalog: a link the server dropped shows up here first.
  useEffect(() => {
    if (provider && !isGuest) syncCatalogProvider(provider);
  }, [provider, isGuest, syncCatalogProvider]);
  useEffect(() => {
    if (!isGuest && provider === "mock" && connected) void refreshConnection();
  }, [provider, isGuest, connected, refreshConnection]);
  const list = storeChoices(branches.data?.branches ?? [], form, search, provider);
  const failure = branches.isError ? describeBranchesError(branches.error) : null;
  const selected = hasSelectedStore(form);
  useEffect(() => {
    if (nextAttempted && !selected) choiceErrorRef.current?.focus();
  }, [nextAttempted, selected]);

  if (isGuest || failure?.signIn) {
    return (
      <main className="flow-page" id="top">
        <section className="flow-panel" aria-labelledby="planning-entry-title">
          <div className="flow-heading">
            <h1 id="planning-entry-title">Створіть свій план харчування</h1>
            <p>Увійдіть через GitHub, щоб обрати магазин, підібрати страви й зберегти план.</p>
          </div>
          <div className="hero-actions">
            <a className="primary-button" href="/api/auth/github" onClick={rememberPlanningSignIn}>Увійти й створити план</a>
            <ButtonLink variant="secondary" to={routes.results}>Переглянути приклад</ButtonLink>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="flow-page" id="top">
      <Progress step={1} />
      <section className="flow-panel" aria-labelledby="store-title">
        <div className="flow-heading">
          <h1 id="store-title">Де будемо купувати продукти?</h1>
          {provider === "silpo" && <p>Ціни й наявність «Сільпо» перевіряємо для самовивозу з обраного магазину.</p>}
        </div>

        {storeClearedByCatalogChange && (
          <div className="info-callout" role="status">Каталог змінився, тому вибір магазину скинуто. Оберіть магазин ще раз.</div>
        )}
        {branches.data?.isDemoData && (
          <div className="demo-callout">
            <strong>Демо-каталог</strong>
            <span>{reconnect ? "Зв’язок із «Сільпо» втрачено. Зараз ціни й наявність умовні." : "Ціни та наявність умовні."}</span>
            {connection.data?.configured && !connection.data.connected && <Link className="demo-callout-link" to={silpoSettingsPath}><AppIcon name="catalog" size={16} /> {reconnect ? "Перепідключити Сільпо" : "Підключити Сільпо"}</Link>}
          </div>
        )}
        {!branches.isPending && <InputField label="Місто або вулиця магазину" labelClassName="field-label" inputClassName="text-input" id="store-search" value={search} maxLength={MAX_BRANCH_QUERY_LENGTH} onChange={(event) => setSearch(event.target.value)} placeholder="Наприклад, Хрещатик" />}

        {branches.isPending && (
          <div className="store-list" aria-busy="true">
            <span className="skeleton-status" role="status">Завантажуємо магазини…</span>
            {[0, 1, 2].map((index) => (
              <div className="store-card store-card--skeleton" aria-hidden="true" key={index}>
                <span className="skeleton-block skeleton-store-pin" />
                <span className="skeleton-lines"><span className="skeleton-block skeleton-line" /><span className="skeleton-block skeleton-line skeleton-line--short" /></span>
              </div>
            ))}
          </div>
        )}

        {failure && (
          <div className="field-error" role="alert">
            {failure.message}{" "}
            <Button variant="text" onClick={() => void branches.refetch()}><AppIcon name="refresh" size={16} /> Спробувати ще раз</Button>
          </div>
        )}

        {list.length > 0 && (
          <p className="store-list-heading">{isSearching ? `Знайдено магазинів: ${branches.data?.branches.length ?? 0}` : "Магазини в центрі Києва"}</p>
        )}
        {nextAttempted && !selected && <p className="field-error" id="store-choice-error" ref={choiceErrorRef} tabIndex={-1} role="alert">Оберіть магазин зі списку, щоб продовжити.</p>}
        {list.length > 0 && (
          <MotionChoices className="store-list" value={form.storeId} role="radiogroup" aria-label="Магазини" aria-busy={branches.isFetching || undefined} aria-describedby={nextAttempted && !selected ? "store-choice-error" : undefined}>
            {list.map((store) => {
              const isSelected = form.storeId === store.branchId;
              return (
                <button className={`store-card${isSelected ? " is-selected" : ""}`} type="button" role="radio" aria-checked={isSelected} onClick={() => { selectStore(store); setNextAttempted(false); }} key={store.branchId}>
                  <span className="store-pin" aria-hidden="true"><AppIcon name="pin" size={24} /></span>
                  <span>
                    <strong><Highlighted text={store.name} query={search} /></strong>
                    {store.deliveryTypes
                      ? <>
                          {store.district && <small><Highlighted text={store.district} query={search} /></small>}
                          <span className="delivery-chips">
                            {store.deliveryTypes.map((type) => <span className="delivery-chip" key={type}><AppIcon name={deliveryIcon[type]} size={14} /> {deliveryLabel[type]}</span>)}
                          </span>
                        </>
                      : <small>{store.meta}</small>}
                    {branches.data?.isDemoData && <em>Демо-дані</em>}
                  </span>
                  <span className="radio-mark" aria-hidden="true" />
                </button>
              );
            })}
          </MotionChoices>
        )}
        {branches.isSuccess && list.length === 0 && (
          <div className="info-callout" role="status">
            Магазинів за цим запитом не знайдено. {isSearching && <Button variant="text" onClick={() => setSearch("")}>Очистити пошук</Button>}
          </div>
        )}

        <div className="flow-actions">
          <Button variant="secondary" onClick={() => navigate(routes.home)}><AppIcon name="arrow-left" /> Назад</Button>
          {branches.data && <Button onClick={() => { if (selected) navigate(routes.conditions); else setNextAttempted(true); }}>Далі: умови <AppIcon name="arrow-right" /></Button>}
        </div>
      </section>
    </main>
  );
}
