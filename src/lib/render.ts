import { canvasGradient, rasterGradient } from "./gradient";
import type { Box, Logo } from "./logo";
import { canEncodePng, encodePng } from "./png";
import type { Format, Settings } from "./types";

export const MAX_SIDE = 8192;
export const MIN_SIDE = 16;

const MIME: Record<Format, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

export interface Layout {
  /** Canvas size, in the logo's own pixels. */
  w: number;
  h: number;
  /** Where the logo sits on the canvas. */
  x: number;
  y: number;
  /** The part of the source image being placed. */
  src: Box;
  radius: number;
}

export function computeLayout(logo: Pick<Logo, "width" | "height" | "bounds">, s: Settings): Layout {
  const src = s.trim ? logo.bounds : { x: 0, y: 0, w: logo.width, h: logo.height };
  const pad = Math.round((Math.max(src.w, src.h) * s.padding) / 100);
  let w = src.w + pad * 2;
  let h = src.h + pad * 2;

  if (s.shape === "square") {
    w = h = Math.max(w, h);
  } else if (s.shape === "circle") {
    // Use the diagonal so the logo's corners always stay inside the circle.
    w = h = Math.ceil(Math.hypot(src.w, src.h)) + pad * 2;
  } else if (s.shape === "wide") {
    w = Math.max(w, Math.ceil((h * 16) / 9));
    h = Math.round((w * 9) / 16);
  }

  return {
    w,
    h,
    x: Math.round((w - src.w) / 2),
    y: Math.round((h - src.h) / 2),
    src,
    radius: s.shape === "circle" ? w / 2 : (Math.min(w, h) * s.radius) / 100,
  };
}

/** Final pixel size after the optional width setting, kept within what browsers can export. */
export function outputSize(layout: Layout, width: number | null): { w: number; h: number } {
  const wanted = width ?? layout.w;
  const k = Math.min(wanted / layout.w, MAX_SIDE / layout.w, MAX_SIDE / layout.h);
  return { w: Math.max(1, Math.round(layout.w * k)), h: Math.max(1, Math.round(layout.h * k)) };
}

export function fillBackground(ctx: CanvasRenderingContext2D, s: Settings, w: number, h: number): void {
  ctx.fillStyle = s.fill === "solid" ? s.solid : canvasGradient(ctx, s.gradient, w, h);
  ctx.fillRect(0, 0, w, h);
}

function roundedPath(ctx: CanvasRenderingContext2D, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(w, 0, w, h, r);
  ctx.arcTo(w, h, 0, h, r);
  ctx.arcTo(0, h, 0, 0, r);
  ctx.arcTo(0, 0, w, 0, r);
  ctx.closePath();
}

/**
 * Halves the logo step by step until it is close to its final size. One big jump skips pixels
 * in some browsers and leaves small exports looking ragged.
 */
function stepDown(source: CanvasImageSource, from: Box, scale: number): { source: CanvasImageSource; from: Box } {
  while (scale < 0.5 && from.w > 2 && from.h > 2) {
    const half = document.createElement("canvas");
    half.width = Math.ceil(from.w / 2);
    half.height = Math.ceil(from.h / 2);
    const ctx = half.getContext("2d");
    if (!ctx) break;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, from.x, from.y, from.w, from.h, 0, 0, half.width, half.height);
    source = half;
    from = { x: 0, y: 0, w: half.width, h: half.height };
    scale *= 2;
  }
  return { source, from };
}

/** Above this many pixels, exports use the browser's faster built-in rendering and encoding. */
const FINE_LIMIT = 24_000_000;

/** Lets the page handle input during long jobs, and stops them when they are no longer needed. */
function breather(signal?: AbortSignal): () => Promise<void> {
  let started = performance.now();
  return async () => {
    if (performance.now() - started < 12) return;
    await new Promise((resolve) => setTimeout(resolve));
    signal?.throwIfAborted();
    started = performance.now();
  };
}

interface PaintOptions {
  /** Use the full-size source instead of the preview copy. */
  fullSize?: boolean;
  /** Background rendered ahead of time. */
  background?: ImageData;
}

/** Draws the finished image. Preview, examples, and export all go through here. */
export function paint(
  ctx: CanvasRenderingContext2D,
  logo: Logo,
  s: Settings,
  w: number,
  h: number,
  { fullSize = false, background }: PaintOptions = {},
): void {
  const layout = computeLayout(logo, s);
  const kx = w / layout.w;
  const ky = h / layout.h;
  const radius = Math.min(layout.radius * kx, w / 2, h / 2);
  const k = fullSize ? 1 : logo.previewScale;
  const full: Box = { x: layout.src.x * k, y: layout.src.y * k, w: layout.src.w * k, h: layout.src.h * k };
  const { source, from } =
    fullSize && !logo.isVector
      ? stepDown(logo.image, full, kx)
      : { source: fullSize ? logo.image : logo.preview, from: full };

  ctx.clearRect(0, 0, w, h);
  if (background) ctx.putImageData(background, 0, 0);
  else fillBackground(ctx, s, w, h);
  if (radius > 0) {
    ctx.globalCompositeOperation = "destination-in";
    roundedPath(ctx, w, h, radius);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }

  ctx.save();
  if (radius > 0) {
    roundedPath(ctx, w, h, radius);
    ctx.clip();
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    source,
    from.x,
    from.y,
    from.w,
    from.h,
    layout.x * kx,
    layout.y * ky,
    layout.src.w * kx,
    layout.src.h * ky,
  );
  ctx.restore();

  if (s.format === "jpg") {
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
  }
}

export async function renderFile(logo: Logo, s: Settings, signal?: AbortSignal): Promise<Blob> {
  const { w, h } = outputSize(computeLayout(logo, s), s.width);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const fine = w * h <= FINE_LIMIT;
  const ctx = canvas.getContext("2d", { willReadFrequently: fine });
  if (!ctx) throw new Error("No canvas");
  const breathe = breather(signal);
  const background = fine && s.fill === "gradient" ? await rasterGradient(s.gradient, w, h, breathe) : undefined;
  paint(ctx, logo, s, w, h, { fullSize: true, background });
  if (s.format === "png" && fine && canEncodePng) return encodePng(ctx.getImageData(0, 0, w, h), breathe);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, MIME[s.format], 0.92));
  if (!blob) throw new Error("Export failed");
  return blob;
}

export const outputName = (logo: Logo, format: Format): string =>
  `${logo.name.replace(/\.[^.]+$/, "") || "logo"}-background.${format}`;

/** Safari can show WebP but can't save it, so the option only appears where it works. */
export const canSaveWebp: boolean = (() => {
  try {
    return document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
})();
