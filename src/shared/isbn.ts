/** 重み1,3の合計が10の倍数になるための末尾1桁 */
function ean13CheckDigit(first12: string): string {
  const sum = [...first12].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return String((10 - (sum % 10)) % 10);
}

function isIsbn10(code: string): boolean {
  if (!/^\d{9}[\dX]$/.test(code)) return false;
  const sum = [...code].reduce((s, d, i) => s + (d === "X" ? 10 : Number(d)) * (10 - i), 0);
  return sum % 11 === 0;
}

function isIsbn13(code: string): boolean {
  return /^97[89]\d{10}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === code[12];
}

/** ISBN-10/13の入力を、ハイフンなしのISBN-13にする。正しくなければnull */
export function toIsbn13(input: string): string | null {
  const code = input.normalize("NFKC").replace(/[\s\-‐‑–—−ー]/g, "").toUpperCase();
  if (isIsbn13(code)) return code;
  if (!isIsbn10(code)) return null;
  const first12 = `978${code.slice(0, 9)}`;
  return first12 + ean13CheckDigit(first12);
}
