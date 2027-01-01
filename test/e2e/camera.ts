import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
const invert = (bits: string) => [...bits].map((b) => (b === "1" ? "0" : "1")).join("");
const reverse = (bits: string) => [...bits].reverse().join("");

function ean13Bits(code: string): string {
  const digits = [...code].map(Number);
  const left = digits.slice(1, 7).map((d, i) => (PARITY[digits[0]!]![i] === "L" ? L[d]! : reverse(invert(L[d]!))));
  const right = digits.slice(7).map((d) => invert(L[d]!));
  return `101${left.join("")}01010${right.join("")}101`;
}

/** バーコードを写した擬似カメラ映像（Y4M、1フレーム）を書く */
export function writeCamera(path: string, code: string): void {
  const [width, height, module] = [1280, 720, 4];
  const bits = ean13Bits(code);
  const x0 = (width - bits.length * module) / 2;
  const luma = Buffer.alloc(width * height, 200);
  for (let y = 270; y < 450; y++) {
    luma.fill(235, y * width, (y + 1) * width);
    [...bits].forEach((bit, i) => bit === "1" && luma.fill(20, y * width + x0 + i * module, y * width + x0 + (i + 1) * module));
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.concat([
    Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\nFRAME\n`), luma, Buffer.alloc((width * height) / 2, 128),
  ]));
}
