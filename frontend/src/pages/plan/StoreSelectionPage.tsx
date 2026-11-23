import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { Progress } from "../../components/flow/FlowNavigation.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { Button } from "../../components/ui/Button.js";
import { InputField } from "../../components/ui/InputField.js";
import MotionChoices from "../../components/ui/MotionChoices.js";
import { BranchesHttpError, describeBranch, MAX_BRANCH_QUERY_LENGTH } from "../../features/branches/branchesClient.js";
import { useBranches } from "../../features/branches/useBranches.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import { hasSelectedStore } from "../../features/mealPlan/planningDraft.js";

export function describeBranchesError(error: unknown): { message: string; signIn: boolean } {
  if (error instanceof BranchesHttpError) {
    if (error.status === 401) return { message: "Щоб обрати магазин, увійдіть через GitHub.", signIn: true };
    if (error.status === 424) return { message: "Каталог магазину тимчасово недоступний. Спробуйте за хвилину.", signIn: false };
    if (error.status === 429) return { message: "Забагато запитів до каталогу. Зачекайте хвилину й спробуйте ще раз.", signIn: false };
  }
  return { message: "Не вдалося завантажити магазини. Перевірте з'єднання й спробуйте ще раз.", signIn: false };
}

export default function StoreSelectionPage() {
  const navigate = useNavigate();
  const { form, selectStore } = useMealPlan();
  const [search, setSearch] = useState("");
  const [nextAttempted, setNextAttempted] = useState(false);
  const branches = useBranches(search);
  const list = branches.data?.branches ?? [];
  const failure = branches.isError ? describeBranchesError(branches.error) : null;
  const selected = hasSelectedStore(form);

  return (
    <main className="flow-page" id="top">
      <Progress step={1} />
      <section className="flow-panel" aria-labelledby="store-title">
        <div className="flow-heading">
          <p className="eyebrow">Крок 1 із 4</p>
          <h1 id="store-title">Де будемо купувати продукти?</h1>
          <p>Оберіть магазин: у його каталозі Cooksi шукатиме товари й рахуватиме вартість.</p>
        </div>

        {branches.data?.isDemoData && (
          <div className="demo-callout"><strong>Демо-каталог</strong><span>Ціни та наявність не є актуальними даними магазину. Щоб працювати з реальним каталогом, підключіть Сільпо в налаштуваннях.</span></div>
        )}
        <InputField label="Район або адреса" labelClassName="field-label" inputClassName="text-input" id="store-search" value={search} maxLength={MAX_BRANCH_QUERY_LENGTH} onChange={(event) => setSearch(event.target.value)} placeholder="Наприклад, Голосіївський район" help="Пошук іде за назвою магазину чи районом; точна адреса не зберігається." />

        {branches.isPending && <div className="info-callout" role="status">Завантажуємо магазини…</div>}

        {failure && (
          <div className="field-error" role="alert">
            {failure.message}{" "}
            {failure.signIn
              ? <a className="auth-login-button" href="/api/auth/github">Увійти через GitHub</a>
              : <Button variant="text" onClick={() => void branches.refetch()}><AppIcon name="refresh" size={16} /> Спробувати ще раз</Button>}
          </div>
        )}

        {list.length > 0 && (
          <MotionChoices className="store-list" value={form.storeId} role="radiogroup" aria-label="Магазини" aria-busy={branches.isFetching || undefined}>
            {list.map((branch) => {
              const isSelected = form.storeId === branch.branchId;
              const meta = describeBranch(branch);
              return (
                <button className={`store-card${isSelected ? " is-selected" : ""}`} type="button" role="radio" aria-checked={isSelected} onClick={() => { selectStore({ branchId: branch.branchId, name: branch.displayName, meta }); setNextAttempted(false); }} key={branch.branchId}>
                  <span className="store-pin" aria-hidden="true"><AppIcon name="pin" size={24} /></span>
                  <span><strong>{branch.displayName}</strong><small>{meta}</small>{branches.data?.isDemoData && <em>Демо-дані</em>}</span>
                  <span className="radio-mark" aria-hidden="true" />
                </button>
              );
            })}
          </MotionChoices>
        )}
        {branches.isSuccess && list.length === 0 && (
          <div className="info-callout" role="status">
            Магазинів за цим запитом не знайдено. {search && <Button variant="text" onClick={() => setSearch("")}>Показати всі</Button>}
          </div>
        )}

        {selected && <p className="field-help" role="status">Обрано: <strong>{form.storeName || form.storeId}</strong></p>}
        {nextAttempted && !selected && <p className="field-error" role="alert">Оберіть магазин зі списку, щоб продовжити.</p>}

        <div className="flow-actions">
          <Button variant="secondary" onClick={() => navigate(routes.home)}><AppIcon name="arrow-left" /> Назад</Button>
          <Button onClick={() => { if (selected) navigate(routes.conditions); else setNextAttempted(true); }}>Далі: умови <AppIcon name="arrow-right" /></Button>
        </div>
      </section>
    </main>
  );
}
