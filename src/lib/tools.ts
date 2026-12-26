import { stopsFrom } from "./gradient";
import type { SampleId } from "./samples";
import type { Gradient, Settings } from "./types";

const makeGradient = (colors: string[], rest: Partial<Omit<Gradient, "stops">> = {}): Gradient => ({
  kind: "linear",
  angle: 135,
  cx: 50,
  cy: 50,
  size: 100,
  ...rest,
  stops: stopsFrom(colors),
});

export const defaultSettings = (): Settings => ({
  fill: "solid",
  solid: "#2E3440",
  gradient: makeGradient(["#2E3440", "#3F5878", "#5E81AC"]),
  shape: "original",
  padding: 12,
  radius: 0,
  trim: false,
  format: "png",
  width: null,
});

export interface Tool {
  slug: string;
  name: string;
  /** Sentence under the page title. */
  intro: string;
  /** Short line in the tool list. */
  summary: string;
  sample: SampleId;
  preset: () => Partial<Settings>;
}

export const TOOL_GROUPS: { title: string; tools: Tool[] }[] = [
  {
    title: "Backgrounds",
    tools: [
      {
        slug: "add-logo-background",
        name: "Logo Background Adder",
        intro: "Put a solid color or gradient behind a transparent PNG logo, then download the result.",
        summary: "Solid color or gradient behind a logo",
        sample: "retacchi",
        preset: () => ({ solid: "#211B20" }),
      },
      {
        slug: "gradient-logo-background",
        name: "Gradient Background Maker",
        intro: "Blend up to eight colors behind your logo with a linear, radial, or conic gradient.",
        summary: "Two to eight colors, three gradient types",
        sample: "loaf",
        preset: () => ({ fill: "gradient", gradient: makeGradient(["#4A3B5C", "#BF616A", "#D08770"], { angle: 120 }) }),
      },
      {
        slug: "add-logo-padding",
        name: "Logo Padding Adder",
        intro: "Give a tightly cropped logo some breathing room without resizing the logo itself.",
        summary: "Breathing room around a tight crop",
        sample: "skerry",
        preset: () => ({ padding: 30, trim: true }),
      },
    ],
  },
  {
    title: "Shapes",
    tools: [
      {
        slug: "round-logo",
        name: "Round Logo Maker",
        intro: "Fit your logo inside a filled circle for avatars and profile pictures. The corners stay transparent.",
        summary: "Filled circle for avatars",
        sample: "sail",
        preset: () => ({ shape: "circle", solid: "#476B99", padding: 6 }),
      },
      {
        slug: "square-logo",
        name: "Square Logo Maker",
        intro: "Center your logo on a square background that fits directories, marketplaces, and social profiles.",
        summary: "Even square for profiles and listings",
        sample: "moraine",
        preset: () => ({ shape: "square", solid: "#ECEFF4", padding: 14 }),
      },
      {
        slug: "app-icon",
        name: "App Icon Maker",
        intro: "Place your mark on a rounded 1024 px square. Set corners to 0 if the store rounds them for you.",
        summary: "1024 px square with rounded corners",
        sample: "sail",
        preset: () => ({
          fill: "gradient",
          gradient: makeGradient(["#6C94BE", "#4C6C96", "#2E3440"], { kind: "radial", cx: 32, cy: 22, size: 110 }),
          shape: "square",
          radius: 22,
          padding: 20,
          width: 1024,
        }),
      },
      {
        slug: "logo-banner",
        name: "Logo Banner Maker",
        intro: "Center your logo on a 16:9 background for slides, video thumbnails, and link previews.",
        summary: "16:9 for slides and thumbnails",
        sample: "loaf",
        preset: () => ({
          fill: "gradient",
          gradient: makeGradient(["#4A3B5C", "#BF616A", "#D08770"], { angle: 120 }),
          shape: "wide",
          padding: 22,
          width: 1920,
        }),
      },
    ],
  },
  {
    title: "Convert",
    tools: [
      {
        slug: "png-to-jpg",
        name: "PNG to JPG Converter",
        intro: "Fill the transparent areas first, then save a JPG. No black boxes where the background used to be.",
        summary: "Fills transparency, then saves a JPG",
        sample: "moraine",
        preset: () => ({ solid: "#FFFFFF", format: "jpg", padding: 0 }),
      },
      {
        slug: "png-to-webp",
        name: "PNG to WebP Converter",
        intro: "Add a background and save a WebP, which is usually a smaller file for websites.",
        summary: "Usually a smaller file for the web",
        sample: "skerry",
        preset: () => ({ format: "webp", padding: 8 }),
      },
    ],
  },
];

