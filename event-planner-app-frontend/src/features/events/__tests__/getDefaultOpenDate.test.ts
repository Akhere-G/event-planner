import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultOpenDate } from "../utils";

const START = "2027-05-14";
const END = "2027-05-17";

describe("getDefaultOpenDate", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens the first day before the trip starts", () => {
    vi.setSystemTime(new Date(2027, 4, 1, 9));

    expect(getDefaultOpenDate(START, END)).toBe(START);
  });

  it.each([
    ["the first day", 14],
    ["a middle day", 16],
    ["the last day", 17],
  ])("opens today when today is %s of the trip", (_label, date) => {
    vi.setSystemTime(new Date(2027, 4, date, 9));

    expect(getDefaultOpenDate(START, END)).toBe(`2027-05-${date}`);
  });

  it("opens the first day once the trip is over", () => {
    vi.setSystemTime(new Date(2027, 5, 1, 9));

    expect(getDefaultOpenDate(START, END)).toBe(START);
  });
});
