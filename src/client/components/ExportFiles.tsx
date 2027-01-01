import { useState } from "react";
import { exportFile } from "../api";
import { useAction } from "../useAction";
import { ErrorMessage } from "./ui";

/** iOSのホーム画面アプリでは、ダウンロードすると元の画面に戻れなくなることがあるため、共有シートで保存する */
const canShareFile = (file: File) => matchMedia("(pointer: coarse)").matches && (navigator.canShare?.({ files: [file] }) ?? false);

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function ExportFiles() {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const { busy, error, run } = useAction();

  const prepare = (format: "csv" | "json") =>
    run(async () => {
      setFile(null);
      setMessage("ファイルを準備しています。");
      try {
        const next = await exportFile(format);
        if (canShareFile(next)) {
          setFile(next);
          setMessage(`${next.name} を準備しました。「保存・共有」を押し、「ファイルに保存」などを選んでください。`);
        } else {
          download(next);
          setMessage(`${next.name} をダウンロードしました。`);
        }
      } catch (e) {
        setMessage("");
        throw e;
      }
    });

  // 共有シートは、ボタンを押した直後にしか開けない。そのため準備とは別の操作にする
  const share = (target: File) =>
    run(async () => {
      try {
        await navigator.share({ files: [target] });
        setMessage("共有シートの操作が終わりました。");
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return; // 閉じただけなら、もう一度押せる
        throw new Error("共有シートを開けませんでした。もう一度お試しください。");
      }
    });

  return (
    <section className="export">
      <h2>書き出し</h2>
      <p>すべての本とメモ・引用を1つのファイルにします。CSVは表計算ソフト向け、JSONはAIに渡す用途と控え向けです。</p>
      <div className="actions">
        <button type="button" disabled={busy} onClick={() => void prepare("csv")}>CSVを書き出す</button>
        <button type="button" disabled={busy} onClick={() => void prepare("json")}>JSONを書き出す</button>
      </div>
      <p role="status">{message}</p>
      {file && <button className="primary" type="button" disabled={busy} onClick={() => void share(file)}>保存・共有</button>}
      <ErrorMessage error={error} />
    </section>
  );
}
