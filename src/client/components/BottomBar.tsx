import { type ReactNode, useEffect, useRef, useState } from "react";

const icon = (children: ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const SearchIcon = () => icon(<><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>);
export const AddIcon = () => icon(<path d="M12 5v14M5 12h14" />);
export const SettingsIcon = () => icon(<><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.5" /><circle cx="8" cy="17" r="2.5" /></>);
export const CloseIcon = () => icon(<path d="M6 6l12 12M18 6L6 18" />);

/** 画面下の中央に浮くバー。iOSはキーボードを出しても画面下に固定した要素を上げないため、隠れた分だけ上げる */
export function BottomBar({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [lift, setLift] = useState(0);

  useEffect(() => {
    const viewport = window.visualViewport;
    const bar = ref.current;
    if (!viewport || !bar) return;
    const update = () => {
      // iOSはキーボードを閉じた後も古い値を返すことがあるため、入力中だけ使う
      const typing = document.activeElement instanceof HTMLInputElement && bar.contains(document.activeElement);
      const hidden = bar.getBoundingClientRect().bottom - (viewport.offsetTop + viewport.height);
      setLift(typing && viewport.scale === 1 ? Math.max(0, Math.round(hidden)) : 0);
    };
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    bar.addEventListener("focusin", update);
    // focusoutの時点ではactiveElementが変わっていないブラウザがある
    const later = () => setTimeout(update);
    // キーボードを出したままスクロールすると、iOSでは固定した要素が上下に動くため、先に閉じる
    const dismiss = (e: TouchEvent) => {
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && bar.contains(active) && !bar.contains(e.target as Node)) active.blur();
    };
    document.addEventListener("touchmove", dismiss, { passive: true });
    bar.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("touchmove", dismiss);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      bar.removeEventListener("focusin", update);
      bar.removeEventListener("focusout", later);
    };
  }, []);

  return (
    <div className="bottom" ref={ref}>
      <div className={lift ? "lifted" : undefined} style={lift ? { transform: `translateY(-${lift}px)` } : undefined}>{children}</div>
    </div>
  );
}
