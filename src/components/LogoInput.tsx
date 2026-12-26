import { useRef } from "react";
import { CircleAlert, Upload } from "lucide-react";
import { formatBytes, isEmpty, isOpaque, type Logo } from "../lib/logo";
import { SAMPLES, svgUrl, type Sample } from "../lib/samples";
import { cn } from "../utils/cn";
import { Button, Group } from "./ui";

interface LogoInputProps {
  logo: Logo | null;
  busy: boolean;
  error: string | null;
  onFile: (file: File) => void;
  onSample: (sample: Sample) => void;
  className?: string;
}

export function LogoInput({ logo, busy, error, onFile, onSample, className }: LogoInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const browse = () => input.current?.click();
  const opaque = logo !== null && isOpaque(logo);
  const notice = opaque
    ? "This file has no transparent areas, so the background only shows in the padding around it."
    : logo && isEmpty(logo)
      ? "This file is completely transparent, so there is no logo to show. Try exporting it again."
      : null;

  return (
    <Group title="Logo" hint="Upload, drop, or paste a PNG with a transparent background." className={className}>
      <input
        ref={input}
        type="file"
        accept="image/png,image/webp,image/svg+xml,image/avif,image/gif,.png,.webp,.svg"
        className="hidden"
        aria-label="Logo file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />

      <div className="flex gap-4">
        <button
          type="button"
          onClick={browse}
          aria-label="Choose a logo file"
          data-tone={logo?.checker}
          className="checker flex h-[124px] w-[46%] shrink-0 items-center justify-center rounded-surface border border-line p-3.5 transition-colors hover:border-accent"
        >
          {logo && <img src={logo.url} alt="" draggable={false} className="max-h-full max-w-full object-contain" />}
        </button>
        <div className="flex min-w-0 flex-1 flex-col items-start justify-between">
          <div className="w-full text-sm" aria-live="polite">
            <p className="truncate font-medium" title={logo?.name}>
              {busy ? "Opening your logo…" : (logo?.name ?? "Loading sample…")}
            </p>
            {logo && (
              <p className="text-soft">
                {logo.width} × {logo.height} px, {formatBytes(logo.bytes)}
                <br />
                {opaque ? "Not transparent" : `${Math.round(logo.transparency * 100)}% transparent`}
              </p>
            )}
          </div>
          <Button tone={logo && !logo.isSample ? "secondary" : "primary"} onClick={browse}>
            <Upload size={17} aria-hidden className="@max-[299px]:hidden" />
            {logo && !logo.isSample ? "Replace logo" : "Upload PNG"}
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 flex gap-2 text-sm text-bad">
          <CircleAlert size={17} className="mt-0.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}
      {!error && notice && (
        <p className="mt-3 flex gap-2 text-sm text-warn">
          <CircleAlert size={17} className="mt-0.5 shrink-0" aria-hidden />
          {notice}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
        <span className="mr-1 w-full text-sm whitespace-nowrap text-soft sm:w-auto">Or try a sample</span>
        {SAMPLES.map((s) => {
          const current = logo?.isSample && logo.name === s.file;
          return (
            <button
              key={s.id}
              type="button"
              title={s.name}
              aria-label={`Use the ${s.name} sample`}
              aria-pressed={current}
              onClick={() => onSample(s)}
              data-tone={s.id === "moraine" ? "light" : "dark"}
              className={cn(
                "checker flex h-9 w-12 shrink-0 items-center justify-center rounded-surface border border-line [background-size:8px_8px] hover:border-accent sm:w-14 pointer-coarse:h-11",
                current && "border-accent ring-1 ring-accent",
              )}
            >
              <img src={svgUrl(s.svg)} alt="" draggable={false} className="max-h-6 max-w-[78%] object-contain" />
            </button>
          );
        })}
      </div>
    </Group>
  );
}
