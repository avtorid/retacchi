import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { loadSample, type Logo } from "../lib/logo";
import { sampleById, type SampleId } from "../lib/samples";
import { HOME, toolBySlug, type Tool } from "../lib/tools";

/** Tracks an element's inner size. */
export function useElementSize<T extends HTMLElement>(): [RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const style = getComputedStyle(el);
      const w = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const h = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      setSize((old) => (old.w === w && old.h === h ? old : { w, h }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

/* ---------- Theme ---------- */

export type Theme = "light" | "graphite";
const THEME_KEY = "retacchi-theme";
// Preserve existing visitors' theme when migrating from the previous site name.
const LEGACY_THEME_KEY = "opm-theme";

export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    if (document.documentElement.dataset.theme === "graphite") return "graphite";
    try {
      if ((localStorage.getItem(THEME_KEY) ?? localStorage.getItem(LEGACY_THEME_KEY)) === "graphite") return "graphite";
    } catch {
      // Private windows can block storage. The default theme still works.
    }
    return "light";
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "graphite" ? "#211B20" : "#FBFDFC");
    try {
      localStorage.setItem(THEME_KEY, theme);
      if (localStorage.getItem(LEGACY_THEME_KEY) !== null) localStorage.removeItem(LEGACY_THEME_KEY);
    } catch {
      // Private windows can block storage. The switch still works for this visit.
    }
  }, [theme]);
  return [theme, setTheme];
}

/* ---------- Tool pages: #/round-logo, #/png-to-jpg, ... ---------- */

const readTool = (): Tool | null => {
  const match = /^#\/([\w-]+)/.exec(window.location.hash);
  return match ? (toolBySlug(match[1]) ?? null) : null;
};

export const initialTool = (): Tool => readTool() ?? HOME;

/** Calls back whenever the address changes to another tool, including the back button. */
export function useToolRoute(onChange: (tool: Tool) => void): void {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  useEffect(() => {
    const listen = () => {
      const tool = readTool() ?? (window.location.hash === "" ? HOME : null);
      if (tool) latest.current(tool);
    };
    window.addEventListener("hashchange", listen);
    return () => window.removeEventListener("hashchange", listen);
  }, []);
}

/* ---------- Sample logos ---------- */

export function useSampleLogo(id: SampleId): Logo | null {
  const [logo, setLogo] = useState<Logo | null>(null);
  useEffect(() => {
    let live = true;
    loadSample(sampleById(id)).then(
      (result) => live && setLogo(result),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [id]);
  return logo;
}

/* ---------- Files dropped or pasted anywhere on the page ---------- */

const firstImage = (files: FileList | null | undefined): File | null => {
  const list = [...(files ?? [])];
  return list.find((f) => f.type.startsWith("image/")) ?? list[0] ?? null;
};

export function useFileDrop(onFile: (file: File) => void): boolean {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const latest = useRef(onFile);
  useEffect(() => {
    latest.current = onFile;
  });

  const reset = useCallback(() => {
    depth.current = 0;
    setOver(false);
  }, []);

  useEffect(() => {
    const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current++;
      setOver(true);
    };
    const move = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current--;
      if (depth.current <= 0) reset();
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      reset();
      const file = firstImage(e.dataTransfer?.files);
      if (file) latest.current(file);
    };
    const paste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!file) return;
      e.preventDefault();
      latest.current(file);
    };

    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", move);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", move);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, [reset]);

  return over;
}
