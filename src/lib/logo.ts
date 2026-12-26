import { colorDistance, contrast, luminance, rgbToHex, type RGB } from "./color";
import { svgUrl, type Sample } from "./samples";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A point on the logo's outline: where it sits (0 to 1), its color, and how opaque it is. */
export interface EdgePoint {
  u: number;
  v: number;
  rgb: RGB;
  alpha: number;
  lum: number;
}

export interface Logo {
  name: string;
  /** Object URL of the source, for showing the untouched logo. */
  url: string;
  image: HTMLImageElement;
  /** Smaller copy of very large files, so live preview stays fast. */
  preview: HTMLImageElement | HTMLCanvasElement;
  previewScale: number;
  width: number;
  height: number;
  bytes: number;
  isSample: boolean;
  /** SVG sources stay sharp at any size. */
  isVector: boolean;
  /** Share of the image that is see-through, 0 to 1. */
  transparency: number;
  /** The part of the image that has something in it, in pixels. */
  bounds: Box;
  palette: string[];
  edges: EdgePoint[];
  /** Which checkerboard shows this logo best. */
  checker: "light" | "dark";
}

export class LogoError extends Error {}

const PREVIEW_SIDE = 1600;
const ANALYSIS_SIDE = 700;
const VECTOR_SIDE = 1200;
const MAX_EDGES = 1200;
const OPAQUE_BELOW = 0.002;

export const isOpaque = (logo: Logo): boolean => logo.transparency <= OPAQUE_BELOW;
export const isEmpty = (logo: Logo): boolean => logo.transparency > 0.99999;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image failed to load"));
    image.src = url;
  });
}

const isSvg = (file: File): boolean => file.type === "image/svg+xml" || /\.svg$/i.test(file.name);

/** Gives an SVG a definite, generous pixel size so it exports sharp. */
async function sizeSvg(file: File): Promise<Blob> {
  const doc = new DOMParser().parseFromString(await file.text(), "image/svg+xml");
  const svg = doc.documentElement;
  if (svg.nodeName !== "svg" || doc.querySelector("parsererror")) throw new LogoError("This SVG couldn't be read. Try exporting it as a PNG.");

  const viewBox = (svg.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  const attr = (name: string) => {
    const raw = svg.getAttribute(name) ?? "";
    return raw.endsWith("%") ? NaN : parseFloat(raw);
  };
  let w = attr("width") || viewBox[2] || 300;
  let h = attr("height") || viewBox[3] || 150;
  if (!svg.hasAttribute("viewBox")) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const k = Math.max(1, VECTOR_SIDE / Math.max(w, h));
  w = Math.round(w * k);
  h = Math.round(h * k);
  svg.setAttribute("width", String(w));
  svg.setAttribute("height", String(h));
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
}

function toCanvas(image: CanvasImageSource, w: number, h: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new LogoError("Your browser couldn't open a drawing area. Reload the page and try again.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return ctx;
}

/** Contrast between an outline point and the background, as seen once the two are blended. */
export function edgeContrast(e: EdgePoint, bg: RGB, bgLum: number): number {
  if (e.alpha > 0.97) return contrast(e.lum, bgLum);
  return contrast(luminance(e.rgb.map((c, i) => c * e.alpha + bg[i] * (1 - e.alpha)) as RGB), bgLum);
}

type Analysis = Pick<Logo, "transparency" | "bounds" | "palette" | "edges" | "checker">;

function analyse(image: CanvasImageSource, width: number, height: number): Analysis {
  const scale = Math.min(1, ANALYSIS_SIDE / Math.max(width, height));
  const ctx = toCanvas(image, width * scale, height * scale);
  const { width: w, height: h } = ctx.canvas;
  const { data } = ctx.getImageData(0, 0, w, h);
  const alpha = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : data[(y * w + x) * 4 + 3]);

  // Judge "solid" against the most opaque pixel, so logos saved at half strength still work.
  let peak = 1;
  for (let i = 3; i < data.length && peak < 255; i += 4) peak = Math.max(peak, data[i]);
  const solid = peak * 0.78;
  const faint = peak * 0.24;

  let clear = 0;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  const outline: number[] = [];
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  const reach = 2;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3];
      clear += 255 - a;
      if (a > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (a < solid) continue;
      if (Math.min(alpha(x - reach, y), alpha(x + reach, y), alpha(x, y - reach), alpha(x, y + reach)) < faint) outline.push(i);
      const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.n++;
        bucket.r += data[i];
        bucket.g += data[i + 1];
        bucket.b += data[i + 2];
      } else buckets.set(key, { n: 1, r: data[i], g: data[i + 1], b: data[i + 2] });
    }
  }

  const transparency = clear / (255 * w * h);
  const empty = maxX < 0;

  // Allow one analysis pixel of slack so trimming never shaves an anti-aliased edge.
  const slack = scale < 1 ? 1 : 0;
  const x0 = empty ? 0 : Math.max(0, Math.floor((minX - slack) / scale));
  const y0 = empty ? 0 : Math.max(0, Math.floor((minY - slack) / scale));
  const x1 = empty ? width : Math.min(width, Math.ceil((maxX + 1 + slack) / scale));
  const y1 = empty ? height : Math.min(height, Math.ceil((maxY + 1 + slack) / scale));

  const edges: EdgePoint[] = [];
  if (transparency > OPAQUE_BELOW) {
    const step = Math.max(1, outline.length / MAX_EDGES);
    for (let k = 0; k < outline.length; k += step) {
      const i = outline[Math.floor(k)];
      const p = i / 4;
      const rgb: RGB = [data[i], data[i + 1], data[i + 2]];
      edges.push({
        u: ((p % w) + 0.5) / w,
        v: (Math.floor(p / w) + 0.5) / h,
        rgb,
        alpha: data[i + 3] / 255,
        lum: luminance(rgb),
      });
    }
  }

  const palette: string[] = [];
  const ranked = [...buckets.values()].sort((a, b) => b.n - a.n);
  const total = ranked.reduce((sum, b) => sum + b.n, 0);
  for (const b of ranked) {
    if (palette.length >= 6 || b.n < total * 0.012) break;
    const hex = rgbToHex([b.r / b.n, b.g / b.n, b.b / b.n]);
    if (palette.every((p) => colorDistance(p, hex) > 0.09)) palette.push(hex);
  }

  const typical = (bg: RGB) => {
    const bgLum = luminance(bg);
    const list = edges.map((e) => edgeContrast(e, bg, bgLum)).sort((a, b) => a - b);
    return list.length ? list[Math.floor(list.length / 2)] : 21;
  };
  const onLight = typical([242, 244, 248]);

  return {
    transparency,
    bounds: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
    palette,
    edges,
    checker: onLight < 2.2 && typical([72, 81, 100]) > onLight ? "dark" : "light",
  };
}

