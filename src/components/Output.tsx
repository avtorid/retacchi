import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Copy, Download, TriangleAlert } from "lucide-react";
import { useElementSize } from "../hooks";
import { cssCode } from "../lib/gradient";
import { fixContrast, measure } from "../lib/legibility";
import { formatBytes, type Logo } from "../lib/logo";
import { canSaveWebp, computeLayout, MAX_SIDE, MIN_SIDE, outputName, outputSize, paint, renderFile } from "../lib/render";
import type { Format, Settings } from "../lib/types";
import { cn } from "../utils/cn";
import { Button, NumberField, Segmented, TextButton } from "./ui";

/* ---------- Canvas that always matches the export ---------- */

interface OutputCanvasProps {
  logo: Logo;
  settings: Settings;
  /** Display size in CSS pixels. */
  width: number;
  height: number;
  radius?: number;
  label: string;
}

export function OutputCanvas({ logo, settings, width, height, radius = 0, label }: OutputCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const density = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(width * density));
    canvas.height = Math.max(1, Math.round(height * density));
    paint(ctx, logo, settings, canvas.width, canvas.height);
  }, [logo, settings, width, height]);
  // The hairline keeps a white image visible on a white page, and a graphite one on graphite.
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className="outline outline-ink/12"
      style={{ width, height, borderRadius: radius }}
    />
  );
}

/* ---------- Preview ---------- */

const STATUS = {
  good: { text: "Logo stands out", icon: CircleCheck, tone: "text-good" },
  fair: { text: "Parts look faint", icon: TriangleAlert, tone: "text-warn" },
  poor: { text: "Logo blends in", icon: CircleAlert, tone: "text-bad" },
};

const describeFill = (s: Settings): string =>
  s.fill === "solid" ? `solid ${s.solid}` : `${s.gradient.kind} gradient with ${s.gradient.stops.length} colors`;

interface PreviewProps {
  logo: Logo | null;
  settings: Settings;
  onSettings: (settings: Settings) => void;
  className?: string;
}

export function Preview({ logo, settings, onSettings, className }: PreviewProps) {
  const [stage, box] = useElementSize<HTMLDivElement>();
  const [stuck, setStuck] = useState(false);
  const legibility = useMemo(() => (logo ? measure(logo, settings) : null), [logo, settings]);
  const status = legibility && STATUS[legibility.level];

  const view = useMemo(() => {
    if (!logo || box.w <= 0 || box.h <= 0) return null;
    const layout = computeLayout(logo, settings);
    // Fit large results into the stage. Enlarge tiny ones enough to be workable.
    const scale = Math.min(box.w / layout.w, box.h / layout.h, Math.max(1, 240 / Math.max(layout.w, layout.h)));
    return { w: Math.round(layout.w * scale), h: Math.round(layout.h * scale), radius: layout.radius * scale };
  }, [logo, settings, box]);

  useEffect(() => setStuck(false), [logo, settings]);

  const fix = () => {
    const better = logo && fixContrast(logo, settings);
    if (better) onSettings(better);
    else setStuck(true);
  };

  return (
    <div className={cn("bg-canvas", className)}>
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 px-4 py-1.5 sm:px-5">
        <h2 className="font-head text-lg font-bold">Output</h2>
        {status && (
          <div className="flex items-center gap-3 text-sm">
            <span aria-live="polite" className={cn("flex items-center gap-1.5", status.tone)}>
              <status.icon size={16} aria-hidden />
              {stuck ? "No better match for this logo" : status.text}
            </span>
            {legibility.level === "good" || stuck ? (
              <span className="text-soft tabular-nums" title="Typical contrast between the logo's outline and the background">
                {legibility.ratio.toFixed(1)}:1<span className="max-sm:hidden"> contrast</span>
              </span>
            ) : (
              <TextButton onClick={fix} className="font-medium underline">
                Fix contrast
              </TextButton>
            )}
          </div>
        )}
      </div>
      <div
        ref={stage}
        className="flex h-[clamp(140px,24svh,220px)] items-center justify-center overflow-hidden border-y border-line bg-well p-4 split:h-[clamp(260px,calc(100svh-436px),560px)] split:p-6 lg:h-[clamp(280px,calc(100svh-392px),560px)]"
      >
        {logo && view && (
          <OutputCanvas
            logo={logo}
            settings={settings}
            width={view.w}
            height={view.h}
            radius={settings.format === "jpg" ? 0 : view.radius}
            label={`Output: ${logo.name} on a ${describeFill(settings)}`}
          />
        )}
      </div>
    </div>
  );
}

/* ---------- Export ---------- */

const FORMATS: { value: Format; label: string }[] = [
  { value: "png", label: "PNG" },
  { value: "jpg", label: "JPG" },
  ...(canSaveWebp ? [{ value: "webp" as const, label: "WebP" }] : []),
];

