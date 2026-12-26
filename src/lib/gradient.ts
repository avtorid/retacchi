import { clamp, hexToRgb, mix } from "./color";
import type { Gradient, Settings, Stop } from "./types";

export const MAX_STOPS = 8;
export const MIN_STOPS = 2;

let nextId = 1;
export const makeStop = (color: string, pos: number): Stop => ({ id: nextId++, color, pos });

/** Spreads a list of colors evenly from 0 to 100. */
export const stopsFrom = (colors: string[]): Stop[] =>
  colors.map((color, i) => makeStop(color, Math.round((i / (colors.length - 1)) * 100)));

export const sortStops = (stops: Stop[]): Stop[] => [...stops].sort((a, b) => a.pos - b.pos);

export function colorAt(stops: Stop[], pos: number): string {
  const sorted = sortStops(stops);
  if (pos <= sorted[0].pos) return sorted[0].color;
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    if (pos <= b.pos) return b.pos === a.pos ? b.color : mix(a.color, b.color, (pos - a.pos) / (b.pos - a.pos));
  }
  return sorted[sorted.length - 1].color;
}

/** Position in the middle of the widest gap, where a new color changes the blend the least. */
export function widestGap(stops: Stop[]): number {
  const sorted = sortStops(stops);
  let best = { size: sorted[0].pos, at: 0 };
  for (let i = 1; i < sorted.length; i++) {
    const size = sorted[i].pos - sorted[i - 1].pos;
    if (size > best.size) best = { size, at: Math.round(sorted[i - 1].pos + size / 2) };
  }
  const tail = 100 - sorted[sorted.length - 1].pos;
  if (tail > best.size) best = { size: tail, at: 100 };
  return best.at;
}

const BLEND_STEPS = 10;

/**
 * Canvas and older CSS blend in sRGB, which muddies the middle of a gradient.
 * Filling in OKLab steps between each pair of colors keeps the blend clean.
 */
export function denseStops(stops: Stop[]): { color: string; pos: number }[] {
  const sorted = sortStops(stops);
  const out: { color: string; pos: number }[] = [{ color: sorted[0].color, pos: sorted[0].pos }];
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    if (b.pos > a.pos) {
      for (let k = 1; k < BLEND_STEPS; k++) {
        const t = k / BLEND_STEPS;
        out.push({ color: mix(a.color, b.color, t), pos: a.pos + (b.pos - a.pos) * t });
      }
    }
    out.push({ color: b.color, pos: b.pos });
  }
  return out;
}

const pct = (n: number): string => `${Number(n.toFixed(2))}%`;

function cssFrom(g: Gradient, list: string, blend = ""): string {
  switch (g.kind) {
    case "linear":
      return `linear-gradient(${g.angle}deg${blend}, ${list})`;
    case "radial":
      return `radial-gradient(circle at ${pct(g.cx)} ${pct(g.cy)}${blend}, ${list})`;
    case "conic":
      return `conic-gradient(from ${g.angle}deg at ${pct(g.cx)} ${pct(g.cy)}${blend}, ${list})`;
  }
}

const stopList = (g: Gradient, stops: { color: string; pos: number }[]): string => {
  const scale = g.kind === "radial" ? g.size / 100 : 1;
  return stops.map((s) => `${s.color} ${pct(s.pos * scale)}`).join(", ");
};

/** CSS for on-screen swatches. Looks the same as the canvas output. */
export const cssPreview = (g: Gradient): string => cssFrom(g, stopList(g, denseStops(g.stops)));

/** Left-to-right strip for the color stop editor, inset so each color sits right under its handle. */
export function cssStrip(stops: Stop[], inset: number): string {
  const list = denseStops(stops).map(
    (s) => `${s.color} calc(${inset}px + (100% - ${inset * 2}px) * ${Number((s.pos / 100).toFixed(4))})`,
  );
  return `linear-gradient(90deg, ${list.join(", ")})`;
}

