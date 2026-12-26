import { useMemo, useRef } from "react";
import { ArrowLeftRight, Pipette, Plus, X } from "lucide-react";
import {
  colorAt,
  cssPreview,
  GRADIENT_PRESETS,
  makeStop,
  MAX_STOPS,
  MIN_STOPS,
  sortStops,
  stopsFrom,
  widestGap,
} from "../lib/gradient";
import { suggestBackgrounds } from "../lib/legibility";
import type { Logo } from "../lib/logo";
import type { Gradient, GradientKind, Settings, Stop } from "../lib/types";
import { cn } from "../utils/cn";
import { ColorPicker } from "./ColorPicker";
import { GradientBar, GradientDirection } from "./GradientControls";
import { ColorField, Group, IconButton, NumberField, Segmented, TextButton } from "./ui";

export type SettingsPatch = Partial<Settings> | ((s: Settings) => Partial<Settings>);

/** The sixteen Nord colors, plus pure white and black to fill two rows of nine. */
const NORD = [
  "#2E3440", "#3B4252", "#434C5E", "#4C566A", "#D8DEE9", "#E5E9F0", "#ECEFF4", "#FFFFFF", "#000000",
  "#8FBCBB", "#88C0D0", "#81A1C1", "#5E81AC", "#BF616A", "#D08770", "#EBCB8B", "#A3BE8C", "#B48EAD",
];

const KINDS: { value: GradientKind; label: string }[] = [
  { value: "linear", label: "Linear" },
  { value: "radial", label: "Radial" },
  { value: "conic", label: "Conic" },
];

/* ---------- Eyedropper (Chrome and Edge) ---------- */

interface EyeDropperApi {
  open: () => Promise<{ sRGBHex: string }>;
}
const EyeDropper = (window as unknown as { EyeDropper?: new () => EyeDropperApi }).EyeDropper;

async function pickFromScreen(onPick: (hex: string) => void) {
  if (!EyeDropper) return;
  try {
    onPick((await new EyeDropper().open()).sRGBHex.toUpperCase());
  } catch {
    // Closed without picking a color.
  }
}

/* ---------- Swatches ---------- */

interface SwatchesProps {
  label: string;
  colors: string[];
  current: string;
  onPick: (hex: string) => void;
}

function Swatches({ label, colors, current, onPick }: SwatchesProps) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-sm text-soft">{label}</p>
      <div className="grid grid-cols-9 gap-1.5">
        {colors.map((hex) => (
          <button
            key={hex}
            type="button"
            title={hex}
            aria-label={`Use ${hex}`}
            aria-pressed={hex === current}
            onClick={() => onPick(hex)}
            style={{ backgroundColor: hex }}
            className={cn(
              "h-6 rounded-surface border border-ink/20 transition-transform hover:scale-110 pointer-coarse:h-9",
              hex === current && "ring-2 ring-accent ring-offset-1 ring-offset-canvas",
            )}
          />
        ))}
      </div>
    </div>
  );
}

/* ---------- Background group ---------- */

interface BackgroundControlsProps {
  settings: Settings;
  logo: Logo | null;
  activeStop: number;
  onActiveStop: (id: number) => void;
  onChange: (patch: SettingsPatch, options?: { separate?: boolean }) => void;
  className?: string;
}

