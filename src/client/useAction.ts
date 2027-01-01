import { useRef, useState } from "react";

/** 保存や削除を1つずつ実行する。失敗はerrorに入れ、画面の入力は残す */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const running = useRef(false); // 再描画の前の連打も防ぐ

  async function run(action: () => Promise<unknown>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run, fail: (message: string) => setError(new Error(message)) };
}
