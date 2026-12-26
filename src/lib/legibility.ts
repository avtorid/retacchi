import { clamp, colorDistance, hexToRgb, lightnessOf, luminance, withLightness, type RGB } from "./color";
import { edgeContrast, type Logo } from "./logo";
import { computeLayout, fillBackground } from "./render";
import type { Settings } from "./types";

export type Level = "good" | "fair" | "poor";

export interface Legibility {
  level: Level;
  /** Typical contrast between the logo's outline and the background right behind it. */
  ratio: number;
  /** Share of the outline that disappears into the background, 0 to 1. */
  lost: number;
  /** Higher is better. Used to compare candidate backgrounds. */
  score: number;
}

/** WCAG asks for 3:1 on graphics. Below about 1.6:1 an edge is effectively gone. */
const CLEAR = 3;
const LOST = 1.6;

function judge(ratios: number[]): Legibility {
  ratios.sort((a, b) => a - b);
  const n = ratios.length;
  const clear = ratios.filter((r) => r >= CLEAR).length / n;
  const lost = ratios.filter((r) => r < LOST).length / n;
  const ratio = ratios[Math.floor(n / 2)];
  const level: Level = clear >= 0.7 && lost <= 0.1 ? "good" : lost > 0.45 ? "poor" : "fair";
  return { level, ratio, lost, score: clear - lost + Math.min(ratio, 10) / 100 };
}

const isNeutral = (hex: string): boolean => {
  const rgb = hexToRgb(hex);
  return Math.max(...rgb) - Math.min(...rgb) <= 32;
};

const onSolid = (logo: Logo, hex: string): Legibility => {
  const bg = hexToRgb(hex);
  const bgLum = luminance(bg);
  return judge(logo.edges.map((e) => edgeContrast(e, bg, bgLum)));
};

let sampler: CanvasRenderingContext2D | null = null;
const SAMPLE_W = 72;

/**
 * Compares only the logo's outline with the background, because that is what makes a shape
 * readable. White text inside a blue badge, for example, never touches the background.
 */
export function measure(logo: Logo, s: Settings): Legibility | null {
  if (!logo.edges.length) return null;
  if (s.fill === "solid") return onSolid(logo, s.solid);

  const layout = computeLayout(logo, s);
  sampler ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!sampler) return null;
  const w = SAMPLE_W;
  const h = Math.max(4, Math.min(288, Math.round((w * layout.h) / layout.w)));
  sampler.canvas.width = w;
  sampler.canvas.height = h;
  fillBackground(sampler, s, w, h);
  const { data } = sampler.getImageData(0, 0, w, h);

  const ratios: number[] = [];
  for (const e of logo.edges) {
    const x = layout.x + e.u * logo.width - layout.src.x;
    const y = layout.y + e.v * logo.height - layout.src.y;
    const px = clamp(Math.floor((x / layout.w) * w), 0, w - 1);
    const py = clamp(Math.floor((y / layout.h) * h), 0, h - 1);
    const i = (py * w + px) * 4;
    const bg: RGB = [data[i], data[i + 1], data[i + 2]];
    ratios.push(edgeContrast(e, bg, luminance(bg)));
  }
  return judge(ratios);
}

/** Text-level contrast. A fix should look clearly better, not scrape past the minimum. */
const COMFORTABLE = 4.5;
const CLEAN_NEUTRALS = ["#ECEFF4", "#2E3440", "#FFFFFF", "#000000"];
/** Lightness ranges for neutral gradients: Polar Night and Snow Storm. */
const NEUTRAL_BANDS = [
  { from: 0.3, to: 0.45, chroma: 1 },
  { from: 0.89, to: 0.99, chroma: 0.4 },
];

