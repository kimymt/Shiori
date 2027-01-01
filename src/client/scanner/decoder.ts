import { BrowserMultiFormatOneDReader } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";

// 読取条件は docs/decisions/ADR-003-barcode.md。ライブラリを替えるときはこのファイルだけを直す
const reader = new BrowserMultiFormatOneDReader(
  new Map<DecodeHintType, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]],
    [DecodeHintType.TRY_HARDER, true],
  ]),
);

export function decode(canvas: HTMLCanvasElement): string | null {
  try {
    return reader.decodeFromCanvas(canvas).getText();
  } catch {
    return null; // 見つからないフレームでは例外になる
  }
}
