import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Audience } from "@/lib/audience";

interface SplashProps {
  onChoose: (audience: Audience) => void;
}

const SIDES: {
  audience: Audience;
  title: string;
  body: string;
  cta: string;
  className: string;
  ctaClassName: string;
  /** The hover/touch texture: a different one per side, in the side's own ink. */
  texture: string;
}[] = [
  {
    audience: "athlete",
    title: "I train.",
    body: "See what your training history adds up to: how often you showed up, what got heavier, and what your PRs look like.",
    cta: "Continue as an athlete",
    className: "bg-black text-white focus-visible:outline-white",
    ctaClassName: "group-hover:bg-white group-hover:text-black group-focus-visible:bg-white group-focus-visible:text-black",
    texture: "radial-gradient(circle, rgb(255 255 255 / 0.55) 1.5px, transparent 1.5px) 0 0 / 22px 22px",
  },
  {
    audience: "coach",
    title: "I coach.",
    body: "Review an athlete's training from the export they send you. Their file stays in your browser.",
    cta: "Continue as a coach",
    className: "bg-white text-black focus-visible:outline-black",
    ctaClassName: "group-hover:bg-black group-hover:text-white group-focus-visible:bg-black group-focus-visible:text-white",
    texture:
      "linear-gradient(rgb(0 0 0 / 0.4) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, rgb(0 0 0 / 0.4) 1px, transparent 1px) 0 0 / 28px 28px",
  },
];

