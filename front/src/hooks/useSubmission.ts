import { useEffect, useRef, useState } from "react";
import { ApiError } from "../services/api";
export function useSubmission() {
  const [state, set] = useState({ busy: false, done: false, error: "" });
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  async function run(action: (signal: AbortSignal) => Promise<void>) {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    set({ busy: true, done: false, error: "" });
    try {
      await action(controller.signal);
      if (!controller.signal.aborted)
        set({ busy: false, done: true, error: "" });
    } catch (e) {
      if (!controller.signal.aborted)
        set({
          busy: false,
          done: false,
          error:
            e instanceof ApiError ? e.message : "Réessayez dans un instant.",
        });
    } finally {
      current.current = null;
    }
  }
  return { ...state, run };
}
