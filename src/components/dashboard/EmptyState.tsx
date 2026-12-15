import { useCallback, useRef, useState, type DragEvent, type ReactNode } from "react";
import { AlertCircle, ChevronDown, Loader2, Lock, PersonStanding, Upload } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { capturePointer } from "@/lib/pointerCapture";
import { cn } from "@/lib/utils";

/** The part of an optional upload's state an empty state reads (`BodyCompState`, `NutritionState`). */
export type UploadPromptState = { status: "idle" } | { status: "loading" } | { status: "error"; message: string } | { status: "ready" };

/**
 * What a view shows before the optional file it is built from exists (InBody on Body composition, MyFitnessPal on Nutrition). It was a
 * sentence over a dashed dropzone; it is now the view's front page: what the view shows, in the app's own words, one filled button that
 * opens the file picker, which file that is, and a sketch of the view beside it.
 *
 * - **One control.** The button is the only thing to focus or click. The whole card also takes a dropped file, a shortcut for a mouse,
 *   never the only way: the button does the same by keyboard or touch.
 * - **The sketch is decoration, not data** (`EmptyStatePreview`): gray shapes in the view's layout, no numbers, no axes, `aria-hidden`,
 *   hidden on a phone, where it would push the button down, and in forced colors, where it would draw as outlines only.
 * - **It says what the view shows and nothing more.** No praise of the feature, no promise the view does not keep: the points are
 *   what is on the page once a file is in.
 * - "Your files" is plural on purpose: by the time any dashboard view is showing, a SugarWOD log is loaded as well.
 */
