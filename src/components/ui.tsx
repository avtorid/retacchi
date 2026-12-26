import { useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { clamp, parseColor } from "../lib/color";
import { cn } from "../utils/cn";

/* ---------- Buttons ---------- */

const buttonStyles = {
  primary: "bg-accent text-on-accent border-accent hover:bg-accent-strong hover:border-accent-strong",
  secondary: "border-accent text-accent hover:bg-tint hover:text-accent-strong",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: keyof typeof buttonStyles;
}

export function Button({ tone = "primary", className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-button border px-4 text-[15px] font-medium whitespace-nowrap transition-colors disabled:opacity-50",
        buttonStyles[tone],
        className,
      )}
      {...props}
    />
  );
}

export function TextButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex min-h-7 items-center gap-1 rounded-surface text-sm text-accent underline-offset-2 hover:text-accent-strong hover:underline disabled:text-soft disabled:no-underline disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
}

export function IconButton({ label, className, ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-surface text-soft transition-colors hover:bg-well hover:text-ink disabled:bg-transparent disabled:text-soft disabled:opacity-35 pointer-coarse:size-11",
        className,
      )}
      {...props}
    />
  );
}

/* ---------- Editor group ---------- */

interface GroupProps {
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Group({ title, hint, action, className, children }: GroupProps) {
  return (
    <section className={cn("@container border-t border-line px-4 py-4 sm:px-5", className)}>
      <div className="flex min-h-8 items-center justify-between gap-4">
        <h3 className="text-[17px] font-medium">{title}</h3>
        {action}
      </div>
      {hint && <p className="mt-0.5 text-sm text-soft">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/* ---------- Connected button group, backed by real radio inputs ---------- */

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
  className?: string;
  size?: "md" | "sm";
}

export function Segmented<T extends string>({ label, value, options, onChange, className, size = "md" }: SegmentedProps<T>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid auto-cols-fr grid-flow-col", className)}>
      {options.map((o, i) => (
        <label
          key={o.value}
          className={cn(
            "relative flex items-center justify-center gap-1.5 border border-control text-sm whitespace-nowrap text-soft transition-colors select-none hover:text-ink has-checked:z-10 has-checked:border-accent has-checked:bg-tint has-checked:font-medium has-checked:text-accent-strong has-focus-visible:z-20 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
            size === "md" ? "h-9 px-3 pointer-coarse:h-11 @max-[389px]:px-1" : "h-8 px-2.5 pointer-coarse:h-10",
            i > 0 && "-ml-px",
            i === 0 && "rounded-l-button",
            i === options.length - 1 && "rounded-r-button",
          )}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
            className="absolute inset-0 cursor-pointer appearance-none outline-none"
          />
          {o.icon}
          {o.label}
        </label>
      ))}
    </div>
  );
}

/* ---------- Fields ---------- */

const fieldStyle =
  "h-9 w-full rounded-surface border border-control bg-field text-sm text-ink outline-none transition-colors placeholder:text-soft hover:border-soft focus:border-accent focus:ring-1 focus:ring-accent disabled:opacity-45 pointer-coarse:h-11 pointer-coarse:text-base";

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (value: number) => void;
  onFocus?: () => void;
  disabled?: boolean;
  className?: string;
}

export function NumberField({ label, value, min, max, suffix, onChange, onFocus, disabled, className }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className={cn("relative", className)}>
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        min={min}
        max={max}
        step={1}
        disabled={disabled}
        value={draft ?? value}
        onFocus={onFocus}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Math.round(parseFloat(e.target.value));
          if (n >= min && n <= max) onChange(n);
        }}
        onBlur={() => {
          const n = Math.round(parseFloat(draft ?? ""));
          if (Number.isFinite(n)) onChange(clamp(n, min, max));
          setDraft(null);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        onWheel={(e) => e.currentTarget.blur()}
        className={cn(fieldStyle, "pl-2 tabular-nums", suffix ? "pr-6" : "pr-2")}
      />
      {suffix && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-sm text-soft">
          {suffix}
        </span>
      )}
    </div>
  );
}

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  onFocus?: () => void;
  className?: string;
}

export function ColorField({ label, value, onChange, onFocus, className }: ColorFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  const commit = (text: string): boolean => {
    const hex = parseColor(text);
    if (hex) onChange(hex);
    return hex !== null;
  };

  return (
    <input
      type="text"
      aria-label={label}
      aria-invalid={invalid || undefined}
      title="Hex code or a color name, such as navy"
      spellCheck={false}
      autoComplete="off"
      value={draft ?? value}
      onFocus={(e) => {
        onFocus?.();
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        setInvalid(false);
        // Wait on 3-digit codes, since they may be the start of a 6-digit one.
        if (!/^#?[0-9a-f]{0,5}$/i.test(text.trim())) commit(text);
      }}
      onBlur={() => {
        if (draft !== null) commit(draft);
        setDraft(null);
        setInvalid(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" || draft === null) return;
        if (commit(draft)) setDraft(null);
        else setInvalid(true);
      }}
      className={cn(fieldStyle, "px-2 font-mono text-[13px]", invalid && "border-bad ring-1 ring-bad", className)}
    />
  );
}

/* ---------- Slider with a matching number field ---------- */

interface SliderRowProps {
  label: string;
  value: number;
  min?: number;
  max: number;
  suffix: string;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function SliderRow({ label, value, min = 0, max, suffix, onChange, disabled }: SliderRowProps) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className={cn("w-[62px] shrink-0 text-sm", disabled && "text-soft")}>
        {label}
      </span>
      <input
        type="range"
        className="range min-w-0 flex-1"
        aria-label={label}
        aria-valuetext={`${value}${suffix}`}
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--v": (value - min) / (max - min) } as CSSProperties}
      />
      <NumberField
        label={`${label} value`}
        value={value}
        min={min}
        max={max}
        suffix={suffix}
        disabled={disabled}
        onChange={onChange}
        className="w-[68px] shrink-0"
      />
    </div>
  );
}

/* ---------- Pointer dragging, reported as 0 to 1 across the element ---------- */

export function useAreaDrag(onMove: (x: number, y: number) => void) {
  const active = useRef(false);
  const read = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onMove(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1));
  };
  const stop = () => {
    active.current = false;
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      active.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      read(e);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (active.current) read(e);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
  };
}