/** Clean CSS to paste into a stylesheet, with a plain fallback line for older browsers. */
export function cssCode(s: Settings): string {
  if (s.fill === "solid") return `background: ${s.solid};`;
  const list = stopList(s.gradient, sortStops(s.gradient.stops));
  return `background: ${cssFrom(s.gradient, list)};\nbackground: ${cssFrom(s.gradient, list, " in oklab")};`;
}

/** The same gradient as a canvas fill, using CSS geometry so both always match. */
export function canvasGradient(ctx: CanvasRenderingContext2D, g: Gradient, w: number, h: number): CanvasGradient {
  const x = (g.cx / 100) * w;
  const y = (g.cy / 100) * h;
  let fill: CanvasGradient;

  if (g.kind === "radial") {
    const reach = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
    fill = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, (reach * g.size) / 100));
  } else if (g.kind === "conic" && "createConicGradient" in ctx) {
    fill = ctx.createConicGradient(((g.angle - 90) * Math.PI) / 180, x, y);
  } else {
    const a = (g.angle * Math.PI) / 180;
    const half = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2;
    const dx = Math.sin(a) * half;
    const dy = -Math.cos(a) * half;
    fill = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
  }

  for (const s of denseStops(g.stops)) fill.addColorStop(clamp(s.pos / 100, 0, 1), s.color);
  return fill;
}

const RAMP = 4096;

/**
 * Renders the gradient pixel by pixel for export. Browsers add dithering noise to canvas
 * gradients, which looks no different but makes the saved file several times larger.
 */
export async function rasterGradient(g: Gradient, w: number, h: number, breathe: () => Promise<void>): Promise<ImageData> {
  const ramp = new Uint8Array(RAMP * 3);
  for (let i = 0; i < RAMP; i++) ramp.set(hexToRgb(colorAt(g.stops, (i / (RAMP - 1)) * 100)), i * 3);

  const image = new ImageData(w, h);
  const { data } = image;
  const cx = (g.cx / 100) * w;
  const cy = (g.cy / 100) * h;
  const a = (g.angle * Math.PI) / 180;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  const length = Math.abs(w * sin) + Math.abs(h * cos);
  const reach = Math.max(1, (Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) * g.size) / 100);
  const turn = Math.PI * 2;

  for (let y = 0, o = 0; y < h; y++) {
    if (y % 32 === 0) await breathe();
    const py = y + 0.5;
    for (let x = 0; x < w; x++, o += 4) {
      const px = x + 0.5;
      let t: number;
      if (g.kind === "linear") t = ((px - w / 2) * sin - (py - h / 2) * cos) / length + 0.5;
      else if (g.kind === "radial") t = Math.hypot(px - cx, py - cy) / reach;
      else {
        t = (Math.atan2(px - cx, cy - py) - a) / turn;
        t -= Math.floor(t);
      }
      const i = Math.round(clamp(t, 0, 1) * (RAMP - 1)) * 3;
      data[o] = ramp[i];
      data[o + 1] = ramp[i + 1];
      data[o + 2] = ramp[i + 2];
      data[o + 3] = 255;
    }
  }
  return image;
}

export const GRADIENT_PRESETS: { name: string; colors: string[] }[] = [
  { name: "Deep fjord", colors: ["#2E3440", "#3F5878", "#5E81AC"] },
  { name: "Polar night", colors: ["#2E3440", "#4C566A"] },
  { name: "Frost", colors: ["#5E81AC", "#8FBCBB"] },
  { name: "Northern lights", colors: ["#3B5875", "#8FBCBB", "#A3BE8C"] },
  { name: "Dusk", colors: ["#4A3B5C", "#BF616A", "#D08770"] },
  { name: "Aurora", colors: ["#B48EAD", "#D08770", "#EBCB8B"] },
  { name: "Ember", colors: ["#6E2A35", "#E05745"] },
  { name: "Snow", colors: ["#FFFFFF", "#D8DEE9"] },
];
