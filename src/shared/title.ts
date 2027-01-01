/** 重複判定用の書名（docs/data-model.md） */
export function normalizeTitle(title: string): string {
  return title.normalize("NFKC").replace(/\s/gu, "").toLowerCase();
}
