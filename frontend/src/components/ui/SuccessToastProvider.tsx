import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

import SuccessToast from "./SuccessToast.js";

const SuccessToastContext = createContext<((message: string) => void) | null>(null);

export function SuccessToastProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<{ id: number; message: string } | null>(null);
  const [open, setOpen] = useState(false);
  const idRef = useRef(0);
  const notify = useCallback((message: string) => {
    setNotice({ id: ++idRef.current, message });
    setOpen(true);
  }, []);
  const dismiss = useCallback(() => setOpen(false), []);
  return <SuccessToastContext.Provider value={notify}>{children}{notice && <SuccessToast key={notice.id} open={open} message={notice.message} onDismiss={dismiss} />}</SuccessToastContext.Provider>;
}

export function useSuccessToast() {
  const notify = useContext(SuccessToastContext);
  if (!notify) throw new Error("Success toast provider is missing");
  return notify;
}