/** Keeps the chosen hues and makes them lighter or darker, only as far as the logo needs. */
export function fixContrast(logo: Logo, s: Settings): Settings | null {
  const now = measure(logo, s);
  if (!now) return null;

  if (s.fill === "solid" && isNeutral(s.solid)) {
    // Grays have no hue to protect, and halfway grays look muddy, so go straight to a clean one.
    const neutral = CLEAN_NEUTRALS.find((hex) => onSolid(logo, hex).level === "good");
    if (neutral) return { ...s, solid: neutral };
  }
  if (s.fill === "gradient" && s.gradient.stops.every((c) => isNeutral(c.color))) {
    const levels = s.gradient.stops.map((c) => lightnessOf(c.color));
    const low = Math.min(...levels);
    const span = Math.max(...levels) - low || 1;
    for (const band of NEUTRAL_BANDS) {
      const stops = s.gradient.stops.map((c, i) => ({
        ...c,
        color: withLightness("#434C5E", band.from + ((levels[i] - low) / span) * (band.to - band.from), band.chroma),
      }));
      const settings = { ...s, gradient: { ...s.gradient, stops } };
      if (measure(logo, settings)?.level === "good") return settings;
    }
  }

  const shift = (hex: string, by: number) => {
    const target = clamp(lightnessOf(hex) + by, 0.2, 0.985);
    // Very light and very dark colors look better with a little less saturation.
    return withLightness(hex, target, target > 0.88 ? 0.7 : 1);
  };
  const shifted = (by: number): Settings =>
    s.fill === "solid"
      ? { ...s, solid: shift(s.solid, by) }
      : {
          ...s,
          gradient: { ...s.gradient, stops: s.gradient.stops.map((c) => ({ ...c, color: shift(c.color, by) })) },
        };

  let best: { settings: Settings; score: number } | null = null;
  for (let step = 1; step <= 20; step++) {
    for (const sign of [-1, 1]) {
      const settings = shifted(sign * step * 0.04);
      const result = measure(logo, settings);
      if (!result) continue;
      if (result.level === "good" && result.ratio >= COMFORTABLE) return settings;
      if (result.score > now.score + 0.08 && (!best || result.score > best.score)) best = { settings, score: result.score };
    }
  }
  return best?.settings ?? null;
}

const NEUTRALS = ["#FFFFFF", "#2E3440", "#ECEFF4"];
// Nord hues in a deep and a light version, so dark and light logos both get a full row.
const FILLERS = [
  "#3D5F8A", "#88C0D0", "#2F6066", "#EBCB8B", "#4B6B45", "#A3BE8C", "#7A3F4A", "#D8DEE9",
  "#5C4A72", "#D08770", "#8A4B34", "#B48EAD", "#4C566A", "#8FBCBB", "#5E81AC", "#BF616A",
  "#20252F", "#F5E6C8", "#3A3350", "#DDE8D5", "#2B4634", "#E8DCE8",
];

/** Even a small colored detail, like a flag or a dot, should survive a suggested background. */
const DETAIL = 0.012;

/** Backgrounds built from the logo's own hues that are known to keep it readable. */
export function suggestBackgrounds(logo: Logo, limit = 9): string[] {
  if (!logo.edges.length) return logo.palette.slice(0, limit);

  const vivid = logo.palette.filter((hex) => !isNeutral(hex));
  const fromLogo = vivid.flatMap((hex) => [
    withLightness(hex, 0.4, 0.75),
    withLightness(hex, 0.93, 0.45),
    hex,
    withLightness(hex, 0.8, 0.8),
  ]);

  const picks: string[] = [];
  const consider = (list: string[], max: number) => {
    let added = 0;
    for (const hex of list) {
      if (picks.length >= limit || added >= max) return;
      if (picks.some((p) => colorDistance(p, hex) < 0.036)) continue;
      const result = onSolid(logo, hex);
      if (result.level !== "good" || result.lost > DETAIL) continue;
      picks.push(hex);
      added++;
    }
  };
  consider(NEUTRALS, 2);
  consider(fromLogo, 5);
  consider(FILLERS, limit);
  return picks;
}
