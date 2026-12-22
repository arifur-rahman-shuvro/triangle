import { describe, expect, it } from "vitest";
import { fromDhakaInput, toDhakaInput } from "../src/lib/time";

describe("Dhaka datetime input", () => {
  it("round-trips through UTC", () => {
    expect(fromDhakaInput("2026-12-25T10:30")).toBe("2026-12-25T04:30:00.000Z");
    expect(toDhakaInput("2026-12-25T04:30:00.000Z")).toBe("2026-12-25T10:30");
  });
  it("treats empty or malformed as unset", () => {
    expect(fromDhakaInput("")).toBeNull();
    expect(fromDhakaInput("tomorrow")).toBeNull();
  });
});
