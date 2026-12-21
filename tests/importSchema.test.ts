import { describe, expect, it } from "vitest";
import { MAX_ROWS, normalizeStem, parseImport, type ParsedRow } from "../src/lib/admin/importSchema";

const base = { subject: "বিষয়", chapter: 1, stem_bn: "একটি প্রশ্ন?", options: ["ক", "খ", "গ", "ঘ"], correct: 2 };
const rows = (x: unknown) => { const r = parseImport(JSON.stringify(x)); if ("fatal" in r) throw new Error(r.fatal); return r.rows; };
const errs = (r: ParsedRow[]) => r.flatMap((x) => x.errors);

describe("parseImport", () => {
  it("accepts a bare array and the {questions} wrapper, defaulting provenance", () => {
    expect(rows([base])[0].item?.provenance).toBe("admin_curated");
    expect(rows({ questions: [base] })).toHaveLength(1);
  });
  it("rejects invalid JSON, wrong shape, empty and oversized input", () => {
    expect("fatal" in parseImport("{oops")).toBe(true);
    expect("fatal" in parseImport('{"a":1}')).toBe(true);
    expect("fatal" in parseImport("[]")).toBe(true);
    expect("fatal" in parseImport(JSON.stringify(Array(MAX_ROWS + 1).fill(base)))).toBe(true);
  });
  it("validates rows independently so one bad row does not hide good ones", () => {
    const r = rows([base, { ...base, options: ["ক"] }, base]);
    expect(r.map((x) => x.errors.length > 0)).toEqual([false, true, false]);
  });
  it("requires correct to point at an existing option", () => {
    expect(errs(rows([{ ...base, correct: 5 }])).join()).toContain("correct");
    expect(errs(rows([{ ...base, correct: 0 }])).length).toBeGreaterThan(0);
  });
  it("never allows fabricated provenance", () => {
    expect(errs(rows([{ ...base, provenance: "board_exact" }])).join()).toContain("board");
    expect(errs(rows([{ ...base, provenance: "board_style", board: "ঢাকা", year: 2020 }])).join()).toContain("board_exact");
    expect(errs(rows([{ ...base, provenance: "board_exact", board: "ঢাকা", year: 2020 }]))).toEqual([]);
  });
  it("rejects rationale keys that match no option and blank options", () => {
    expect(errs(rows([{ ...base, rationales: { "9": "x" } }])).length).toBeGreaterThan(0);
    expect(errs(rows([{ ...base, options: ["ক", " "] }])).length).toBeGreaterThan(0);
  });
});

describe("normalizeStem", () => {
  it("treats punctuation and spacing differences as the same stem", () => {
    expect(normalizeStem("আলোর  প্রতিফলন কী?")).toBe(normalizeStem("আলোর প্রতিফলন কী"));
  });
});