export async function loadLogo(file: File, isSample = false): Promise<Logo> {
  const imageLike = file.type.startsWith("image/") || /\.(png|webp|svg|gif|avif|jpe?g)$/i.test(file.name);
  if (!imageLike) throw new LogoError("That file isn't an image. Choose a PNG with a transparent background.");

  const url = URL.createObjectURL(isSvg(file) ? await sizeSvg(file) : file);
  try {
    const image = await loadImage(url);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) throw new Error("No size");

    const previewScale = Math.min(1, PREVIEW_SIDE / Math.max(width, height));
    const preview = previewScale < 1 ? toCanvas(image, width * previewScale, height * previewScale).canvas : image;

    return {
      name: file.name || "pasted-logo.png",
      url,
      image,
      preview,
      previewScale,
      width,
      height,
      bytes: file.size,
      isSample,
      isVector: isSvg(file),
      ...analyse(preview, width, height),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    if (error instanceof LogoError) throw error;
    throw new LogoError("This image couldn't be opened. It may be damaged, so try exporting it again.");
  }
}

/* ---------- Samples ---------- */

const sampleCache = new Map<string, Promise<Logo>>();

/** Rasterizes a sample to a real PNG and sends it through the same path as an upload. */
export function loadSample(sample: Sample): Promise<Logo> {
  const cached = sampleCache.get(sample.id);
  if (cached) return cached;
  const job = (async () => {
    const vector = await loadImage(svgUrl(sample.svg));
    const ratio = vector.naturalHeight / vector.naturalWidth;
    const { canvas } = toCanvas(vector, sample.width, sample.width * ratio);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new LogoError("The sample logo couldn't be prepared.");
    return loadLogo(new File([blob], sample.file, { type: "image/png" }), true);
  })();
  sampleCache.set(sample.id, job);
  job.catch(() => sampleCache.delete(sample.id));
  return job;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