export function BackgroundControls({ settings, logo, activeStop, onActiveStop, onChange, className }: BackgroundControlsProps) {
  const { fill, solid, gradient } = settings;
  const stops = sortStops(gradient.stops);
  const active = stops.find((s) => s.id === activeStop) ?? stops[0];
  const activeIndex = stops.indexOf(active);
  const rows = useRef<HTMLUListElement>(null);
  const suggested = useMemo(() => (logo ? suggestBackgrounds(logo) : []), [logo]);

  const setGradient = (patch: Partial<Gradient> | ((g: Gradient) => Partial<Gradient>)) =>
    onChange((s) => ({ gradient: { ...s.gradient, ...(typeof patch === "function" ? patch(s.gradient) : patch) } }));
  const setStop = (id: number, patch: Partial<Stop>) =>
    setGradient((g) => ({ stops: g.stops.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const addStop = (pos: number): number => {
    const stop = makeStop(colorAt(gradient.stops, pos), pos);
    setGradient((g) => ({ stops: [...g.stops, stop] }));
    onActiveStop(stop.id);
    return stop.id;
  };
  const removeStop = (id: number) => {
    const at = stops.findIndex((s) => s.id === id);
    setGradient((g) => ({ stops: g.stops.filter((s) => s.id !== id) }));
    if (id === active.id) onActiveStop((stops[at + 1] ?? stops[at - 1]).id);
  };
  const applyPreset = (colors: string[]) => {
    const next = stopsFrom(colors);
    onChange((s) => ({ gradient: { ...s.gradient, stops: next } }), { separate: true });
    onActiveStop(next[0].id);
  };

  const canAdd = stops.length < MAX_STOPS;
  const canRemove = stops.length > MIN_STOPS;
  const isGradient = fill === "gradient";
  const color = isGradient ? active.color : solid;
  const setColor = (hex: string) => (isGradient ? setStop(active.id, { color: hex }) : onChange({ solid: hex }));
  const colorLabel = isGradient ? `Color ${activeIndex + 1}` : "Background color";

  const swatches = (
    <>
      {suggested.length > 0 && (
        <Swatches label="Suggested for this logo" colors={suggested} current={color} onPick={setColor} />
      )}
      <Swatches label="Nord palette" colors={NORD} current={color} onPick={setColor} />
    </>
  );

  return (
    <Group
      title="Background"
      className={className}
      action={
        <Segmented
          label="Background fill"
          value={fill}
          options={[
            { value: "solid", label: "Solid" },
            { value: "gradient", label: "Gradient" },
          ]}
          onChange={(value) => onChange({ fill: value })}
          className="w-52"
        />
      }
    >
      {isGradient && (
        <div className="mb-4 space-y-3">
          <div className="flex items-center gap-3">
            <span aria-hidden className="w-[62px] shrink-0 text-sm">
              Type
            </span>
            <Segmented
              label="Gradient type"
              value={gradient.kind}
              options={KINDS.map((k) => ({
                ...k,
                icon: (
                  <span
                    aria-hidden
                    className="size-4 shrink-0 rounded-[3px] border border-ink/20 @max-[299px]:hidden"
                    style={{
                      backgroundImage: cssPreview({ ...gradient, kind: k.value, cx: 50, cy: 50, size: 90 }),
                      backgroundOrigin: "border-box",
                    }}
                  />
                ),
              }))}
              onChange={(kind) => setGradient({ kind })}
              className="flex-1"
            />
          </div>
          <div className="flex items-center gap-3">
            <span aria-hidden className="w-[62px] shrink-0 text-sm">
              Presets
            </span>
            <div role="group" aria-label="Gradient presets" className="grid flex-1 grid-cols-8 gap-1.5">
              {GRADIENT_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  title={p.name}
                  aria-label={`${p.name} gradient`}
                  onClick={() => applyPreset(p.colors)}
                  className="h-7 rounded-surface border border-ink/20 transition-transform hover:scale-110 pointer-coarse:h-10"
                  style={{
                    backgroundImage: cssPreview({ ...gradient, cx: 50, cy: 50, size: 100, stops: stopsFrom(p.colors) }),
                    backgroundOrigin: "border-box",
                  }}
                />
              ))}
            </div>
          </div>
          <div className="pt-1">
            <GradientBar
              stops={stops}
              active={active.id}
              canAdd={canAdd}
              canRemove={canRemove}
              onSelect={onActiveStop}
              onMove={(id, pos) => setStop(id, { pos })}
              onAdd={addStop}
              onRemove={removeStop}
            />
            <p className="mt-1.5 text-sm text-soft">
              {canAdd ? "Drag a handle to move it. Click the bar to add a color." : `That's the maximum of ${MAX_STOPS} colors.`}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4 @min-[390px]:flex-row">
        <div className="@min-[390px]:w-[42%] @min-[390px]:shrink-0">
          <ColorPicker color={color} label={colorLabel} onChange={setColor} />
        </div>

        <div className="min-w-0 flex-1">
          {isGradient ? (
            <>
              <ul ref={rows} className="space-y-1.5" aria-label="Gradient colors">
                {stops.map((s, i) => (
                  <li key={s.id} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Edit color ${i + 1}, ${s.color}`}
                      aria-pressed={s.id === active.id}
                      onClick={() => onActiveStop(s.id)}
                      style={{ backgroundColor: s.color }}
                      className={cn(
                        "size-9 shrink-0 rounded-surface border border-ink/20 pointer-coarse:size-11",
                        s.id === active.id && "ring-2 ring-accent ring-offset-1 ring-offset-canvas",
                      )}
                    />
                    <ColorField
                      label={`Color ${i + 1}`}
                      value={s.color}
                      onFocus={() => onActiveStop(s.id)}
                      onChange={(hex) => setStop(s.id, { color: hex })}
                      className="min-w-0 flex-1"
                    />
                    <NumberField
                      label={`Color ${i + 1} position`}
                      value={s.pos}
                      min={0}
                      max={100}
                      suffix="%"
                      onFocus={() => onActiveStop(s.id)}
                      onChange={(pos) => setStop(s.id, { pos })}
                      className="w-[62px] shrink-0"
                    />
                    <IconButton
                      label={`Remove color ${i + 1}`}
                      title={canRemove ? "Remove" : "A gradient needs two colors"}
                      disabled={!canRemove}
                      onClick={() => {
                        removeStop(s.id);
                        const next = rows.current?.children[i === stops.length - 1 ? i - 1 : i + 1];
                        next?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
                      }}
                      className="size-7"
                    >
                      <X size={16} aria-hidden />
                    </IconButton>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex flex-wrap gap-x-4">
                <TextButton disabled={!canAdd} onClick={() => addStop(widestGap(gradient.stops))}>
                  <Plus size={16} aria-hidden />
                  Add color
                </TextButton>
                <TextButton
                  onClick={() => setGradient((g) => ({ stops: g.stops.map((s) => ({ ...s, pos: 100 - s.pos })) }))}
                >
                  <ArrowLeftRight size={15} aria-hidden />
                  Reverse
                </TextButton>
                {EyeDropper && (
                  <TextButton
                    aria-label={`Pick ${colorLabel.toLowerCase()} from the screen`}
                    title="Pick a color from the screen"
                    onClick={() => void pickFromScreen(setColor)}
                  >
                    <Pipette size={15} aria-hidden />
                  </TextButton>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-1.5">
                <span
                  aria-hidden
                  className="size-9 shrink-0 rounded-surface border border-ink/20 pointer-coarse:size-11"
                  style={{ backgroundColor: solid }}
                />
                <ColorField label="Background color" value={solid} onChange={(hex) => onChange({ solid: hex })} className="min-w-0 flex-1" />
                {EyeDropper && (
                  <button
                    type="button"
                    aria-label="Pick a color from the screen"
                    title="Pick a color from the screen"
                    onClick={() => void pickFromScreen(setColor)}
                    className="flex size-9 shrink-0 items-center justify-center rounded-button border border-control text-soft transition-colors hover:border-accent hover:text-accent pointer-coarse:size-11"
                  >
                    <Pipette size={16} aria-hidden />
                  </button>
                )}
              </div>
              {swatches}
            </div>
          )}
        </div>
      </div>

      {isGradient && (
        <>
          <div className="mt-4 space-y-3">{swatches}</div>
          <div className="mt-5">
            <GradientDirection gradient={gradient} onChange={setGradient} />
          </div>
        </>
      )}
    </Group>
  );
}
