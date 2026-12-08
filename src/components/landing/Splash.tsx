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
  className: string;
  /** The hover/touch texture: a different one per side, in the side's own ink. */
  texture: string;
}[] = [
  {
    audience: "athlete",
    title: "I'm an athlete.",
    body: "See what your training history adds up to: how often you showed up, what got heavier, and what your PRs look like.",
    className: "bg-black text-white focus-visible:outline-white",
    // Knurling, as on a barbell grip: both diagonals drawn in one small square tile that repeats
    // exactly, so every repeat lands on the pixel grid the same way. (Long repeating diagonals
    // at a spacing that is not a whole number of pixels anti-alias unevenly.)
    texture: `${["45deg", "-45deg"]
      .map(
        (dir) =>
          `linear-gradient(${dir}, transparent calc(50% - 0.75px), rgb(255 255 255 / 0.7) calc(50% - 0.75px) calc(50% + 0.75px), transparent calc(50% + 0.75px)) 0 0 / 14px 14px`,
      )
      .join(", ")}`,
  },
  {
    audience: "coach",
    title: "I'm a coach.",
    body: "Turn the export an athlete sends you into a report with your name and logo. Their file stays in your browser.",
    className: "bg-white text-black focus-visible:outline-black",
    texture:
      "linear-gradient(rgb(0 0 0 / 0.7) 1px, transparent 1px) 0 0 / 22px 22px, linear-gradient(90deg, rgb(0 0 0 / 0.7) 1px, transparent 1px) 0 0 / 22px 22px",
  },
];

// Reveal circle around the pointer, minus a soft ellipse over the text block (measured into --cx/--cy/--cw/--ch
// on mount, on resize, and on pointer and focus events), so a texture never sits behind a word.
function revealMask(radius: number): React.CSSProperties {
  const value = `radial-gradient(circle ${radius}px at var(--tx, 50%) var(--ty, 50%), #000 0%, transparent 100%), radial-gradient(closest-side, rgb(0 0 0 / 0.85) 60%, transparent 100%)`;
  const size = `100% 100%, calc(var(--cw, 0px) * 1.7) calc(var(--ch, 0px) * 1.7)`;
  const position = `0 0, calc(var(--cx, 0px) - var(--cw, 0px) * 0.35) calc(var(--cy, 0px) - var(--ch, 0px) * 0.35)`;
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
 * choice do not change which side is which.
 *
 * Each half is one button, so the whole panel is the target. That is why there
 * is no "Continue as" label or pill: a bordered, filled label read as the click
 * target when it was not. The headline names the persona, the paragraph says
 * what it is for, and one arrow beside the headline is the only cue. It slides
 * in for the half in use and is always visible on a coarse pointer, where
 * there is no hover and a tap chooses at once.
 *
 * The motion is `flex-grow`, color and a texture: a side widens when pointed at
 * or focused, a decorative texture (aria-hidden, never takes a click, hidden in
 * forced colors) is revealed in a soft circle that follows the pointer, and the
 * one picked fills the screen before the upload page replaces it. The texture is
 * dimmed behind the text block, measured on mount, resize, pointer and focus, so
 * it works however a half became active. With reduced motion the choice applies
 * immediately and nothing moves.
 */
export function Splash({ onChoose }: SplashProps) {
  const [hovered, setHovered] = useState<Audience | null>(null);
  const [chosen, setChosen] = useState<Audience | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Measure each half's text block up front and whenever it changes size, so the texture is
  // dimmed behind the copy however a half became active (a cursor already resting over it,
  // a keyboard focus, a touch), not only after a pointer move.
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !root.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const button = entry.target.closest("button");
        if (button) measureText(button);
      }
    });
    root.current.querySelectorAll("[data-content]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // The texture is revealed through a soft circle that follows the pointer (a
  // finger, on touch). Set on the element as custom properties so it costs no
  // React render per move; with reduced motion the circle stays put.
  function measureText(button: HTMLButtonElement) {
    const r = button.getBoundingClientRect();
    const c = button.querySelector<HTMLElement>("[data-content]")?.getBoundingClientRect();
    if (!c) return;
    const pad = 14;
    button.style.setProperty("--cx", `${c.left - r.left - pad}px`);
    button.style.setProperty("--cy", `${c.top - r.top - pad}px`);
    button.style.setProperty("--cw", `${c.width + pad * 2}px`);
    button.style.setProperty("--ch", `${c.height + pad * 2}px`);
  }

  function track(e: React.PointerEvent<HTMLButtonElement>) {
    if (prefersReducedMotion()) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--tx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--ty", `${e.clientY - r.top}px`);
    measureText(e.currentTarget);
  }

  function choose(audience: Audience) {
    if (chosen) return;
    if (prefersReducedMotion()) return onChoose(audience);
    setChosen(audience);
    timer.current = window.setTimeout(() => onChoose(audience), TAKEOVER_MS);
  }

  return (
    <main
      ref={root}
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
            onFocus={(e) => {
              setHovered(side.audience);
              // No pointer to measure from: a keyboard focus still dims the texture behind the text.
              measureText(e.currentTarget);
            }}
            onBlur={() => setHovered(null)}
            style={{ flexGrow: grow(side.audience, hovered, chosen) }}
            className={`group relative flex min-h-0 min-w-0 basis-0 flex-col items-start justify-center gap-4 overflow-hidden px-8 py-10 text-left outline-offset-[-6px] focus-visible:outline-2 motion-safe:transition-[flex-grow] motion-safe:duration-500 motion-safe:ease-out sm:px-14 md:px-16 lg:px-24 ${side.className}`}
          >
            <span
              aria-hidden="true"
              style={{
                background: side.texture,
                ...revealMask(260),
              }}
              className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-active:opacity-100 motion-safe:transition-opacity motion-safe:duration-500 forced-colors:hidden"
            />
            <span
              data-content
              className={`relative flex shrink-0 flex-col items-start gap-4 md:w-[28rem] motion-safe:transition-opacity motion-safe:duration-300 ${dismissed ? "opacity-0" : ""}`}
            >
              <span className="flex items-center gap-3 text-4xl font-semibold tracking-tight sm:text-5xl">
                {side.title}
                {/* The one cue that the half is a control: it slides in for the half in use, and stays
                    visible at rest on touch, where there is no hover to reveal it. */}
                <ArrowRight
                  className="size-6 shrink-0 -translate-x-3 opacity-0 pointer-coarse:translate-x-0 pointer-coarse:opacity-100 sm:size-9 motion-safe:transition-[opacity,transform] motion-safe:duration-300 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 group-active:translate-x-0 group-active:opacity-100"
                  aria-hidden="true"
                />
              </span>
              <span className="max-w-sm text-pretty text-base leading-relaxed opacity-80 md:min-h-[6.5rem]">
                {side.body}
              </span>
            </span>
          </button>
        );
      })}
    </main>
  );
}
