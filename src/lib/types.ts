export type FillType = "solid" | "gradient";
export type GradientKind = "linear" | "radial" | "conic";
export type Shape = "original" | "square" | "circle" | "wide";
export type Format = "png" | "jpg" | "webp";

export interface Stop {
  id: number;
  color: string;
  /** Position along the gradient, 0 to 100. */
  pos: number;
}

export interface Gradient {
  kind: GradientKind;
  /** Degrees, using the CSS convention: 0 points up, 90 points right. */
  angle: number;
  /** Center of radial and conic gradients, in percent of the canvas. */
  cx: number;
  cy: number;
  /** Radius of a radial gradient, in percent of the distance to the farthest corner. */
  size: number;
  stops: Stop[];
}

export interface Settings {
  fill: FillType;
  solid: string;
  gradient: Gradient;
  shape: Shape;
  /** Space around the logo, in percent of its longer side. */
  padding: number;
  /** Corner radius, in percent of the shorter side (50 is fully round). */
  radius: number;
  /** Cut empty transparent edges off the logo before adding padding. */
  trim: boolean;
  format: Format;
  /** Output width in pixels, or null to keep the logo at its own size. */
  width: number | null;
}