interface ExportProps {
  logo: Logo | null;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  className?: string;
}

export function Export({ logo, settings, onChange, className }: ExportProps) {
  const [bytes, setBytes] = useState<number | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const prepared = useRef<{ logo: Logo; settings: Settings; file: Blob } | null>(null);
  const layout = useMemo(() => (logo ? computeLayout(logo, settings) : null), [logo, settings]);
  const size = layout && outputSize(layout, settings.width);
  const cutCorners = settings.shape === "circle" || settings.radius > 0;
  const enlarged = logo !== null && !logo.isVector && layout !== null && size !== null && size.w > layout.w;
  const tip = enlarged
    ? "This is larger than your original file, so edges may look soft."
    : settings.format === "jpg" && cutCorners
      ? "JPG can't be transparent, so the cut corners are filled with white."
      : "Your logo is processed in this browser and never uploaded.";

  // Prepare the file shortly after the last change. This gives its real size and an instant download.
  useEffect(() => {
    setNote(null);
    if (!logo) return;
    const job = new AbortController();
    const { w, h } = outputSize(computeLayout(logo, settings), settings.width);
    const timer = setTimeout(
      () => {
        renderFile(logo, settings, job.signal).then(
          (file) => {
            if (job.signal.aborted) return;
            prepared.current = { logo, settings, file };
            setBytes(file.size);
          },
          () => !job.signal.aborted && setBytes(null),
        );
      },
      w * h > 4_000_000 ? 600 : 220,
    );
    return () => {
      clearTimeout(timer);
      job.abort();
    };
  }, [logo, settings]);

  const getFile = (l: Logo, s: Settings): Promise<Blob> => {
    const p = prepared.current;
    return p?.logo === l && p.settings === s ? Promise.resolve(p.file) : renderFile(l, s);
  };

  const download = async () => {
    if (!logo) return;
    const name = outputName(logo, settings.format);
    const slow = setTimeout(() => setSaving(true), 250);
    try {
      const url = URL.createObjectURL(await getFile(logo, settings));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNote({ ok: true, text: `Saved as ${name}` });
    } catch {
      setNote({ ok: false, text: "This size is too large for your browser. Try a smaller width." });
    } finally {
      clearTimeout(slow);
      setSaving(false);
    }
  };

  const copyImage = async () => {
    if (!logo) return;
    try {
      const png = settings.format === "png" ? getFile(logo, settings) : renderFile(logo, { ...settings, format: "png" });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      setNote({ ok: true, text: "Image copied. Paste it into any document or chat." });
    } catch {
      setNote({ ok: false, text: "Your browser blocked copying. Use Download instead." });
    }
  };

  const copyCss = async () => {
    try {
      await navigator.clipboard.writeText(cssCode(settings));
      setNote({ ok: true, text: "Background CSS copied." });
    } catch {
      setNote({ ok: false, text: "Your browser blocked copying." });
    }
  };

  return (
    <section aria-label="Save the result" className={cn("px-4 py-4 sm:px-5", className)}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2.5">
          <span aria-hidden className="text-sm">
            Format
          </span>
          <Segmented label="File format" value={settings.format} options={FORMATS} onChange={(format) => onChange({ format })} />
        </div>
        <div className="flex items-center gap-2.5 text-sm">
          <span aria-hidden>Width</span>
          <NumberField
            label="Output width in pixels"
            value={size?.w ?? 0}
            min={MIN_SIDE}
            max={MAX_SIDE}
            disabled={!layout}
            onChange={(width) => onChange({ width: width === layout?.w ? null : width })}
            className="w-[72px]"
          />
          <span className="text-soft tabular-nums">× {size?.h ?? 0} px</span>
          {settings.width !== null && <TextButton onClick={() => onChange({ width: null })}>Original size</TextButton>}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button onClick={() => void download()} disabled={!logo || saving} className="grow sm:min-w-60 sm:grow-0">
          <Download size={17} aria-hidden />
          {saving ? "Preparing file…" : `Download ${settings.format === "webp" ? "WebP" : settings.format.toUpperCase()}`}
          {bytes !== null && !saving && <span className="font-normal tabular-nums">{formatBytes(bytes)}</span>}
        </Button>
        <Button tone="secondary" onClick={() => void copyImage()} disabled={!logo}>
          <Copy size={16} aria-hidden />
          Copy image
        </Button>
        <TextButton onClick={() => void copyCss()}>Copy CSS</TextButton>
      </div>

      <p aria-live="polite" className={cn("mt-2.5 min-h-5 text-sm", note ? (note.ok ? "text-good" : "text-bad") : "text-soft")}>
        {note?.text ?? tip}
      </p>
    </section>
  );
}
