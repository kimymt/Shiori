/** 重複判定用の書名（docs/data-model.md）。検索では著者名にも使う */
export function normalizeTitle(title: string): string {
  return title.normalize("NFKC").replace(/\s/gu, "").toLowerCase();
}
