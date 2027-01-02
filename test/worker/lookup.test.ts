import { describe, expect, it, vi } from "vitest";
import type { LookupResponse } from "../../src/shared/api";
import { formatAuthor, parseNdlResponse } from "../../src/worker/lookup/ndl";
import authors from "../fixtures/ndl/authors.xml?raw";
import cinii from "../fixtures/ndl/cinii.xml?raw";
import multiple from "../fixtures/ndl/multiple.xml?raw";
import none from "../fixtures/ndl/none.xml?raw";
import { login, request } from "./helpers";

describe("NDLの応答の整形", () => {
  it("複数の著者をつなぎ、生没年を除く", () => {
    expect(parseNdlResponse(authors, "9784798501789")).toEqual([
      { title: "アフリカの老人 : 老いの制度と力をめぐる民族誌", authors: "田川 玄 / 慶田 勝彦 / 花渕 馨也", publisher: "九州大学出版会" },
    ]);
    expect(parseNdlResponse(cinii, "9784796701495")[0]?.authors).toBe("Garfinkel Harold / 山田 富秋 / 好井 裕明 / 山崎 敬一");
  });

  it("T-2-11: 複数の候補に巻次を付け、国立国会図書館の蔵書を先に並べる", () => {
    const candidates = parseNdlResponse(multiple, "9784088725093");
    expect(candidates).toHaveLength(3);
    expect(candidates[0]).toEqual({ title: "One piece 巻1", authors: "尾田 栄一郎", publisher: "集英社" });
  });

  it("同じ内容の候補をまとめ、ISBNが違う候補を除く", () => {
    const item = multiple.match(/<item>.*?<\/item>/s)![0];
    expect(parseNdlResponse(multiple.replace(item, item + item), "9784088725093")).toHaveLength(3);
    expect(parseNdlResponse(multiple, "9784003101018")).toEqual([]);
    expect(parseNdlResponse(none, "9784123456780")).toEqual([]);
  });

  it.each(["", "<html></html>", multiple.slice(0, 3000)])("不正なXMLはエラーにする %#", (xml) => {
    expect(() => parseNdlResponse(xml, "9784088725093")).toThrow();
  });

  it.each([
    ["夏目, 漱石, 1867-1916", "夏目 漱石"],
    ["村上, 春樹, 1949-", "村上 春樹"],
    ["尾田/栄一郎", "尾田 栄一郎"],
    ["国立国会図書館", "国立国会図書館"],
    ["A, B, C", "A, B, C"],
  ])("%s → %s", (input, expected) => expect(formatAuthor(input)).toBe(expected));

  // 長さの2乗で時間がかかる書き方だと、時間切れになる
  it("異常に長い応答でも、すぐに解析を終える", () => {
    const long = (text: string) => text.repeat(250_000 / text.length);
    expect(formatAuthor(`a,${long(" ")}b`)).toBe("a b");
    const rss = (items: string) => `<openSearch:totalResults>1</openSearch:totalResults>${items}</rss>`;
    for (const part of ["<item>", "<item><dc:title ", "<item></item>"]) expect(parseNdlResponse(rss(long(part)), "9784088725093")).toEqual([]);
  });
});

describe("/api/lookup", () => {
  async function run(mock: (url: string) => Promise<Response>, isbn = "4-08-872509-3") {
    const cookie = (await login()).cookie!;
    vi.restoreAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((input) => mock(String(input)));
    return { response: await request(`/api/lookup?isbn=${isbn}`, { headers: { Cookie: cookie } }), fetchMock };
  }

  it("ISBN-13に直して1回だけ問い合わせる", async () => {
    const { response, fetchMock } = await run(async () => new Response(multiple));
    expect((await response.json<LookupResponse>()).candidates).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toBe("https://ndlsearch.ndl.go.jp/api/opensearch?isbn=9784088725093&cnt=10");
  });

  it("T-2-5: 見つからなければ空の候補を返す", async () => {
    const { response } = await run(async () => new Response(none), "9784123456784");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ candidates: [] });
  });

  it("T-2-6: すぐに失敗したときは1回だけ再試行し、それでも失敗なら502を返す", async () => {
    const { response, fetchMock } = await run(async () => new Response("busy", { status: 503 }));
    expect(response.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("T-2-6: 応答が大きすぎれば、途中で読むのをやめて502を返す", async () => {
    let sent = 0;
    const endless = () => new ReadableStream({ pull: (c) => { sent += 65_536; c.enqueue(new Uint8Array(65_536).fill(32)); } });
    const { response } = await run(async () => new Response(endless()));
    expect(response.status).toBe(502);
    expect(sent).toBeLessThan(2_000_000);
  });

  it("T-2-6: 時間がかかって失敗したときは再試行しない", async () => {
    const start = Date.now();
    const { response, fetchMock } = await run(async () => {
      vi.spyOn(Date, "now").mockReturnValue(start + 31_000);
      throw new DOMException("timed out", "TimeoutError");
    });
    expect(response.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("不正なISBNでは問い合わせない", async () => {
    const { response, fetchMock } = await run(async () => new Response(none), "1920193004107");
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
