import { useState, type MouseEvent } from "react";
import { Contrast, Menu, X } from "lucide-react";
import retacchiMark from "../assets/images/retacchi-mark.svg?inline";
import type { Theme } from "../hooks";
import { BRAND_LOGO_URL, BRAND_NAME } from "../lib/brand";
import { canSaveWebp } from "../lib/render";
import { TOOL_GROUPS, type Tool } from "../lib/tools";
import { cn } from "../utils/cn";
import { Segmented } from "./ui";

const LINKS = [
  { href: "#tools", label: "Logo tools" },
  { href: "#examples", label: "Examples" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#questions", label: "Questions" },
];

const linkStyle = "rounded-surface text-accent underline-offset-2 hover:text-accent-strong hover:underline";

/* ---------- Brand ---------- */

function Brand({ full = false }: { full?: boolean }) {
  return (
    <a
      href="#/add-logo-background"
      aria-label={BRAND_NAME}
      onClick={() => window.scrollTo({ top: 0 })}
      className="group flex w-fit shrink-0 items-center gap-2 rounded-surface text-ink transition-colors hover:text-accent sm:gap-2.5"
    >
      <img
        src={full ? BRAND_LOGO_URL : retacchiMark}
        alt=""
        width={full ? 120 : 36}
        height={full ? 40 : 36}
        draggable={false}
        className={cn("shrink-0 object-contain", full ? "h-10 w-[120px]" : "size-9")}
      />
      <span className={cn(full ? "sr-only" : "whitespace-nowrap font-brand text-[15px] font-bold tracking-[-0.025em] sm:text-[17px]")}>
        {BRAND_NAME}
      </span>
    </a>
  );
}

/* ---------- Header ---------- */

interface HeaderProps {
  theme: Theme;
  onTheme: (theme: Theme) => void;
}

export function Header({ theme, onTheme }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const other = theme === "light" ? "graphite" : "light";
  const iconButton =
    "flex size-10 items-center justify-center rounded-button text-soft hover:bg-well hover:text-ink pointer-coarse:size-11";

  return (
    <header className="border-t-[3px] border-t-brand border-b border-line">
      <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-6 px-4 sm:px-6">
        <Brand />
        <nav aria-label="Main" className="ml-auto hidden gap-5 text-[15px] whitespace-nowrap split:flex lg:gap-6">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className={linkStyle}>
              {l.label}
            </a>
          ))}
        </nav>
        <Segmented
          label="Theme"
          size="sm"
          value={theme}
          options={[
            { value: "light", label: "Light" },
            { value: "graphite", label: "Graphite" },
          ]}
          onChange={onTheme}
          className="max-split:ml-auto max-sm:hidden"
        />
        <div className="-mr-2 flex max-sm:ml-auto split:hidden">
          <button
            type="button"
            className={cn(iconButton, "sm:hidden")}
            aria-label={`Switch to the ${other} theme`}
            onClick={() => onTheme(other)}
          >
            <Contrast size={20} aria-hidden />
          </button>
          <button
            type="button"
            className={iconButton}
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
          </button>
        </div>
      </div>
      <nav id="site-menu" aria-label="Main" hidden={!open} className="border-t border-line px-4 py-2 sm:px-6 split:hidden">
        {LINKS.map((l) => (
          <a key={l.href} href={l.href} onClick={() => setOpen(false)} className={cn(linkStyle, "flex h-11 items-center")}>
            {l.label}
          </a>
        ))}
      </nav>
    </header>
  );
}

/* ---------- Related tools ---------- */

interface ToolListProps {
  current: Tool;
  onSame: () => void;
}

export function ToolList({ current, onSame }: ToolListProps) {
  return (
    <nav id="tools" aria-labelledby="tools-title" className="scroll-mt-6 [@media(min-height:780px)]:lg:sticky [@media(min-height:780px)]:lg:top-6">
      <h2 id="tools-title" className="font-head text-[22px] leading-7 font-bold">
        Logo tools
      </h2>
      <p className="mt-1.5 text-sm text-soft">Each one sets up the editor above for a different job. Your logo stays loaded.</p>
      {TOOL_GROUPS.map((group) => (
        <div key={group.title} className="mt-5">
          <h3 className="text-[15px] font-medium">{group.title}</h3>
          <ul className="mt-1.5 space-y-2.5 border-l border-line pl-3.5">
            {group.tools
              .filter((t) => canSaveWebp || t.slug !== "png-to-webp")
              .map((t) => (
                <li key={t.slug} className="text-sm">
                  <a
                    href={`#/${t.slug}`}
                    aria-current={t.slug === current.slug ? "page" : undefined}
                    onClick={(e: MouseEvent) => {
                      if (t.slug !== current.slug) return;
                      e.preventDefault();
                      onSame();
                    }}
                    className={cn(linkStyle, "text-[15px] aria-[current=page]:font-medium aria-[current=page]:text-ink")}
                  >
                    {t.name}
                  </a>
                  <p className="text-soft">{t.summary}</p>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/* ---------- Footer ---------- */

export function Footer() {
  return (
    <footer className="mt-14 border-t border-line">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-4 py-6 text-sm sm:px-6 md:flex-row md:items-center md:justify-between">
        <Brand full />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className={linkStyle}>
              {l.label}
            </a>
          ))}
        </nav>
        <p className="text-soft">&copy; {new Date().getFullYear()} Retacchi | By <a href="https://avtorid.github.io" className={linkStyle} target="_blank" rel="noopener noreferrer">AvtorID</a> Community</p>
      </div>
    </footer>
  );
}