// Prototype: the mark's own seven-segment geometry (24 tip to tip, 8 thick) as
// a tiling background. Unlit "8"s fill the circle; the same digit as the mark's
// "5" lights up in a smaller circle right under the pointer.
const SEG = {
  a: "6,4 10,0 26,0 30,4 26,8 10,8",
  b: "32,6 36,10 36,26 32,30 28,26 28,10",
  c: "32,34 36,38 36,54 32,58 28,54 28,38",
  d: "6,60 10,56 26,56 30,60 26,64 10,64",
  e: "4,34 8,38 8,54 4,58 0,54 0,38",
  f: "4,6 8,10 8,26 4,30 0,26 0,10",
  g: "6,32 10,28 26,28 30,32 26,36 10,36",
};
function digitTile(segments: (keyof typeof SEG)[], ink: string, opacity: number): string {
  const polys = segments.map((k) => `<polygon points='${SEG[k]}' fill='${ink}' fill-opacity='${opacity}'/>`).join("");
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='76' viewBox='-4 -6 44 76'>${polys}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
// Reveal circle around the pointer, minus the text block (measured into --cx/--cy/--cw/--ch
// on pointer events), so a texture never sits behind a word.
function revealMask(radius: number): React.CSSProperties {
  const value = `radial-gradient(circle ${radius}px at var(--tx, 50%) var(--ty, 50%), #000 0%, transparent 100%), linear-gradient(rgb(0 0 0 / 0.85), rgb(0 0 0 / 0.85))`;
  const size = `100% 100%, var(--cw, 0px) var(--ch, 0px)`;
  const position = `0 0, var(--cx, 0px) var(--cy, 0px)`;
  return {
    maskImage: value,
    WebkitMaskImage: value,
    maskSize: size,
    WebkitMaskSize: size,
    maskPosition: position,
    WebkitMaskPosition: position,
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskComposite: "subtract",
    WebkitMaskComposite: "source-out",
  };
}
const ALL = ["a", "b", "c", "d", "e", "f", "g"] as const;
const FIVE = ["a", "f", "g", "c", "d"] as const;
const useSegments = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("segments");

/** How long the chosen side takes to fill the screen before the page behind it appears. */
const TAKEOVER_MS = 450;

// How much of the screen each side gets: even at rest, a little more for the
// side being pointed at, all of it for the side that was picked.
function grow(side: Audience, hovered: Audience | null, chosen: Audience | null): number {
  if (chosen) return chosen === side ? 1 : 0;
  if (hovered) return hovered === side ? 1.5 : 1;
  return 1;
}

function prefersReducedMotion(): boolean {
  // No matchMedia (jsdom) means no animation to wait for.
  return typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The first-visit split screen. Fixed black and white in both modes on purpose:
 * it is the one place the page is not themed, so the accent and the light/dark
 * choice do not change which side is which. Each half is one button, so the
 * whole panel is the target.
 *
 * The motion is all `flex-grow` and color: a side widens when pointed at or
 * focused, and the one picked fills the screen before the upload page replaces
 * it. With reduced motion the choice applies immediately and nothing moves.
 */
export function Splash({ onChoose }: SplashProps) {
  const [hovered, setHovered] = useState<Audience | null>(null);
  const [chosen, setChosen] = useState<Audience | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // The texture is revealed through a soft circle that follows the pointer (a
  // finger, on touch). Set on the element as custom properties so it costs no
  // React render per move; with reduced motion the circle stays put.
  function track(e: React.PointerEvent<HTMLButtonElement>) {
    if (prefersReducedMotion()) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--tx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--ty", `${e.clientY - r.top}px`);
    const c = e.currentTarget.querySelector<HTMLElement>("[data-content]")?.getBoundingClientRect();
    if (c) {
      const pad = 14;
      e.currentTarget.style.setProperty("--cx", `${c.left - r.left - pad}px`);
      e.currentTarget.style.setProperty("--cy", `${c.top - r.top - pad}px`);
      e.currentTarget.style.setProperty("--cw", `${c.width + pad * 2}px`);
      e.currentTarget.style.setProperty("--ch", `${c.height + pad * 2}px`);
    }
  }

  function choose(audience: Audience) {
    if (chosen) return;
    if (prefersReducedMotion()) return onChoose(audience);
    setChosen(audience);
    timer.current = window.setTimeout(() => onChoose(audience), TAKEOVER_MS);
  }

  return (
    <main
      aria-label="Choose how you'll use Swift"
      className="flex min-h-svh flex-col overflow-hidden md:flex-row"
    >
      <h1 className="sr-only">Swift. Training insights, no strings attached.</h1>
      {SIDES.map((side) => {
        const dismissed = chosen !== null && chosen !== side.audience;
        return (
          <button
            key={side.audience}
            type="button"
            onClick={() => choose(side.audience)}
            onMouseEnter={() => setHovered(side.audience)}
            onMouseLeave={() => setHovered(null)}
            onPointerMove={track}
            onPointerDown={track}
            onFocus={() => setHovered(side.audience)}
            onBlur={() => setHovered(null)}
            style={{ flexGrow: grow(side.audience, hovered, chosen) }}
            className={`group relative flex min-h-0 min-w-0 basis-0 flex-col items-start justify-center gap-4 overflow-hidden px-8 py-10 text-left outline-offset-[-6px] focus-visible:outline-2 motion-safe:transition-[flex-grow] motion-safe:duration-500 motion-safe:ease-out sm:px-14 md:px-16 lg:px-24 ${side.className}`}
          >
            <span
              aria-hidden="true"
              style={{
                ...(useSegments
                  ? { backgroundImage: digitTile([...ALL], side.audience === "athlete" ? "#fff" : "#000", 0.16) }
                  : { background: side.texture }),
                ...revealMask(260),
              }}
              className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-active:opacity-100 motion-safe:transition-opacity motion-safe:duration-500 forced-colors:hidden"
            />
            {useSegments && (
              <span
                aria-hidden="true"
                style={{
                  backgroundImage: digitTile([...FIVE], side.audience === "athlete" ? "#fff" : "#000", 0.9),
                ...revealMask(110),
                }}
                className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-active:opacity-100 motion-safe:transition-opacity motion-safe:duration-500 forced-colors:hidden"
              />
            )}
            <span
              data-content
              className={`relative flex shrink-0 flex-col items-start gap-4 md:w-[26rem] motion-safe:transition-opacity motion-safe:duration-300 ${dismissed ? "opacity-0" : ""}`}
            >
              <span className="text-5xl font-semibold tracking-tight sm:text-6xl">{side.title}</span>
              <span className="max-w-sm text-pretty text-base leading-relaxed opacity-80 md:min-h-[6.5rem]">
                {side.body}
              </span>
              <span
                className={`mt-2 inline-flex items-center gap-2 rounded-full border border-current px-4 py-2 text-sm font-medium motion-safe:transition-colors motion-safe:duration-200 ${side.ctaClassName}`}
              >
                {side.cta}
                <ArrowRight
                  className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1 motion-safe:group-focus-visible:translate-x-1"
                  aria-hidden="true"
                />
              </span>
            </span>
          </button>
        );
      })}
    </main>
  );
}
