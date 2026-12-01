import { routes } from "../app/routes.js";
import SystemState from "../components/system/SystemState.js";
import { AppIcon } from "../components/ui/AppIcon.js";
import { ButtonLink } from "../components/ui/Button.js";

/** Unknown addresses (old demo links, typos) get an honest page instead of a silent redirect home. */
export default function NotFoundPage() {
  return (
    <main className="secondary-page not-found-page" id="top">
      <h1>Сторінку не знайдено</h1>
      <SystemState icon="search" title="Такої адреси в Cooksi немає" description="Можливо, посилання застаріло або в адресі є помилка. Збережені плани доступні в «Моїх планах».">
        <ButtonLink to={routes.home}><AppIcon name="arrow-left" /> На головну</ButtonLink>
        <ButtonLink variant="secondary" to={routes.plans}><AppIcon name="plans" /> Мої плани</ButtonLink>
      </SystemState>
    </main>
  );
}
