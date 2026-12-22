import { describe, expect, it } from "vitest";
import { compareVersions } from "../src/lib/curriculum/compare";

describe("compareVersions", () => {
  it("follows lineage and reports added, removed and changed", () => {
    const before = [
      { id: "a", origin_chapter_id: null, number: 1, name_bn: "গতি", topics: ["বেগ"] },
      { id: "b", origin_chapter_id: null, number: 2, name_bn: "বল", topics: [] },
    ];
    const after = [
      { id: "c", origin_chapter_id: "a", number: 1, name_bn: "গতি", topics: ["বেগ", "ত্বরণ"] },
      { id: "d", origin_chapter_id: null, number: 3, name_bn: "কাজ", topics: [] },
    ];
    const r = compareVersions(before, after);
    expect(r.added).toEqual(["অধ্যায় 3: কাজ"]);
    expect(r.removed).toEqual(["অধ্যায় 2: বল"]);
    expect(r.changed).toEqual(["গতি — নতুন টপিক: ত্বরণ"]);
  });
  it("reports nothing for an untouched clone", () => {
    const a = [{ id: "a", origin_chapter_id: null, number: 1, name_bn: "গতি", topics: ["বেগ"] }];
    expect(compareVersions(a, [{ ...a[0], id: "z", origin_chapter_id: "a" }])).toEqual({ added: [], removed: [], changed: [] });
  });
});
