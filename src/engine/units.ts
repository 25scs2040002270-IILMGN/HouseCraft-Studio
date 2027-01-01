import type { Unit } from "@/types/cad";

export const MM_PER_UNIT: Record<Unit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  ft: 304.8,
};

export const UNIT_LABELS: Record<Unit, string> = {
  ft: "Feet (ft)",
  in: "Inches (in)",
  mm: "Millimetres (mm)",
  cm: "Centimetres (cm)",
  m: "Metres (m)",
};

export function toMillimetres(value: number, unit: Unit): number {
  return value * MM_PER_UNIT[unit];
}

export function fromMillimetres(mm: number, unit: Unit): number {
  return mm / MM_PER_UNIT[unit];
}

export function convertUnit(value: number, from: Unit, to: Unit): number {
  if (from === to) return value;
  return fromMillimetres(toMillimetres(value, from), to);
}

/**
 * Parses architectural & metric numeric inputs into millimetres.
 * Supports:
 *  - Compound feet/inches: `12'6"`, `12' 6.5"`, `12ft 6in`, `10'-4"`
 *  - Single unit suffix: `12ft`, `12 feet`, `12'`, `144in`, `144"`, `3.5m`, `350cm`, `3500mm`
 *  - Bare numbers: `12` -> interpreted in `defaultUnit`
 */
export function parseDimensionInput(
  raw: string,
  defaultUnit: Unit
): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  // Compound feet + inches: e.g. 12' 6", 12'6.5", 12'-6", 12ft 6in
  const compoundMatch = trimmed.match(
    /^(-?\d+(?:\.\d+)?)\s*(?:'|ft|feet|foot)\s*[-\s]?\s*(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)?$/
  );
  if (compoundMatch) {
    const feet = parseFloat(compoundMatch[1]);
    const inches = parseFloat(compoundMatch[2]);
    if (Number.isNaN(feet) || Number.isNaN(inches)) return null;
    const sign = feet < 0 ? -1 : 1;
    return sign * (Math.abs(feet) * MM_PER_UNIT.ft + inches * MM_PER_UNIT.in);
  }

  // Single value with optional unit
  const singleMatch = trimmed.match(
    /^(-?\d+(?:\.\d+)?)\s*('|ft|feet|foot|"|in|inch|inches|mm|millimetres|millimeters|cm|centimetres|centimeters|m|metres|meters)?$/
  );
  if (!singleMatch) return null;

  const num = parseFloat(singleMatch[1]);
  if (Number.isNaN(num) || !Number.isFinite(num)) return null;

  const unitToken = singleMatch[2];
  if (!unitToken) {
    return toMillimetres(num, defaultUnit);
  }

  if (unitToken === "'" || unitToken === "ft" || unitToken === "feet" || unitToken === "foot") {
    return toMillimetres(num, "ft");
  }
  if (unitToken === '"' || unitToken === "in" || unitToken === "inch" || unitToken === "inches") {
    return toMillimetres(num, "in");
  }
  if (unitToken === "mm" || unitToken === "millimetres" || unitToken === "millimeters") {
    return toMillimetres(num, "mm");
  }
  if (unitToken === "cm" || unitToken === "centimetres" || unitToken === "centimeters") {
    return toMillimetres(num, "cm");
  }
  if (unitToken === "m" || unitToken === "metres" || unitToken === "meters") {
    return toMillimetres(num, "m");
  }

  return null;
}

function cleanZero(val: number): number {
  return Math.abs(val) < 1e-6 ? 0 : val;
}

export function getDefaultPrecision(unit: Unit): number {
  switch (unit) {
    case "mm":
      return 0;
    case "cm":
      return 1;
    case "m":
      return 3;
    case "in":
      return 2;
    case "ft":
      return 2;
  }
}

export function formatDimension(
  mm: number,
  unit: Unit,
  precision?: number
): string {
  const val = cleanZero(fromMillimetres(mm, unit));
  const dec = precision ?? getDefaultPrecision(unit);
  return `${val.toFixed(dec)} ${unit}`;
}

export function formatDimensionValue(
  mm: number,
  unit: Unit,
  precision?: number
): string {
  const val = cleanZero(fromMillimetres(mm, unit));
  const dec = precision ?? getDefaultPrecision(unit);
  return val.toFixed(dec);
}

export function formatFeetInches(mm: number): string {
  const sign = mm < 0 ? "-" : "";
  const totalInches = Math.abs(mm) / MM_PER_UNIT.in;
  let feet = Math.floor(totalInches / 12);
  let inches = totalInches - feet * 12;
  if (inches >= 11.995) {
    feet += 1;
    inches = 0;
  }
  const inchStr = inches.toFixed(1).replace(/\.0$/, "");
  return `${sign}${feet}' ${inchStr}"`;
}

export function formatArea(sqMm: number, unit: Unit): string {
  const absSqMm = Math.abs(sqMm);
  if (unit === "ft" || unit === "in") {
    const sqFt = absSqMm / (MM_PER_UNIT.ft * MM_PER_UNIT.ft);
    return `${sqFt.toFixed(2)} sq ft`;
  }
  if (unit === "mm" && absSqMm < 10000) {
    return `${absSqMm.toFixed(0)} mm²`;
  }
  if (unit === "cm" && absSqMm < 100000) {
    const sqCm = absSqMm / (MM_PER_UNIT.cm * MM_PER_UNIT.cm);
    return `${sqCm.toFixed(1)} cm²`;
  }
  const sqM = absSqMm / (MM_PER_UNIT.m * MM_PER_UNIT.m);
  return `${sqM.toFixed(2)} m²`;
}

export function getDefaultGridForUnit(unit: Unit): {
  gridSpacingMm: number;
  majorGridEvery: number;
} {
  switch (unit) {
    case "ft":
      return { gridSpacingMm: 304.8, majorGridEvery: 4 }; // 1 ft minor, 4 ft major
    case "in":
      return { gridSpacingMm: 25.4, majorGridEvery: 12 }; // 1 in minor, 1 ft major
    case "mm":
      return { gridSpacingMm: 100, majorGridEvery: 10 }; // 100 mm minor, 1000 mm major
    case "cm":
      return { gridSpacingMm: 100, majorGridEvery: 10 }; // 10 cm minor, 100 cm major
    case "m":
      return { gridSpacingMm: 500, majorGridEvery: 2 }; // 0.5 m minor, 1 m major
  }
}
