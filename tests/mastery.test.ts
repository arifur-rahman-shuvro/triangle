import { describe, expect, it } from "vitest";
import { level } from "../src/lib/student/mastery";

describe("level", () => {
  it("shows no percentage below 5 answers", () => expect(level(4, 0, 1).percent).toBeNull());
  it("marks weak below 60%", () => expect(level(5, 2, 1).label).toContain("দুর্বল"));
  it("needs two separate days for mastery", () => {
    expect(level(10, 10, 1).label).toBe("চলমান");
    expect(level(10, 8, 2).label).toContain("আয়ত্তে");
  });
});
