import { useEffect, useRef, useState } from "react";
import { toIsbn13 } from "../../shared/isbn";

const GUIDE = "上段のバーコードを枠に入れてください。";

function cameraError(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError") return "カメラの使用が許可されていません。設定で許可するか、ISBNを入力してください。";
  if (name === "NotFoundError") return "カメラが見つかりません。ISBNを入力してください。";
  return "カメラを開始できませんでした。もう一度試すか、ISBNを入力してください。";
}

/** 画面のガイド枠に対応する範囲だけを、元の解像度で切り出す */
function capture(video: HTMLVideoElement, guide: HTMLElement, canvas: HTMLCanvasElement, context: CanvasRenderingContext2D) {
  const box = video.getBoundingClientRect();
  const frame = guide.getBoundingClientRect();
  const scale = Math.max(box.width / video.videoWidth, box.height / video.videoHeight); // object-fit: cover
  const left = (video.videoWidth - box.width / scale) / 2 + (frame.left - box.left) / scale;
  const top = (video.videoHeight - box.height / scale) / 2 + (frame.top - box.top) / scale;
  canvas.width = Math.round(frame.width / scale);
  canvas.height = Math.round(frame.height / scale);
  context.drawImage(video, left, top, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
}

/** ignoreは、枠に残っていても読まないISBN */
export function Scanner({ ignore, onRead }: { ignore?: string; onRead: (isbn13: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;
  const [message, setMessage] = useState("カメラを準備しています。");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    const video = videoRef.current!;
    const stop = () => {
      active = false;
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    };
    const fail = (text: string) => {
      stop();
      setMessage(text);
      setFailed(true);
    };
    const onVisibility = () => {
      if (document.hidden && active) fail("画面を離れたため、カメラを止めました。");
    };

    async function run() {
      setFailed(false);
      setMessage("カメラを準備しています。");
      // 読取ライブラリは大きいので、この画面でだけ読み込む
      const [{ decode }, media] = await Promise.all([
        import("./decoder"),
        navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        }).then((s) => {
          stream = s;
          if (!active) stop(); // 許可を待つ間に画面を離れた
          return s;
        }),
      ]);
      if (!active) return;
      media.getVideoTracks()[0]?.addEventListener("ended", () => active && fail("カメラが切断されました。"));
      video.srcObject = media;
      await video.play();
      setMessage(GUIDE);

      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      while (active) {
        await new Promise(requestAnimationFrame);
        if (!active || !video.videoWidth) continue;
        capture(video, guideRef.current!, canvas, context);
        const code = decode(canvas);
        if (!code) continue;
        const isbn13 = toIsbn13(code);
        if (isbn13 && isbn13 === ignore) {
          setMessage("登録した本です。次の本のバーコードを枠に入れてください。");
        } else if (isbn13) {
          stop();
          setMessage(`読み取りました: ${isbn13}`);
          navigator.vibrate?.(80);
          onReadRef.current(isbn13);
        } else {
          setMessage(code.startsWith("192") ? "下段を読んでいます。上段のバーコードを読んでください。" : "本のバーコードではないようです。978か979で始まるものを読んでください。");
        }
      }
    }

    document.addEventListener("visibilitychange", onVisibility);
    run().catch((error: unknown) => active && fail(cameraError(error)));
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [attempt, ignore]);

  return (
    <section aria-label="バーコード読取">
      <div className="scanner">
        <video ref={videoRef} playsInline muted />
        <div className="guide" ref={guideRef} />
      </div>
      <p role="status">{message}</p>
      {failed && <button type="button" onClick={() => setAttempt((n) => n + 1)}>カメラを開始</button>}
    </section>
  );
}
