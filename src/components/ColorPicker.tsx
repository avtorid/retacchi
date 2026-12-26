import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { clamp, hexToHsv, hsvToHex, type HSV } from "../lib/color";
import { useAreaDrag } from "./ui";

interface ColorPickerProps {
  color: string;
  /** What is being colored, for screen readers. */
  label: string;
  onChange: (hex: string) => void;
}

export function ColorPicker({ color, label, onChange }: ColorPickerProps) {
  const [state, setState] = useState(() => ({ hex: color, hsv: hexToHsv(color) }));

  // Follow outside changes, but hold on to the hue when the new color is gray or black.
  if (state.hex !== color) {
    const next = hexToHsv(color);
    setState({
      hex: color,
      hsv: {
        h: next.s === 0 || next.v === 0 ? state.hsv.h : next.h,
        s: next.v === 0 ? state.hsv.s : next.s,
        v: next.v,
      },
    });
  }

  const { h, s, v } = state.hsv;
  const update = (patch: Partial<HSV>) => {
    const hsv = { ...state.hsv, ...patch };
    const hex = hsvToHex(hsv);
    setState({ hex, hsv });
    if (hex !== color) onChange(hex);
  };

  const drag = useAreaDrag((x, y) => update({ s: x, v: 1 - y }));

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, Partial<HSV>> = {
      ArrowLeft: { s: clamp(s - step, 0, 1) },
      ArrowRight: { s: clamp(s + step, 0, 1) },
      ArrowUp: { v: clamp(v + step, 0, 1) },
      ArrowDown: { v: clamp(v - step, 0, 1) },
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    update(move);
  };

  return (
    <div className="flex h-full flex-col gap-1.5">
      <div
        role="slider"
        tabIndex={0}
        aria-label={`${label}: saturation and brightness`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v * 100)}
        aria-valuetext={`Saturation ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`}
        onKeyDown={onKeyDown}
        {...drag}
        className="relative min-h-[132px] flex-1 cursor-crosshair touch-none rounded-surface select-none"
        style={{
          backgroundColor: hsvToHex({ h, s: 1, v: 1 }),
          backgroundImage: "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
        }}
      >
        <span
          className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white outline outline-black/45"
          style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, backgroundColor: state.hex }}
        />
      </div>
      <input
        type="range"
        className="range hue"
        aria-label={`${label}: hue`}
        aria-valuetext={`${Math.round(h)} degrees`}
        min={0}
        max={360}
        value={Math.round(h)}
        onChange={(e) => update({ h: Number(e.target.value) })}
        style={{ "--v": h / 360 } as CSSProperties}
      />
    </div>
  );
}
