import type { AvatarId } from "./avatars.js";

export interface AvatarSelectionState { selected: AvatarId; saving: boolean; error: string }

/** Serialize writes so a quick click/drag sequence always persists the latest choice. */
export function createAvatarSaveQueue(initial: AvatarId, save: (id: AvatarId) => Promise<void>, changed: (state: AvatarSelectionState) => void) {
  let selected = initial;
  let saved = initial;
  let running = false;
  let error = "";
  const publish = () => changed({ selected, saving: running, error });
  const drain = async () => {
    if (running) return;
    running = true;
    publish();
    while (selected !== saved) {
      const attempted = selected;
      try {
        await save(attempted);
        saved = attempted;
      } catch {
        if (selected === attempted) {
          selected = saved;
          error = "Не вдалося зберегти іконку. Оберіть її ще раз.";
          break;
        }
      }
    }
    running = false;
    publish();
  };
  return {
    choose(id: AvatarId) {
      selected = id;
      error = "";
      publish();
      if (selected !== saved) void drain();
    },
    sync(id: AvatarId) {
      saved = id;
      if (!running) selected = id;
      publish();
    },
  };
}
