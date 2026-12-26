import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  type LucideIcon,
} from "lucide-react";
import { clamp } from "../lib/color";
import { cssPreview, cssStrip, sortStops } from "../lib/gradient";
import type { Gradient, Stop } from "../lib/types";
import { cn } from "../utils/cn";
import { SliderRow, useAreaDrag } from "./ui";

/* ---------- Color strip: drag a handle to move it, click a gap to add a color ---------- */

interface GradientBarProps {
  stops: Stop[];
  active: number;
  canAdd: boolean;
  canRemove: boolean;
  onSelect: (id: number) => void;
  onMove: (id: number, pos: number) => void;
  onAdd: (pos: number) => number;
  onRemove: (id: number) => void;
}

export function GradientBar({ stops, active, canAdd, canRemove, onSelect, onMove, onAdd, onRemove }: GradientBarProps) {
  const bar = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const refocus = useRef(false);

  // After a handle is deleted from the keyboard, move focus to its neighbor.
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    bar.current?.querySelector<HTMLElement>(`[data-stop="${active}"]`)?.focus();
  }, [active, stops.length]);

  const posAt = (e: PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * 100);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const handle = (e.target as HTMLElement).closest<HTMLElement>("[data-stop]");
    if (!handle && !canAdd) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (handle) {
      dragging.current = Number(handle.dataset.stop);
      onSelect(dragging.current);
      handle.focus({ preventScroll: true });
    } else {
      dragging.current = onAdd(posAt(e));
    }
  };

  const stop = () => {
    dragging.current = null;
  };

  const onKeyDown = (e: KeyboardEvent, s: Stop) => {
    const step = e.shiftKey ? 10 : 1;
    const to: Record<string, number> = {
      ArrowLeft: s.pos - step,
      ArrowDown: s.pos - step,
      ArrowRight: s.pos + step,
      ArrowUp: s.pos + step,
      Home: 0,
      End: 100,
    };
    if (e.key in to) {
      e.preventDefault();
      onMove(s.id, clamp(to[e.key], 0, 100));
    } else if ((e.key === "Delete" || e.key === "Backspace") && canRemove) {
      e.preventDefault();
      refocus.current = true;
      onRemove(s.id);
    }
  };

  return (
    <div
      className={cn("touch-none px-[9px] py-1 select-none", canAdd ? "cursor-copy" : "cursor-default")}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => dragging.current !== null && onMove(dragging.current, posAt(e))}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    >
      <div ref={bar} className="relative h-7">
        <div
          className="absolute inset-y-0 -right-[9px] -left-[9px] rounded-surface border border-ink/20"
          style={{
            backgroundImage: cssStrip(stops, 9),
            backgroundOrigin: "border-box",
            backgroundRepeat: "no-repeat",
            backgroundColor: sortStops(stops)[stops.length - 1].color,
          }}
        />
        {stops.map((s, i) => (
          <div
            key={s.id}
            data-stop={s.id}
            role="slider"
            tabIndex={0}
            aria-label={`Color ${i + 1} position`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={s.pos}
            aria-valuetext={`${s.color} at ${s.pos}%`}
            onFocus={() => onSelect(s.id)}
            onKeyDown={(e) => onKeyDown(e, s)}
            className={cn(
              "absolute -top-1 -bottom-1 w-[14px] -translate-x-1/2 cursor-ew-resize rounded-surface border-2 border-white outline outline-black/40 before:absolute before:-inset-x-2 before:-inset-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
              s.id === active && "z-10 outline-2 outline-offset-0 outline-accent",
            )}
            style={{ left: `${s.pos}%`, backgroundColor: s.color }}
          />
        ))}
      </div>
    </div>
  );
}

/* ---------- Direction and center ---------- */

const DIRECTIONS: { angle: number; label: string; icon: LucideIcon }[] = [
  { angle: 0, label: "Up", icon: ArrowUp },
  { angle: 45, label: "Up right", icon: ArrowUpRight },
  { angle: 90, label: "Right", icon: ArrowRight },
  { angle: 135, label: "Down right", icon: ArrowDownRight },
  { angle: 180, label: "Down", icon: ArrowDown },
  { angle: 225, label: "Down left", icon: ArrowDownLeft },
  { angle: 270, label: "Left", icon: ArrowLeft },
  { angle: 315, label: "Up left", icon: ArrowUpLeft },
];

const snapAngle = (deg: number): number => {
  const near = Math.round(deg / 45) * 45;
  return (Math.abs(deg - near) <= 4 ? near : Math.round(deg)) % 360;
};

