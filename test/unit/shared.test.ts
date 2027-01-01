import { describe, expect, it } from "vitest";
import { parseBook } from "../../src/shared/book";
import { isDate, tokyoDate } from "../../src/shared/date";
import { toIsbn13 } from "../../src/shared/isbn";
import { normalizeTitle } from "../../src/shared/title";

describe("toIsbn13", () => {
  it.each([
    ["9784003101018", "9784003101018"],
    ["978-4-00-310101-8", "9784003101018"],
    ["４－００－３１０１０１－４", "9784003101018"],
    ["4003101014", "9784003101018"],
    ["080442957X", "9780804429573"],
    ["080442957x", "9780804429573"],
    ["9791034728398", "9791034728398"],
    [" 978 4003101018 ", "9784003101018"],
  ])("T-2-3: %s を %s にする", (input, expected) => expect(toIsbn13(input)).toBe(expected));

  it.each(["9784003101019", "4003101015", "1920193004107", "978400310101", "", "abc", "X003101014", "97840031010188"])(
    "T-2-4: %s は正しくない",
    (input) => expect(toIsbn13(input)).toBeNull(),
  );
});

describe("日付", () => {
  it("T-2-8: 日本時間0:30は当日、前日の23:59は前日になる", () => {
    expect(tokyoDate(Date.parse("2027-01-01T15:30:00Z"))).toBe("2027-01-02");
    expect(tokyoDate(Date.parse("2027-01-01T14:59:59Z"))).toBe("2027-01-01");
  });
  it("実在しない日付を認めない", () => {
    expect(isDate("2028-02-29")).toBe(true);
    for (const value of ["2027-02-29", "2027-13-01", "2027-1-1", "2027-01-01T00:00:00Z", "0000-00-00"]) expect(isDate(value), value).toBe(false);
  });
});

it("T-2-10: 全角・半角、空白、大文字小文字の違いをなくす", () => {
  expect(normalizeTitle("Ｏｎｅ　Ｐｉｅｃｅ １")).toBe(normalizeTitle("ONE PIECE1"));
  expect(normalizeTitle("ﾊﾟﾝ")).toBe("パン");
});

describe("parseBook", () => {
  const base = { title: " 書名 ", recorded_on: "2027-01-01" };
  it("空白を除き、空の任意項目をnullにする", () => {
    expect(parseBook({ ...base, authors: "  ", isbn13: "4-00-310101-4", publisher: " 岩波書店 " })).toEqual({
      ok: true,
      value: { title: "書名", authors: null, isbn13: "9784003101018", recorded_on: "2027-01-01", publisher: "岩波書店", format: null, kind: null, metadata_source: "manual" },
    });
  });
  it.each([
    null, [], "x",
    { ...base, title: "　 " },
    { ...base, title: 1 },
    { ...base, isbn13: "9784003101019" },
    { ...base, recorded_on: "2027-02-30" },
    { title: "x" },
    { ...base, metadata_source: "unknown" },
  ])("T-2-7: 不正な入力を拒否する %#", (input) => expect(parseBook(input).ok).toBe(false));
});
