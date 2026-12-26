import { useCallback, useEffect, useRef, useState } from "react";
import { Redo2, Undo2 } from "lucide-react";
import { BackgroundControls, type SettingsPatch } from "./components/BackgroundControls";
import { Examples, HowItWorks, Questions } from "./components/Guide";
import { LogoInput } from "./components/LogoInput";
import { Export, Preview } from "./components/Output";
import { ShapeControls } from "./components/ShapeControls";
import { Footer, Header, ToolList } from "./components/Site";
import { IconButton, TextButton } from "./components/ui";
import { initialTool, useFileDrop, useTheme, useToolRoute } from "./hooks";
import { useHistory } from "./hooks/useHistory";
import { BRAND_NAME } from "./lib/brand";
import { loadLogo, loadSample, LogoError, type Logo } from "./lib/logo";
import { canSaveWebp } from "./lib/render";
import { sampleById, type Sample } from "./lib/samples";
import { describeChange, settingsFor, type Example, type Tool } from "./lib/tools";
import type { Settings } from "./lib/types";

const supported = (s: Settings): Settings => (s.format === "webp" && !canSaveWebp ? { ...s, format: "png" } : s);

export default function App() {
  const [theme, setTheme] = useTheme();
  const [tool, setTool] = useState<Tool>(initialTool);
  const history = useHistory<Settings>(() => supported(settingsFor(tool)), describeChange);
  const { value: settings, set: setSettings } = history;
  const [activeStop, setActiveStop] = useState(() => settings.gradient.stops[0].id);
  const [logo, setLogo] = useState<Logo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const editor = useRef<HTMLDivElement>(null);

  const update = useCallback(
    (patch: SettingsPatch, options?: { separate?: boolean }) =>
      setSettings((s) => ({ ...s, ...(typeof patch === "function" ? patch(s) : patch) }), options),
    [setSettings],
  );

  /** Loads a logo. If a newer one is requested meanwhile, the older result is dropped. */
  const open = useCallback(async (load: () => Promise<Logo>, showBusy: boolean) => {
    const id = ++request.current;
    setError(null);
    setBusy(showBusy);
    try {
      const next = await load();
      if (id === request.current) setLogo(next);
      else if (!next.isSample) URL.revokeObjectURL(next.url);
    } catch (e) {
      if (id === request.current) setError(e instanceof LogoError ? e.message : "Something went wrong opening that file. Try again.");
    } finally {
      if (id === request.current) setBusy(false);
    }
  }, []);

  const openFile = useCallback((file: File) => void open(() => loadLogo(file), true), [open]);
  const openSample = useCallback((sample: Sample) => void open(() => loadSample(sample), false), [open]);

  // Start with a sample so the result is visible right away.
  useEffect(() => openSample(sampleById(initialTool().sample)), [openSample]);

  // Free the previous upload once it has been replaced.
  useEffect(() => {
    if (!logo || logo.isSample) return;
    return () => URL.revokeObjectURL(logo.url);
  }, [logo]);

  useEffect(() => {
    document.title = `${tool.name} | ${BRAND_NAME}`;
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", document.title);
  }, [tool]);

  const toTop = () => window.scrollTo({ top: 0 });

  const usesSample = !logo || logo.isSample;

  useToolRoute((next) => {
    if (next.slug === tool.slug) return;
    setTool(next);
    setSettings((s) => supported(settingsFor(next, s)), { separate: true });
    if (usesSample) openSample(sampleById(next.sample));
    toTop();
  });

  const applyExample = (example: Example) => {
    setSettings(example.settings, { separate: true });
    setActiveStop(example.settings.gradient.stops[0].id);
    if (usesSample) openSample(sampleById(example.sample));
    editor.current?.scrollIntoView({ block: "start" });
  };

  const dropping = useFileDrop(openFile);

  return (
    <>
      <Header theme={theme} onTheme={setTheme} />

      <main className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="pt-6 pb-5">
          <h1 className="font-head text-[28px] leading-9 font-bold tracking-[-0.015em] sm:text-[32px] sm:leading-10">{tool.name}</h1>
          <p className="mt-1 max-w-[92ch] text-soft">{tool.intro}</p>
        </div>

        {/* On phones the two columns dissolve, so the preview can sit between the logo and the controls. */}
        <div
          ref={editor}
          className="tool flex scroll-mt-4 flex-col rounded-surface border border-line split:grid split:grid-cols-[minmax(0,6fr)_minmax(0,7fr)] lg:grid-cols-[minmax(440px,5fr)_7fr]"
        >
          <div className="contents split:block split:border-r split:border-line">
            <div className="order-1 flex min-h-12 items-center justify-between px-4 sm:px-5">
              <h2 className="font-head text-lg font-bold">Editor</h2>
              <div className="flex items-center gap-1">
                <IconButton label="Undo" disabled={!history.canUndo} onClick={history.undo}>
                  <Undo2 size={17} aria-hidden />
                </IconButton>
                <IconButton label="Redo" disabled={!history.canRedo} onClick={history.redo}>
                  <Redo2 size={17} aria-hidden />
                </IconButton>
                <TextButton
                  className="ml-2"
                  onClick={() => setSettings(supported(settingsFor(tool)), { separate: true })}
                >
                  Reset
                </TextButton>
              </div>
            </div>
            <LogoInput logo={logo} busy={busy} error={error} onFile={openFile} onSample={openSample} className="order-2" />
            <BackgroundControls
              settings={settings}
              logo={logo}
              activeStop={activeStop}
              onActiveStop={setActiveStop}
              onChange={update}
              className="order-4 max-split:border-t-0"
            />
            <ShapeControls settings={settings} logo={logo} onChange={update} className="order-5" />
          </div>
          <div className="contents split:block">
            <div className="contents split:sticky split:top-4 split:block">
              <Preview
                logo={logo}
                settings={settings}
                onSettings={(next) => setSettings(next, { separate: true })}
                className="order-3 z-20 max-split:border-t max-split:border-line split:rounded-tr-surface [@media(min-height:560px)]:max-split:sticky [@media(min-height:560px)]:max-split:top-0"
              />
              <Export logo={logo} settings={settings} onChange={update} className="order-6 max-split:border-t max-split:border-line" />
            </div>
          </div>
        </div>

        <div className="mt-12 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_272px]">
          <div>
            <Examples hasOwnLogo={!usesSample} onUse={applyExample} />
            <HowItWorks />
            <Questions />
          </div>
          <aside>
            <ToolList current={tool} onSame={toTop} />
          </aside>
        </div>
      </main>

      <Footer />

      {dropping && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-canvas/85 p-4">
          <p className="rounded-surface border-2 border-dashed border-accent bg-canvas px-10 py-8 font-head text-[22px] font-bold">
            Drop your logo anywhere
          </p>
        </div>
      )}
    </>
  );
}
