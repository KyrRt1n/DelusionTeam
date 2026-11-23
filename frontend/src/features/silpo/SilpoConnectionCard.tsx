import { useState } from "react";
import { useLocation } from "react-router-dom";

import { AppIcon } from "../../components/ui/AppIcon.js";
import { Button } from "../../components/ui/Button.js";
import ConfirmationModal from "../../components/ui/ConfirmationModal.js";
import { formatDateTime } from "../mealPlan/planFormat.js";
import { SilpoHttpError, silpoReturnNotice, type SilpoConnection } from "./silpoClient.js";
import { useConnectSilpo, useDisconnectSilpo, useSilpoConnection } from "./useSilpoConnection.js";

export type SilpoCardView = "loading" | "unauthorized" | "error" | "not_configured" | "connected" | "disconnected";

export function silpoCardView(query: { isPending: boolean; isError: boolean; error: unknown; data: SilpoConnection | undefined }): SilpoCardView {
  if (query.isPending) return "loading";
  if (query.isError) return query.error instanceof SilpoHttpError && query.error.status === 401 ? "unauthorized" : "error";
  if (!query.data?.configured) return "not_configured";
  return query.data.connected ? "connected" : "disconnected";
}

export function describeSilpoActionError(error: unknown): string {
  if (error instanceof SilpoHttpError) {
    if (error.status === 401) return "Сесія завершилася. Увійдіть через GitHub і спробуйте ще раз.";
    if (error.status === 503) return "Підключення Сільпо на сервері не налаштовано.";
  }
  return "Не вдалося виконати дію. Спробуйте ще раз.";
}

/** "Підключення Сільпо" settings card: status, connect via OAuth redirect, disconnect after confirmation. */
export default function SilpoConnectionCard() {
  const location = useLocation();
  const notice = silpoReturnNotice(location.search);
  const status = useSilpoConnection();
  const connect = useConnectSilpo();
  const disconnect = useDisconnectSilpo();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const view = silpoCardView(status);
  const actionError = connect.isError ? connect.error : disconnect.isError ? disconnect.error : null;

  return (
    <section className="secondary-card silpo-card" aria-labelledby="silpo-title">
      <p className="eyebrow">Каталог магазину</p>
      <h2 id="silpo-title">Підключення Сільпо</h2>
      <p>Без підключення плани рахуються за демо-каталогом: ціни й наявність не є даними реального магазину. Cooksi не бачить ваш пароль, а кошик Сільпо без вашого підтвердження не змінюється.</p>

      {notice === "connected" && view !== "disconnected" && <div className="success-banner" role="status">Сільпо підключено. Нові плани використовуватимуть каталог магазину.</div>}
      {notice === "error" && <div className="field-error" role="alert">Не вдалося підключити Сільпо. Спробуйте ще раз.</div>}

      {view === "loading" && <p role="status">Перевіряємо підключення…</p>}
      {view === "unauthorized" && <p role="status">Щоб підключити Сільпо, спочатку увійдіть через GitHub.</p>}
      {view === "error" && (
        <div className="field-error" role="alert">Не вдалося перевірити підключення. <Button variant="text" onClick={() => void status.refetch()}><AppIcon name="refresh" size={16} /> Повторити</Button></div>
      )}
      {view === "not_configured" && <p className="info-callout" role="status">Підключення Сільпо на цьому сервері не налаштоване, тому використовується демо-каталог.</p>}

      {view === "disconnected" && (
        <>
          <p><strong>Не підключено</strong> · використовується демо-каталог</p>
          <Button fullWidth disabled={connect.isPending || connect.isSuccess} onClick={() => connect.mutate()}>
            <AppIcon name="catalog" /> {connect.isPending || connect.isSuccess ? "Переходимо до Сільпо…" : "Підключити Сільпо"}
          </Button>
        </>
      )}

      {view === "connected" && (
        <>
          <p><strong>Підключено</strong>{status.data?.expiresAt ? ` · доступ дійсний до ${formatDateTime(status.data.expiresAt)}` : ""}</p>
          <Button variant="secondary" fullWidth disabled={disconnect.isPending} onClick={() => setConfirmOpen(true)}>
            {disconnect.isPending ? "Відключаємо…" : "Відключити"}
          </Button>
        </>
      )}

      {actionError !== null && <p className="field-error" role="alert">{describeSilpoActionError(actionError)}</p>}

      <ConfirmationModal
        open={confirmOpen}
        titleId="silpo-disconnect-title"
        icon={<AppIcon name="warning" />}
        title="Відключити Сільпо?"
        description="Нові плани рахуватимуться за демо-каталогом. Уже збережені плани не зміняться."
        confirmLabel="Відключити"
        confirmVariant="danger"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => { setConfirmOpen(false); disconnect.mutate(); }}
      />
    </section>
  );
}
