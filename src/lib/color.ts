export type RGB = [number, number, number];
export type LAB = [number, number, number];

export interface HSV {
  /** 0 to 360 */
  h: number;
  /** 0 to 1 */
  s: number;
  /** 0 to 1 */
  v: number;
}

export const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

/* ---------- Hex, RGB, HSV ---------- */

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(rgb: RGB): string {
  return (
    "#" +
    rgb
      .map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function hexToHsv(hex: string): HSV {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToHex({ h, s, v }: HSV): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return rgbToHex([f(5) * 255, f(3) * 255, f(1) * 255]);
}

/* ---------- Reading what people type ---------- */

let probe: CanvasRenderingContext2D | null = null;

/** Accepts hex with or without "#", plus any CSS color such as "navy" or "rgb(94 129 172)". */
export function parseColor(input: string): string | null {
  const text = input.trim();
  const hex = text.replace(/^#/, "");
  if (/^[0-9a-f]{6}$/i.test(hex)) return `#${hex.toUpperCase()}`;
  if (/^[0-9a-f]{3}$/i.test(hex)) return `#${[...hex].map((c) => c + c).join("").toUpperCase()}`;
  if (!text || text.startsWith("#")) return null;

  probe ??= document.createElement("canvas").getContext("2d");
  if (!probe) return null;
  // An invalid value leaves fillStyle untouched, so two different starting colors expose it.
  probe.fillStyle = "#000000";
  probe.fillStyle = text;
  const first = probe.fillStyle;
  probe.fillStyle = "#ffffff";
  probe.fillStyle = text;
  if (probe.fillStyle !== first) return null;
  return /^#[0-9a-f]{6}$/i.test(first) ? first.toUpperCase() : null;
}

/* ---------- Luminance and contrast (WCAG) ---------- */

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export const luminance = ([r, g, b]: RGB): number =>
  0.2126 * toLinear(r / 255) + 0.7152 * toLinear(g / 255) + 0.0722 * toLinear(b / 255);

export const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/* ---------- OKLab, for even-looking blends and lightness shifts ---------- */

export function rgbToOklab([r8, g8, b8]: RGB): LAB {
  const r = toLinear(r8 / 255);
  const g = toLinear(g8 / 255);
  const b = toLinear(b8 / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear([L, a, b]: LAB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb: RGB): boolean => rgb.every((v) => v >= -0.0005 && v <= 1.0005);

/** Converts to hex, easing off the saturation until the color fits on screen. */
export function oklabToHex([L, a, b]: LAB): string {
  let k = 1;
  let rgb = oklabToLinear([L, a, b]);
  while (!inGamut(rgb) && k > 0) {
    k -= 0.05;
    rgb = oklabToLinear([L, a * k, b * k]);
  }
  return rgbToHex(rgb.map((v) => toGamma(clamp(v, 0, 1)) * 255) as RGB);
}

export function mix(from: string, to: string, t: number): string {
  const a = rgbToOklab(hexToRgb(from));
  const b = rgbToOklab(hexToRgb(to));
  return oklabToHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}

export function colorDistance(a: string, b: string): number {
  const x = rgbToOklab(hexToRgb(a));
  const y = rgbToOklab(hexToRgb(b));
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** Same hue at a chosen lightness (0 to 1), with an optional saturation multiplier. */
export function withLightness(hex: string, lightness: number, chroma = 1): string {
  const [, a, b] = rgbToOklab(hexToRgb(hex));
  return oklabToHex([clamp(lightness, 0, 1), a * chroma, b * chroma]);
}

export const lightnessOf = (hex: string): number => rgbToOklab(hexToRgb(hex))[0];
