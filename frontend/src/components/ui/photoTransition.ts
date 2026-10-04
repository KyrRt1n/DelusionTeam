type LinkActivation = { button: number; defaultPrevented: boolean; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean };
type PhotoTransition = { ready: Promise<void>; finished: Promise<void> };
export type PhotoTransitionDocument = {
  startViewTransition?: (update: () => Promise<void>) => PhotoTransition;
  documentElement: { classList: Pick<DOMTokenList, "add" | "remove"> };
  querySelectorAll: (selector: string) => ArrayLike<Pick<HTMLImageElement, "decode">>;
};

export function shouldTransitionPhoto(event: LinkActivation, target: string | undefined, download: boolean, reduced: boolean, supported: boolean) {
  return supported && !reduced && !download && (!target || target === "_self") && !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

let navigationId = 0;
export function transitionPhotoNavigation(doc: PhotoTransitionDocument, update: () => void) {
  if (!doc.startViewTransition) { update(); return; }
  const id = ++navigationId;
  const classes = doc.documentElement.classList;
  let updated = false;
  const commit = () => { if (!updated) { updated = true; update(); } };
  const cleanup = () => { if (navigationId === id) classes.remove("photo-navigation"); };
  classes.add("photo-navigation");
  try {
    const transition = doc.startViewTransition(async () => {
      commit();
      await Promise.all(Array.from(doc.querySelectorAll("img[data-dish-photo]"), (image) => image.decode().catch(() => undefined)));
    });
    void transition.ready.catch(() => undefined);
    void transition.finished.catch(() => undefined).finally(cleanup);
  } catch {
    commit();
    cleanup();
  }
}
