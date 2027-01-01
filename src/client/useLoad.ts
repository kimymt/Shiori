import { useCallback, useEffect, useState } from "react";

/** 画面を開いたときにデータを読む。keyが変わるか、reloadを呼ぶと読み直す。読み直す間は前のデータを残す */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, key = "") {
  const [state, setState] = useState<{ data?: T; error?: unknown }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState(({ data }) => ({ data }));
    load(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ data }),
      (error: unknown) => !controller.signal.aborted && setState({ error }),
    );
    return () => controller.abort();
  }, [key, attempt]);
  return { ...state, reload: useCallback(() => setAttempt((n) => n + 1), []) };
}
