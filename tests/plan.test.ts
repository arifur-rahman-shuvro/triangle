import { describe, expect, it } from "vitest";
import { league, studyPlan } from "../src/lib/student/plan";

const ch = (id: string, answered = 0, correct = 0) => ({ id, label: id, answered, correct });

describe("studyPlan", () => {
  it("puts weak chapters first and spreads over the weeks left", () => {
    const p = studyPlan([ch("new1"), ch("ok", 10, 9), ch("weak", 10, 2), ch("new2")], "2026-01-01", "2026-01-19")!;
    expect(p.weeks).toBe(2);
    expect(p.perWeek).toBe(2);
    expect(p.thisWeek.map((c) => c.id)).toEqual(["weak", "new1"]);
  });
  it("returns nothing once the date has passed", () => {
    expect(studyPlan([ch("a")], "2026-02-01", "2026-01-01")).toBeNull();
  });
});

describe("league", () => {
  it("names the tier and what is left to the next", () => {
    expect(league(0)).toEqual({ name: "ব্রোঞ্জ", next: { name: "রুপা", need: 300 } });
    expect(league(2000).next).toBeNull();
  });
});
