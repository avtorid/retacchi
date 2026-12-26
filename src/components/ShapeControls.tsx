import type { ReactNode } from "react";
import type { Logo } from "../lib/logo";
import type { Settings, Shape } from "../lib/types";
import { cn } from "../utils/cn";
import { Group, Segmented, SliderRow } from "./ui";

const glyph = (className: string): ReactNode => (
  <span aria-hidden className={cn("shrink-0 border-[1.5px] border-current @max-[319px]:hidden", className)} />
);

const SHAPES: { value: Shape; label: string; icon: ReactNode }[] = [
  { value: "original", label: "Original", icon: glyph("h-[10px] w-[14px] rounded-[2px] border-dashed") },
  { value: "square", label: "Square", icon: glyph("size-3 rounded-[2px]") },
  { value: "circle", label: "Circle", icon: glyph("size-3 rounded-full") },
  { value: "wide", label: "16:9", icon: glyph("h-[9px] w-4 rounded-[2px]") },
];

interface ShapeControlsProps {
  settings: Settings;
  logo: Logo | null;
  onChange: (patch: Partial<Settings>) => void;
  className?: string;
}

export function ShapeControls({ settings, logo, onChange, className }: ShapeControlsProps) {
  const round = settings.shape === "circle";
  const hasEmptyEdges = logo !== null && (logo.bounds.w < logo.width * 0.99 || logo.bounds.h < logo.height * 0.99);

  return (
    <Group title="Shape and spacing" className={className}>
      <Segmented label="Canvas shape" value={settings.shape} options={SHAPES} onChange={(shape) => onChange({ shape })} />
      <div className="mt-3 space-y-1">
        <SliderRow label="Padding" value={settings.padding} max={60} suffix="%" onChange={(padding) => onChange({ padding })} />
        <SliderRow
          label="Corners"
          value={round ? 50 : settings.radius}
          max={50}
          suffix="%"
          disabled={round}
          onChange={(radius) => onChange({ radius })}
        />
      </div>
      <label className={cn("mt-3 flex items-start gap-2.5 text-sm", !hasEmptyEdges && "cursor-default")}>
        <input
          type="checkbox"
          checked={settings.trim && hasEmptyEdges}
          disabled={!hasEmptyEdges}
          onChange={(e) => onChange({ trim: e.target.checked })}
          className="mt-px size-[18px] shrink-0 accent-accent"
        />
        <span>
          <span className={cn(!hasEmptyEdges && "text-soft")}>Trim empty edges first</span>
          <span className="block text-soft">
            {hasEmptyEdges
              ? "Cuts the spare transparent space off your file, so padding starts at the logo."
              : "This logo already fills its file, so there's nothing to trim."}
          </span>
        </span>
      </label>
    </Group>
  );
}