const snapCenter = (n: number): number => (Math.abs(n - 0.5) < 0.035 ? 50 : Math.round(n * 100));

interface DirectionProps {
  gradient: Gradient;
  onChange: (patch: Partial<Gradient>) => void;
}

export function GradientDirection({ gradient: g, onChange }: DirectionProps) {
  const linear = g.kind === "linear";
  const drag = useAreaDrag((x, y) => {
    if (linear) {
      const dx = x - 0.5;
      const dy = y - 0.5;
      if (Math.hypot(dx, dy) < 0.06) return;
      onChange({ angle: snapAngle(((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360) });
    } else onChange({ cx: snapCenter(x), cy: snapCenter(y) });
  });

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 15 : linear ? 5 : 2;
    const x = { ArrowLeft: -step, ArrowRight: step }[e.key] ?? 0;
    const y = { ArrowUp: -step, ArrowDown: step }[e.key] ?? 0;
    if (!x && !y) return;
    e.preventDefault();
    if (linear) onChange({ angle: (g.angle + (x || -y) + 360) % 360 });
    else onChange({ cx: clamp(g.cx + x, 0, 100), cy: clamp(g.cy + y, 0, 100) });
  };

  const rad = (g.angle * Math.PI) / 180;
  const tip = { x: 50 + Math.sin(rad) * 34, y: 50 - Math.cos(rad) * 34 };
  const tail = { x: 100 - tip.x, y: 100 - tip.y };
  const dot = linear ? tip : { x: g.cx, y: g.cy };

  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5">
      <div
        role="slider"
        tabIndex={0}
        aria-label={linear ? "Gradient direction" : "Gradient center"}
        aria-valuemin={0}
        aria-valuemax={linear ? 359 : 100}
        aria-valuenow={linear ? g.angle % 360 : g.cx}
        aria-valuetext={linear ? `${g.angle} degrees` : `${g.cx}% across, ${g.cy}% down`}
        title={linear ? "Drag to set the direction" : "Drag to move the center"}
        onKeyDown={onKeyDown}
        {...drag}
        className={cn(
          "relative size-24 cursor-crosshair touch-none rounded-surface border border-ink/20 select-none",
          linear && "@min-[390px]:row-span-2",
        )}
        style={{ backgroundImage: cssPreview(g), backgroundOrigin: "border-box" }}
      >
        {linear && (
          <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
            <path d={`M${tail.x} ${tail.y}L${tip.x} ${tip.y}`} stroke="#000" strokeOpacity=".4" strokeWidth="4.5" strokeLinecap="round" />
            <path d={`M${tail.x} ${tail.y}L${tip.x} ${tip.y}`} stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        )}
        <span
          className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#2e3440] bg-white outline outline-white/70"
          style={{ left: `${dot.x}%`, top: `${dot.y}%` }}
        />
      </div>

      {linear ? (
        <div className="grid grid-cols-4 gap-1 @min-[390px]:grid-cols-8" role="group" aria-label="Common directions">
          {DIRECTIONS.map(({ angle, label, icon: Icon }) => (
            <button
              key={angle}
              type="button"
              title={`${label}, ${angle}°`}
              aria-label={`${label}, ${angle} degrees`}
              aria-pressed={g.angle % 360 === angle}
              onClick={() => onChange({ angle })}
              className="flex h-8 items-center justify-center rounded-surface border border-control text-soft transition-colors hover:border-soft hover:text-ink aria-pressed:border-accent aria-pressed:bg-tint aria-pressed:text-accent-strong pointer-coarse:h-11"
            >
              <Icon size={16} aria-hidden />
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-soft @min-[390px]:hidden">Drag the point to move the center.</p>
      )}

      <div className="col-span-2 space-y-1 @min-[390px]:col-span-1">
        {g.kind !== "radial" && (
          <SliderRow label="Angle" value={g.angle} max={360} suffix="°" onChange={(angle) => onChange({ angle })} />
        )}
        {!linear && (
          <>
            <SliderRow label="Center X" value={g.cx} max={100} suffix="%" onChange={(cx) => onChange({ cx })} />
            <SliderRow label="Center Y" value={g.cy} max={100} suffix="%" onChange={(cy) => onChange({ cy })} />
          </>
        )}
        {g.kind === "radial" && (
          <SliderRow label="Size" value={g.size} min={10} max={200} suffix="%" onChange={(size) => onChange({ size })} />
        )}
      </div>
    </div>
  );
}