export const TOOLS: Tool[] = TOOL_GROUPS.flatMap((g) => g.tools);
export const HOME = TOOLS[0];
export const toolBySlug = (slug: string): Tool | undefined => TOOLS.find((t) => t.slug === slug);

/** Starts from the defaults, keeps the colors already picked, then applies what this tool is for. */
export function settingsFor(tool: Tool, current?: Settings): Settings {
  const base = defaultSettings();
  const kept = current ? { solid: current.solid, gradient: current.gradient } : {};
  return { ...base, ...kept, ...tool.preset() };
}

/** Names what an edit changed, for grouping undo steps. Returns "" when the result is the same. */
export function describeChange(a: Settings, b: Settings): string {
  const changed: string[] = [];
  for (const key of Object.keys(b) as (keyof Settings)[]) {
    if (key !== "gradient" && a[key] !== b[key]) changed.push(key);
  }
  const { stops: from, ...g } = a.gradient;
  const { stops: to, ...h } = b.gradient;
  if (g.kind !== h.kind) changed.push("kind");
  if (g.angle !== h.angle) changed.push("angle");
  if (g.size !== h.size) changed.push("size");
  // Dragging the center moves both at once, so they count as one thing.
  if (g.cx !== h.cx || g.cy !== h.cy) changed.push("center");
  if (from.length !== to.length) changed.push("colors");
  else {
    to.forEach((s, i) => {
      if (s.color !== from[i].color) changed.push(`color ${i}`);
      if (s.pos !== from[i].pos) changed.push(`position ${i}`);
    });
  }
  return changed.join(", ");
}

/* ---------- Examples shown on the page ---------- */

export interface Example {
  id: string;
  title: string;
  body: string;
  recipe: string;
  sample: SampleId;
  settings: Settings;
}

export const EXAMPLES: Example[] = [
  {
    id: "white-logo",
    title: "Make a light logo readable",
    body: "Light logos vanish on white pages, documents, and inboxes. A solid fill travels with the file, so the logo reads the same wherever it lands.",
    recipe: "Solid #2E3440, 12% padding",
    sample: "skerry",
    settings: defaultSettings(),
  },
  {
    id: "app-icon",
    title: "Turn a mark into an icon",
    body: "A square canvas, rounded corners, and a soft radial gradient. The corners stay transparent, so the icon sits cleanly on any page.",
    recipe: "Radial, 3 colors, 22% corners",
    sample: "sail",
    settings: {
      ...defaultSettings(),
      fill: "gradient",
      gradient: makeGradient(["#6C94BE", "#4C6C96", "#2E3440"], { kind: "radial", cx: 32, cy: 22, size: 110 }),
      shape: "square",
      radius: 22,
      padding: 20,
    },
  },
  {
    id: "banner",
    title: "Blend brand colors into a banner",
    body: "Place three or more colors on a linear gradient, set the angle, and switch the canvas to 16:9 for slides and video thumbnails.",
    recipe: "Linear 120°, 3 colors, 16:9",
    sample: "loaf",
    settings: {
      ...defaultSettings(),
      fill: "gradient",
      gradient: makeGradient(["#4A3B5C", "#BF616A", "#D08770"], { angle: 120 }),
      shape: "wide",
      padding: 22,
    },
  },
  {
    id: "jpg",
    title: "Flatten a logo for JPG",
    body: "JPG can't store transparency, and some apps fill the gaps with black. Add a light background first and the export stays clean.",
    recipe: "Solid #ECEFF4, saved as JPG",
    sample: "moraine",
    settings: { ...defaultSettings(), solid: "#ECEFF4", padding: 14, format: "jpg" },
  },
];
