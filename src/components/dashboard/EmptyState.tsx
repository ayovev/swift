import { useCallback, useRef, useState, type DragEvent, type ReactNode } from "react";
import { AlertCircle, ChevronDown, Loader2, Lock, PersonStanding, Upload } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
              <FileButton onFile={onFile} loading={loading} label={buttonLabel} loadingLabel={loadingLabel} size="lg" />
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
}: {
  onFile: (file: File) => void;
  loading?: boolean;
  label: string;
  loadingLabel: string;
  size?: "default" | "lg";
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
        accept=".csv,text/csv"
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

/** A gray sketch of the view's layout, beside the copy. Decoration only: see `FileEmptyState`. */
export function EmptyStatePreview({ kind }: { kind: "body" | "nutrition" }) {
  return (
    <div
      aria-hidden="true"
      data-testid="empty-state-preview"
      className="relative hidden select-none md:block forced-colors:hidden [mask-image:linear-gradient(to_bottom,black_70%,transparent)]"
    >
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-background p-4 shadow-sm">
        {kind === "nutrition" ? <NutritionSketch /> : <BodySketch />}
      </div>
    </div>
  );
}

const Skeleton = ({ className }: { className: string }) => <div className={cn("rounded bg-muted", className)} />;

function NutritionSketch() {
  return (
    <>
      <div className="grid grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-2 w-10" />
            <Skeleton className={cn("h-4", i === 0 ? "w-14 bg-primary/25" : "w-9")} />
          </div>
        ))}
      </div>
      <Skeleton className="mt-2 h-2 w-20" />
      <svg viewBox="0 0 200 90" className="h-32 w-full" preserveAspectRatio="none">
        {NUTRITION_BARS.map((h, i) => (
          <rect key={i} x={i * 10 + 1.5} y={90 - h} width={7} height={h} rx={1.5} className="fill-muted-foreground/15" />
        ))}
        <polyline
          points={NUTRITION_BARS.map((h, i) => `${i * 10 + 5},${90 - h - 6}`).join(" ")}
          className="fill-none stroke-primary"
          strokeWidth={1.5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="flex gap-2">
        <Skeleton className="h-2 w-16" />
        <Skeleton className="h-2 w-12" />
      </div>
    </>
  );
}

/** A line's values fitted to the 100 by 30 box, 4 units in from top and bottom. */
function sketchPoints(line: readonly number[]): string {
  const lo = Math.min(...line);
  const hi = Math.max(...line);
  return line.map((v, x) => `${(x * 100) / (line.length - 1)},${26 - ((v - lo) / (hi - lo || 1)) * 22}`).join(" ");
}

function BodySketch() {
  return (
    <>
      {BODY_LINES.map((line, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-border pb-3 last:border-b-0 last:pb-0">
          <div className="flex w-20 shrink-0 flex-col gap-1.5">
            <Skeleton className="h-2 w-12" />
            <Skeleton className={cn("h-4", i === 0 ? "w-16 bg-primary/25" : "w-12")} />
          </div>
          <svg viewBox="0 0 100 30" className="h-12 w-full" preserveAspectRatio="none">
            <polyline
              points={sketchPoints(line)}
              className={cn("fill-none", i === 0 ? "stroke-primary" : "stroke-muted-foreground/40")}
              strokeWidth={1.5}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      ))}
    </>
  );
}