export function FileEmptyState({
  state,
  onFile,
  eyebrow,
  title,
  points,
  buttonLabel,
  loadingLabel,
  which,
  steps,
  preview,
  accept,
  children,
}: {
  state: UploadPromptState;
  onFile: (file: File) => void;
  /** The source, above the title (the InBody mark, or the app's name). */
  eyebrow: ReactNode;
  title: string;
  /** What the view shows once the file is in, one short line each. */
  points: readonly string[];
  buttonLabel: string;
  loadingLabel: string;
  /** Which file to choose, in one line, under the button. */
  which: string;
  /** How to get the file, opened from "How to export" when given. */
  steps?: readonly string[] | undefined;
  preview: "body" | "nutrition";
  /** The file types the picker offers; a CSV when not given. */
  accept?: string | undefined;
  /** One or two sentences under the title. */
  children: ReactNode;
}) {
  const loading = state.status === "loading";
  const drop = useFileDrop(onFile, loading);

  return (
    <section
      aria-label={title}
      {...drop.handlers}
      className={cn(
        "relative overflow-hidden rounded-xl border border-border bg-card",
        "bg-[radial-gradient(120%_90%_at_100%_0%,var(--accent-subtle),transparent_60%)]",
        drop.active && "border-primary"
      )}
    >
      <div className="grid gap-10 p-6 sm:p-10 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-center">
        <div className="flex max-w-xl flex-col gap-5">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">{eyebrow}</div>
          <div className="flex flex-col gap-3">
            <h2 className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
            <p className="text-pretty leading-relaxed text-muted-foreground">{children}</p>
          </div>

          <ul className="flex flex-col gap-2 text-sm">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>

          {state.status === "error" ? (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertTitle>That file didn't work</AlertTitle>
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <FileButton onFile={onFile} loading={loading} label={buttonLabel} loadingLabel={loadingLabel} size="lg" accept={accept} />
              <span className="hidden text-sm text-muted-foreground pointer-fine:inline">or drop it anywhere on this card</span>
            </div>
            <p className="text-xs text-muted-foreground">{which}</p>
          </div>

          {steps && steps.length > 0 ? <HowToExport steps={steps} /> : null}

          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3.5" aria-hidden="true" />
            Your files never leave this browser.
          </p>
        </div>

        <EmptyStatePreview kind={preview} />
      </div>

      {drop.active ? (
        <div
          className="pointer-events-none absolute inset-2 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-background/85 text-sm font-medium"
          aria-hidden="true"
        >
          <Upload className="mr-2 size-4 text-primary" />
          Drop the file to add it
        </div>
      ) : null}
    </section>
  );
}

/**
 * The small form, for a view that needs something added elsewhere or a file it shares with another view: an icon, what is needed, and
 * the actions that get it (the primary one filled). Protein, Intake and weight, Relative strength and the Body and training report use it.
 */
export function CompactEmptyState({
  icon,
  title,
  children,
  actions,
  testId,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  testId?: string;
}) {
  return (
    <section
      aria-label={title}
      data-testid={testId}
      className="flex flex-col items-start gap-4 rounded-xl border border-border bg-card p-6 sm:flex-row sm:p-8"
    >
      <div
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-primary [&_svg]:size-5"
        aria-hidden="true"
      >
        {icon}
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          <div className="max-w-xl text-pretty text-sm leading-relaxed text-muted-foreground">{children}</div>
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
      </div>
    </section>
  );
}

/**
 * A view that divides by body weight and has none (Relative strength, Protein, the Body and training report). Either source works, so
 * both are offered: the InBody file here, and a weigh-in on the Body composition page, where the weigh-in form is. Each action shows only
 * when its handler is passed.
 */
export function NeedsBodyWeight({
  title,
  children,
  onBodyCompFile,
  onOpenBody,
  testId,
}: {
  title: string;
  children: ReactNode;
  onBodyCompFile?: ((file: File) => void) | undefined;
  onOpenBody?: (() => void) | undefined;
  testId?: string;
}) {
  const actions =
    onBodyCompFile || onOpenBody ? (
      <>
        {onBodyCompFile ? <FileButton onFile={onBodyCompFile} label="Add your InBody file" loadingLabel="Reading your scans…" /> : null}
        {onOpenBody ? (
          <Button variant="outline" onClick={onOpenBody}>
            Log a weigh-in
          </Button>
        ) : null}
      </>
    ) : undefined;
  return (
    <CompactEmptyState icon={<PersonStanding />} title={title} actions={actions} {...(testId ? { testId } : {})}>
      {children}
    </CompactEmptyState>
  );
}

/** The filled button that opens the file picker, with a spinner and its own words while the file is read. */
export function FileButton({
  onFile,
  loading = false,
  label,
  loadingLabel,
  size = "default",
  accept = ".csv,text/csv",
}: {
  onFile: (file: File) => void;
  loading?: boolean;
  label: string;
  loadingLabel: string;
  size?: "default" | "lg";
  accept?: string | undefined;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button size={size} onClick={() => inputRef.current?.click()} disabled={loading} aria-busy={loading}>
        {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
        {loading ? loadingLabel : label}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        tabIndex={-1}
        // The button is the control; this input is only what it clicks (as in FilePickerButton).
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
    </>
  );
}

function HowToExport({ steps }: { steps: readonly string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        className="flex items-center gap-1 self-start text-sm text-accent-link underline-offset-4 hover:underline"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        How to export
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open ? (
        <ol className="flex flex-col gap-2 text-sm">
          {steps.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border font-mono text-[11px]">
                {i + 1}
              </span>
              <span className="text-muted-foreground">{step}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

/** A dropped file on the whole card. `active` while a drag is over it; ignored while a file is being read. */
function useFileDrop(onFile: (file: File) => void, busy: boolean) {
  const [active, setActive] = useState(false);
  // dragenter/dragleave fire for every child crossed, so count them rather than trusting the last event.
  const depth = useRef(0);
  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");

  const onDragEnter = useCallback((e: DragEvent<HTMLElement>) => {
    if (busy || !hasFiles(e)) return;
    e.preventDefault();
    depth.current += 1;
    setActive(true);
  }, [busy]);
  const onDragOver = useCallback((e: DragEvent<HTMLElement>) => {
    if (busy || !hasFiles(e)) return;
    e.preventDefault();
  }, [busy]);
  const onDragLeave = useCallback(() => {
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setActive(false);
  }, []);
  const onDrop = useCallback((e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    depth.current = 0;
    setActive(false);
    if (busy) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) onFile(file);
  }, [busy, onFile]);

  return { active, handlers: { onDragEnter, onDragOver, onDragLeave, onDrop } };
}

// Fixed shapes, so the sketch is the same on every visit and never reads as someone's data.
const NUTRITION_BARS = [62, 70, 54, 78, 66, 40, 72, 68, 58, 74, 80, 46, 64, 70, 60, 76, 52, 68, 72, 64];
const BODY_LINES = [
  [30, 34, 31, 38, 36, 42, 40, 46, 44, 50],
  [52, 48, 50, 44, 46, 40, 42, 38, 36, 34],
  [40, 41, 43, 42, 45, 46, 45, 48, 50, 51],
];

/**
 * A gray sketch of the view's layout, beside the copy. Decoration only: see `FileEmptyState`.
 *
 * **It rehearses the real charts' two gestures, without numbers.** Hovering moves a crosshair and a tooltip with gray bars where the values
 * would be (the real charts' tooltip, `charts/ChartPick.tsx`), and dragging across shades a band (the real charts' drag to set the date range,
 * `charts/RangeDrag.tsx`); on Body composition all three rows follow one pointer, as the real small multiples share one axis. The line under
 * it says what the gestures do once a file is in. It stays `aria-hidden` and out of the tab order: it shows nothing a keyboard user misses,
 * since every real chart has its keyboard path (the picker, a focused chart's arrow keys). A finger only hovers, so a touch never steals a
 * scroll; drawing a band takes a mouse or a pen. With reduced motion, nothing animates on its own.
 */
export function EmptyStatePreview({ kind }: { kind: "body" | "nutrition" }) {
  return (
    <div
      aria-hidden="true"
      data-testid="empty-state-preview"
      className="relative hidden select-none md:block forced-colors:hidden"
    >
      <div className="[mask-image:linear-gradient(to_bottom,black_75%,transparent)]">
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-background p-4 shadow-sm">
          {kind === "nutrition" ? <NutritionSketch /> : <BodySketch />}
        </div>
      </div>
      <p className="mt-1 text-center text-xs text-muted-foreground pointer-coarse:hidden">Hover to read a point. Drag across to choose dates.</p>
    </div>
  );
}

const Skeleton = ({ className }: { className: string }) => <div className={cn("rounded bg-muted", className)} />;

/** Where the pointer is over a sketch, as a slot index, and the band a drag has drawn. Shared by every row of one sketch. */
interface SketchPointer {
  hover: number | null;
  band: readonly [number, number] | null;
  handlers: {
    onPointerMove: (e: React.PointerEvent<Element>) => void;
    onPointerDown: (e: React.PointerEvent<Element>) => void;
    onPointerUp: (e: React.PointerEvent<Element>) => void;
    onPointerLeave: () => void;
  };
}

/**
 * The index under the pointer. A bar sketch is `count` equal columns of the element's width; a line sketch is `count` points spaced evenly
 * from edge to edge, so the nearest point wins (the real charts' `BucketLayout` makes the same split).
 */
function slotAt(e: React.PointerEvent<Element>, count: number, layout: "bars" | "points"): number {
  const rect = e.currentTarget.getBoundingClientRect();
  const f = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0;
  const i = layout === "bars" ? Math.floor(f * count) : Math.round(f * (count - 1));
  return Math.min(count - 1, Math.max(0, i));
}

function useSketchPointer(count: number, layout: "bars" | "points"): SketchPointer {
  const [hover, setHover] = useState<number | null>(null);
  const [band, setBand] = useState<readonly [number, number] | null>(null);
  const anchor = useRef<number | null>(null);

  const onPointerMove = useCallback(
    (e: React.PointerEvent<Element>) => {
      const i = slotAt(e, count, layout);
      setHover(i);
      if (anchor.current !== null) setBand([Math.min(anchor.current, i), Math.max(anchor.current, i)]);
    },
    [count, layout]
  );
  const onPointerDown = useCallback(
    (e: React.PointerEvent<Element>) => {
      // A finger is how a page scrolls: it only hovers. A mouse or pen draws a band, as on the real charts.
      if (e.pointerType === "touch") return;
      const i = slotAt(e, count, layout);
      anchor.current = i;
      setBand([i, i]);
      capturePointer(e.currentTarget, e.pointerId);
    },
    [count, layout]
  );
  const onPointerUp = useCallback(() => {
    anchor.current = null;
    // A click that did not move draws no band.
    setBand((b) => (b && b[0] === b[1] ? null : b));
  }, []);
  const onPointerLeave = useCallback(() => {
    if (anchor.current === null) setHover(null);
  }, []);

  return { hover, band, handlers: { onPointerMove, onPointerDown, onPointerUp, onPointerLeave } };
}

/** The real charts' tooltip, as gray bars: a swatch and two values, never a number. */
function TooltipSketch({ leftPct }: { leftPct: number }) {
  // Kept inside the frame: flipped to the left of the crosshair past the middle.
  const flip = leftPct > 55;
  return (
    <div
      data-testid="sketch-tooltip"
      className="pointer-events-none absolute top-1 flex flex-col gap-1.5 rounded-md border border-border bg-background px-2.5 py-2 shadow-md"
      style={flip ? { right: `${100 - leftPct + 3}%` } : { left: `${leftPct + 3}%` }}
    >
      <Skeleton className="h-1.5 w-10" />
      <div className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-primary" />
        <Skeleton className="h-2 w-12 bg-primary/25" />
      </div>
      <Skeleton className="h-1.5 w-8" />
    </div>
  );
}

function NutritionSketch() {
  const n = NUTRITION_BARS.length;
  const { hover, band, handlers } = useSketchPointer(n, "bars");
  const slot = 200 / n;
  return (
    <>
      <div className="grid grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-2 w-10" />
            <Skeleton className={cn("h-4 transition-colors", i === 0 || hover !== null ? "w-14 bg-primary/25" : "w-9")} />
          </div>
        ))}
      </div>
      <Skeleton className="mt-2 h-2 w-20" />
      <div className="relative">
        <svg
          viewBox="0 0 200 90"
          className="h-32 w-full cursor-crosshair touch-pan-y"
          preserveAspectRatio="none"
          data-testid="sketch-chart"
          {...handlers}
        >
          {band ? (
            <rect data-testid="sketch-band" x={band[0] * slot} y={0} width={(band[1] - band[0] + 1) * slot} height={90} className="fill-primary/12" />
          ) : null}
          {NUTRITION_BARS.map((h, i) => {
            const lit = hover === i || (band !== null && i >= band[0] && i <= band[1]);
            return (
              <rect
                key={i}
                x={i * slot + 1.5}
                y={90 - h}
                width={slot - 3}
                height={h}
                rx={1.5}
                className={cn("transition-colors duration-150", lit ? "fill-primary/45" : "fill-muted-foreground/15")}
              />
            );
          })}
          <polyline
            points={NUTRITION_BARS.map((h, i) => `${i * slot + slot / 2},${90 - h - 6}`).join(" ")}
            className="fill-none stroke-primary"
            strokeWidth={1.5}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {hover !== null ? (
            <line
              x1={hover * slot + slot / 2}
              x2={hover * slot + slot / 2}
              y1={0}
              y2={90}
              className="stroke-foreground/30"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
        {hover !== null ? <TooltipSketch leftPct={((hover + 0.5) / n) * 100} /> : null}
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-2 w-16" />
        <Skeleton className="h-2 w-12" />
      </div>
    </>
  );
}

/** A line's values fitted to the 100 by 30 box, 4 units in from top and bottom. */
function sketchY(line: readonly number[], v: number): number {
  const lo = Math.min(...line);
  const hi = Math.max(...line);
  return 26 - ((v - lo) / (hi - lo || 1)) * 22;
}
const sketchX = (i: number, count: number) => (i * 100) / (count - 1);

function BodySketch() {
  const n = BODY_LINES[0]!.length;
  const { hover, band, handlers } = useSketchPointer(n, "points");
  // The row under the pointer takes the accent; with none, the first row keeps it, as the page's lead metric.
  const [row, setRow] = useState<number | null>(null);
  const lead = row ?? 0;
  return (
    <>
      {BODY_LINES.map((line, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-border pb-3 last:border-b-0 last:pb-0">
          <div className="flex w-20 shrink-0 flex-col gap-1.5">
            <Skeleton className="h-2 w-12" />
            <Skeleton className={cn("h-4 transition-colors", i === lead ? "w-16 bg-primary/25" : "w-12")} />
          </div>
          <div className="relative w-full">
            <svg
              viewBox="0 0 100 30"
              className="h-12 w-full cursor-crosshair touch-pan-y"
              preserveAspectRatio="none"
              data-testid="sketch-row"
              {...handlers}
              onPointerEnter={() => setRow(i)}
              onPointerLeave={() => {
                handlers.onPointerLeave();
                setRow(null);
              }}
            >
              {band ? <BodyBand band={band} count={n} /> : null}
              <polyline
                points={line.map((v, x) => `${sketchX(x, n)},${sketchY(line, v)}`).join(" ")}
                className={cn("fill-none transition-colors duration-150", i === lead ? "stroke-primary" : "stroke-muted-foreground/40")}
                strokeWidth={1.5}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {hover !== null ? (
                <line
                  x1={sketchX(hover, n)}
                  x2={sketchX(hover, n)}
                  y1={0}
                  y2={30}
                  className="stroke-foreground/30"
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                />
              ) : null}
            </svg>
            {hover !== null ? (
              // The svg is stretched to fit, so a circle in it would draw as an oval: the dot is HTML, placed by percentages.
              <span
                className={cn(
                  "pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background",
                  i === lead ? "bg-primary" : "bg-muted-foreground"
                )}
                style={{ left: `${sketchX(hover, n)}%`, top: `${(sketchY(line, line[hover]!) / 30) * 100}%` }}
              />
            ) : null}
          </div>
        </div>
      ))}
    </>
  );
}

/** A drag's band on a line sketch: from halfway before its first point to halfway after its last, held inside the box. */
function BodyBand({ band, count }: { band: readonly [number, number]; count: number }) {
  const half = 50 / (count - 1);
  const x0 = Math.max(0, sketchX(band[0], count) - half);
  const x1 = Math.min(100, sketchX(band[1], count) + half);
  return <rect data-testid="sketch-band" x={x0} y={0} width={x1 - x0} height={30} className="fill-primary/12" />;
}
