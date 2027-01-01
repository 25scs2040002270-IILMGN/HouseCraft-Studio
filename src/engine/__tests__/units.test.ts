import { describe, expect, it } from "vitest";
import {
  convertUnit,
  formatArea,
  formatDimension,
  formatFeetInches,
  fromMillimetres,
  parseDimensionInput,
  toMillimetres,
} from "@/engine/units";

describe("Unit Conversion & Dimension Parsing", () => {
  it("converts accurately between mm, cm, m, in, and ft", () => {
    expect(toMillimetres(1, "ft")).toBeCloseTo(304.8, 5);
    expect(toMillimetres(12, "in")).toBeCloseTo(304.8, 5);
    expect(toMillimetres(2.5, "m")).toBeCloseTo(2500, 5);
    expect(toMillimetres(150, "cm")).toBeCloseTo(1500, 5);
    expect(fromMillimetres(304.8, "ft")).toBeCloseTo(1, 5);
    expect(convertUnit(12, "ft", "in")).toBeCloseTo(144, 5);
    expect(convertUnit(1000, "mm", "m")).toBeCloseTo(1, 5);
  });

  it("parses explicit units, compound feet-inches, and bare numbers", () => {
    expect(parseDimensionInput("12ft", "m")).toBeCloseTo(12 * 304.8, 4);
    expect(parseDimensionInput("12 feet", "mm")).toBeCloseTo(12 * 304.8, 4);
    expect(parseDimensionInput("12' 6\"", "m")).toBeCloseTo(12.5 * 304.8, 4);
    expect(parseDimensionInput("12'6\"", "mm")).toBeCloseTo(12.5 * 304.8, 4);
    expect(parseDimensionInput("3.5m", "ft")).toBeCloseTo(3500, 4);
    expect(parseDimensionInput("250cm", "ft")).toBeCloseTo(2500, 4);
    expect(parseDimensionInput("1200mm", "ft")).toBeCloseTo(1200, 4);
    expect(parseDimensionInput("36\"", "ft")).toBeCloseTo(3 * 304.8, 4);
    expect(parseDimensionInput("10", "ft")).toBeCloseTo(10 * 304.8, 4);
    expect(parseDimensionInput("abc", "ft")).toBeNull();
    expect(parseDimensionInput("", "ft")).toBeNull();
  });

  it("formats dimensions, feet-inches, and area accurately", () => {
    expect(formatDimension(12 * 304.8, "ft")).toBe("12.00 ft");
    expect(formatDimension(3500, "m")).toBe("3.500 m");
    expect(formatDimension(3500, "mm")).toBe("3500 mm");
    expect(formatFeetInches(12.5 * 304.8)).toBe("12' 6\"");
    expect(formatArea(10 * 304.8 * (12 * 304.8), "ft")).toBe("120.00 sq ft");
    expect(formatArea(4_000_000, "m")).toBe("4.00 m²");
  });
});
