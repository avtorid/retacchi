import { useSampleLogo, useElementSize } from "../hooks";
import { computeLayout } from "../lib/render";
import { sampleById, svgUrl } from "../lib/samples";
import { EXAMPLES, type Example } from "../lib/tools";
import { OutputCanvas } from "./Output";
import { Button } from "./ui";

/* ---------- Examples ---------- */

const TILE_MAX_HEIGHT = 200;

interface ExampleRowProps {
  example: Example;
  hasOwnLogo: boolean;
  onUse: (example: Example) => void;
}

function ExampleRow({ example, hasOwnLogo, onUse }: ExampleRowProps) {
  const logo = useSampleLogo(example.sample);
  const [cell, box] = useElementSize<HTMLDivElement>();
  const sample = sampleById(example.sample);
  const layout = logo && computeLayout(logo, example.settings);
  const scale = layout ? Math.min(box.w / layout.w, TILE_MAX_HEIGHT / layout.h) : 0;
  const w = layout ? Math.round(layout.w * scale) : 0;
  const h = layout ? Math.round(layout.h * scale) : 0;

  return (
    <article className="grid gap-x-8 gap-y-4 border-t border-line py-6 md:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
      <div>
        <h3 className="font-head text-[17px] leading-6 font-bold">{example.title}</h3>
        <p className="mt-1.5 text-[15px] text-soft">{example.body}</p>
        <Button tone="secondary" className="mt-3.5 h-9 px-3 text-sm pointer-coarse:h-11" onClick={() => onUse(example)}>
          {hasOwnLogo ? "Apply to my logo" : "Try this example"}
        </Button>
      </div>
      <div className="grid grid-cols-2 items-start gap-4">
        <figure>
          <div ref={cell}>
            <div className="checker flex items-center justify-center" style={{ width: w || "100%", height: h || 140 }}>
              {layout && (
                <img
                  src={svgUrl(sample.svg)}
                  draggable={false}
                  alt={`${sample.name} logo with no background`}
                  style={{ width: layout.src.w * scale, height: layout.src.h * scale }}
                />
              )}
            </div>
          </div>
          <figcaption className="mt-2 text-sm text-soft">Before: transparent PNG</figcaption>
        </figure>
        <figure>
          <div className="flex" style={{ height: h || 140 }}>
            {logo && layout && w > 0 && (
              <OutputCanvas
                logo={logo}
                settings={example.settings}
                width={w}
                height={h}
                radius={layout.radius * scale}
                label={`${sample.name} logo with a background added`}
              />
            )}
          </div>
          <figcaption className="mt-2 text-sm text-soft">After: {example.recipe}</figcaption>
        </figure>
      </div>
    </article>
  );
}

interface ExamplesProps {
  hasOwnLogo: boolean;
  onUse: (example: Example) => void;
}

export function Examples({ hasOwnLogo, onUse }: ExamplesProps) {
  return (
    <section id="examples" aria-labelledby="examples-title" className="scroll-mt-6">
      <h2 id="examples-title" className="font-head text-[22px] leading-7 font-bold">
        Examples
      </h2>
      <p className="mt-1.5 mb-5 max-w-[62ch]">Four common jobs, made with the same editor. Open one to see its settings, then swap in your own logo.</p>
      {EXAMPLES.map((e) => (
        <ExampleRow key={e.id} example={e} hasOwnLogo={hasOwnLogo} onUse={onUse} />
      ))}
    </section>
  );
}

/* ---------- How it works ---------- */

const STEPS = [
  {
    title: "Add your logo",
    body: "Upload, drop, or paste a PNG with a transparent background. WebP and SVG files work too.",
  },
  {
    title: "Choose the background",
    body: "Pick one color, or blend up to eight in a linear, radial, or conic gradient. The preview updates as you drag.",
  },
  {
    title: "Save the result",
    body: "Set the format and width, then download the file or copy the image straight into a document.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="mt-10 scroll-mt-6">
      <h2 id="how-title" className="font-head text-[22px] leading-7 font-bold">
        How it works
      </h2>
      <p className="mt-1.5 max-w-[62ch]">
        A transparent logo takes on whatever color is behind it. This tool puts a fixed background in its place and saves the
        result as a new file. Your original isn't changed.
      </p>
      <ol className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <h3 className="font-medium">
              {i + 1}. {s.title}
            </h3>
            <p className="mt-1 text-[15px] text-soft">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- Questions ---------- */

const QUESTIONS = [
  {
    q: "Is my logo uploaded anywhere?",
    a: "No. The editor runs entirely in your browser, so the file never leaves your device.",
  },
  {
    q: "Why can't I see the background?",
    a: "Your file probably has no transparent areas. The editor tells you when that happens. Add padding to show the background around the logo, or export the logo again without its own background.",
  },
  {
    q: "What does the contrast check do?",
    a: "It compares the outline of your logo with the background right behind it. If the two are too close, Fix contrast makes your color lighter or darker while keeping its hue.",
  },
  {
    q: "Which format should I save?",
    a: "PNG stays sharp and keeps rounded corners transparent. JPG suits forms and email tools that don't take PNG. WebP is usually the smallest file for a website.",
  },
];

export function Questions() {
  return (
    <section id="questions" aria-labelledby="questions-title" className="mt-10 scroll-mt-6">
      <h2 id="questions-title" className="font-head text-[22px] leading-7 font-bold">
        Questions
      </h2>
      <div className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {QUESTIONS.map((item) => (
          <div key={item.q}>
            <h3 className="font-medium">{item.q}</h3>
            <p className="mt-1 text-[15px] text-soft">{item.a}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
