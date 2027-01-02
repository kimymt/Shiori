import type { Candidate } from "../../shared/api";
import { toIsbn13 } from "../../shared/isbn";
import { normalizeTitle } from "../../shared/title";

// 取得方法と整形規則は docs/decisions/ADR-004-bibliographic-source.md
const ENDPOINT = "https://ndlsearch.ndl.go.jp/api/opensearch";
const NDL_CATALOG = "/books/R100000002-";
const TOTAL_MS = 30_000;
const QUICK_FAILURE_MS = 3_000;
const MAX_BYTES = 256 * 1024;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(text: string): string {
  return text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    const code = hex ? parseInt(hex, 16) : dec ? Number(dec) : null;
    if (code !== null) return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    return ENTITIES[name] ?? all;
  });
}

function texts(xml: string, tag: string): string[] {
  return [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^<>]*)?>([^<]*)</${tag}>`, "g"))]
    .map((m) => decodeXml(m[1]!).trim())
    .filter(Boolean);
}

/** 「夏目, 漱石, 1867-1916」を「夏目 漱石」にする。団体名などはそのまま残す */
export function formatAuthor(creator: string): string {
  const name = creator.replace(/,\s{0,5}(?:\d{4}\??)?\s{0,5}-\s{0,5}(?:\d{4}\??)?$/, "").trim();
  const parts = name.split(/[,/]/).map((part) => part.trim());
  return parts.length === 2 && parts.every(Boolean) ? parts.join(" ") : name;
}

export function parseNdlResponse(xml: string, isbn13: string): Candidate[] {
  if (!/<openSearch:totalResults>\d+</.test(xml) || !/<\/rss>\s*$/.test(xml)) throw new Error("unexpected NDL response");
  const found = xml.split("<item>").slice(1)
    .flatMap((part) => (part.includes("</item>") ? [part.slice(0, part.indexOf("</item>"))] : []))
    .filter((item) => texts(item, "dc:identifier").some((id) => toIsbn13(id) === isbn13))
    .flatMap((item) => {
      const title = texts(item, "dc:title")[0];
      if (!title) return [];
      const authors = [...new Set(texts(item, "dc:creator").map(formatAuthor))];
      return [{
        fromCatalog: texts(item, "link")[0]?.includes(NDL_CATALOG) ?? false,
        title: [title, texts(item, "dcndl:volume")[0]].filter(Boolean).join(" "),
        authors: authors.join(" / ") || null,
        publisher: texts(item, "dc:publisher")[0] ?? null,
      }];
    })
    .sort((a, b) => Number(b.fromCatalog) - Number(a.fromCatalog));

  const unique = new Map<string, Candidate>();
  for (const { title, authors, publisher } of found) {
    const key = [title, authors, publisher].map((v) => normalizeTitle(v ?? "")).join("\n");
    if (!unique.has(key)) unique.set(key, { title, authors, publisher });
  }
  return [...unique.values()];
}

/** Content-Lengthがない応答もあるため、届いた量で数える */
async function readText(response: Response): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body!) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error("NDL response is too large");
    chunks.push(chunk);
  }
  return new Blob(chunks).text();
}

export async function lookupNdl(isbn13: string): Promise<Candidate[]> {
  const url = `${ENDPOINT}?${new URLSearchParams({ isbn: isbn13, cnt: "10" })}`;
  const started = Date.now();
  const attempt = async () => {
    const response = await fetch(url, {
      headers: { "User-Agent": "Shiori" },
      signal: AbortSignal.timeout(TOTAL_MS - (Date.now() - started)),
    });
    if (!response.ok) throw new Error(`NDL responded ${response.status}`);
    return parseNdlResponse(await readText(response), isbn13);
  };
  try {
    return await attempt();
  } catch (error) {
    if (Date.now() - started > QUICK_FAILURE_MS) throw error; // 時間切れの後に重ねて問い合わせない
    return attempt();
  }
}
