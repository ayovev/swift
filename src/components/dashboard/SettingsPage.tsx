import { useEffect, useState, type ReactNode } from "react";
import dayjs from "dayjs";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Check,
  Monitor,
  Moon,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { BackupPassphraseForm } from "@/components/backup/BackupPassphraseForm";
import { DownloadBackupButton } from "@/components/backup/DownloadBackupButton";
import { useBackupRestore } from "@/components/backup/useBackupRestore";
import { SyncEntryPoint } from "@/components/sync/SyncEntryPoint";
import { ACTIVE_SEGMENT_CLASSES } from "./SegmentedControl";
import { FilePickerButton } from "./FilePickerButton";
import { BrandingControls } from "./BrandingControls";
import type { BodyCompState } from "./BodyCompTab";
import { readAudience, writeAudience, type Audience } from "@/lib/audience";
import { cryptoAvailable } from "@/lib/backup/encryption";
import { passphraseProblem } from "@/lib/backup/passphrase";
import { capture, applyAnalyticsPreference } from "@/lib/posthog";
import { analyticsPreference, setAnalyticsChoice } from "@/lib/analyticsPreference";
import { parseInBodyDate } from "@/lib/analytics/scanParsing";
import { persistenceStatus, requestPersistence, type PersistenceStatus } from "@/lib/storage/persistence";
import { formatDate } from "./charts/chartUtils";
import { formatOklch } from "@/lib/theme/contrast";
import { ACCENT_SWATCHES, accentRoles } from "@/lib/theme/palette";
import { useTheme, type ModePreference } from "@/lib/theme/useTheme";
import type { OutgoingDataset } from "@/lib/sync/syncSession";
import { cn } from "@/lib/utils";
import { currentBuildSource, SOURCE_URL } from "@/lib/buildInfo";
import type { DataSource } from "@/App";
import type { InBodyRow } from "@/types/inbody";
import type { SugarWodRow } from "@/types/sugarwod";
import type { TimelineEntry } from "@/types/timeline";
import type { WeighIn } from "@/types/weighIn";
import { NUTRITION_FILE_ACCEPT, NUTRITION_SOURCE_NAMES, type NutritionDay, type NutritionSource, type NutritionState } from "@/types/nutrition";

const MODES: { value: ModePreference; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

/** The datasets Settings can remove one at a time. The workout log is not one: the dashboard needs it, so Start over is how it goes. */
export type RemovableDataset = "bodyComp" | "weighIns" | "timeline" | "nutrition";

interface SettingsPageProps {
  source: DataSource;
  workoutRows: SugarWodRow[];
  onWorkoutFile: (file: File) => void;
  bodyComp: BodyCompState;
  onBodyCompFile: (file: File) => void;
  timeline: TimelineEntry[];
  weighIns: WeighIn[];
  /** Host role only: what this device would send. Built once in Dashboard.tsx. */
  syncOutgoing: OutgoingDataset[];
  onSyncedWorkoutData: (rows: SugarWodRow[]) => void;
  onSyncedBodyCompData: (rows: InBodyRow[]) => void;
  onSyncedTimeline: (entries: TimelineEntry[]) => void;
  onSyncedWeighIns: (weighIns: WeighIn[]) => void;
  /** The MyFitnessPal file's daily totals (docs/nutrition.md). Added and replaced here or on the Nutrition view; removed only here. */
  nutrition: NutritionState;
  onNutritionFile: (file: File) => void;
  onSyncedNutrition: (days: NutritionDay[]) => void;
  /** When the nutrition file was added (ISO), shown to an athlete like the other two files' dates. */
  nutritionUploadedAt: string | null;
  /** Which app the stored food diary came from, when this browser read it (absent after a sync or restore). */
  nutritionSource: NutritionSource | null;
  onReset: () => void;
  /** Drops one dataset from memory and storage (InBody, weigh-ins, timeline or nutrition), leaving the rest. */
  onRemoveDataset: (dataset: RemovableDataset) => void;
  /** When the workout log was uploaded (ISO), or null for a cache saved before that was recorded. Shown to an athlete only: it is what the stale-log nudge runs on, and a coach never sees the nudge. */
  uploadedAt: string | null;
  /** The same for the InBody file. */
  bodyCompUploadedAt: string | null;
  /** Leaves Settings for the view the athlete came from. `backLabel` names its section. */
  onBack: () => void;
  backLabel: string;
}

const sectionId = (title: string) => `settings-${title.toLowerCase().replace(/\s+/g, "-")}`;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section id={sectionId(title)} aria-label={title} className="scroll-mt-6 flex flex-col gap-3.5 border-b border-border py-5 last:border-b-0">
      <h2 className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">{title}</h2>
      {children}
    </section>
  );
}

/**
 * The rail beside the page, from `lg` up: one link per section, scrolling to it, with the section
 * in view marked. There is no URL behind it (the app has no router), so it is in-page navigation only.
 * Below `lg` the sections just stack, which is short enough to scroll.
 */
function SettingsRail({ titles }: { titles: string[] }) {
  const [current, setCurrent] = useState<string>(titles[0]!);
  useEffect(() => {
    // jsdom has no IntersectionObserver; a browser always does.
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setCurrent(titles.find((t) => sectionId(t) === hit.target.id) ?? titles[0]!);
      },
      // The band a section crosses when it is near the top of the viewport.
      { rootMargin: "-10% 0px -75% 0px" }
    );
    for (const t of titles) {
      const el = document.getElementById(sectionId(t));
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [titles]);
  return (
    <nav aria-label="Settings sections" className="sticky top-6 hidden flex-col gap-0.5 self-start lg:flex">
      {titles.map((t) => (
        <a
          key={t}
          href={`#${sectionId(t)}`}
          aria-current={t === current ? "location" : undefined}
          onClick={(e) => {
            e.preventDefault();
            setCurrent(t);
            document.getElementById(sectionId(t))?.scrollIntoView?.({ behavior: "smooth", block: "start" });
          }}
          className={cn(
            "rounded-md px-3 py-1.5 text-left text-sm transition-colors",
            t === current
              ? "bg-muted font-medium text-foreground forced-colors:outline-2 forced-colors:outline-[Highlight]"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {t}
        </a>
      ))}
    </nav>
  );
}

/** "Nov 6, 2026" for an ISO timestamp or day, or null when it is missing or unreadable. */
function dayLabel(iso: string | null): string | null {
  if (!iso) return null;
  const day = dayjs(iso);
  return day.isValid() ? formatDate(day.format("YYYY-MM-DD")) : null;
}

function lastScanDay(rows: { date: string }[]): string | null {
  let last: string | null = null;
  for (const row of rows) {
    const day = parseInBodyDate(row.date);
    if (!day.isValid()) continue;
    const iso = day.format("YYYY-MM-DD");
    if (last === null || iso > last) last = iso;
  }
  return last;
}

const joinDetail = (parts: (string | null)[]) => parts.filter(Boolean).join(" · ");

/**
 * Remove for one dataset. Always confirmed, because it is not undoable here; the words say what stays, and that a backup
 * saved earlier is not changed. (A weigh-in deleted one at a time has Undo instead; this is the whole dataset.)
 */
function RemoveDatasetButton({
  label,
  what,
  stays,
  onConfirm,
}: {
  /** The dataset as it reads in a sentence, e.g. "weigh-ins". */
  label: string;
  /** What is deleted, e.g. "your 12 weigh-ins". */
  what: string;
  /** What is left alone, e.g. "workout log, InBody scans and timeline entries". */
  stays: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 shrink-0 border-destructive/40 text-destructive"
          aria-label={`Remove, ${label}`}
        >
          Remove
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes {what} from this browser. Your {stays} stay. A backup you saved earlier is not changed. This
            can't be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              onConfirm();
              capture({ name: "interaction_used", props: { interaction: "dataset_removed" } });
            }}
            className={buttonVariants({ variant: "destructive", size: "sm" })}
          >
            Remove {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * A two-state switch. `role="switch"`, named by its own label, and drawn so "on" is also a position, not only a color.
 * 44 by 24 px: WCAG 2.5.8 wants at least 24 by 24 for a target, and an axe pass found the first 40 by 22 one short.
 */
function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full border transition-colors",
        checked ? "border-transparent bg-primary" : "border-border bg-muted",
        "forced-colors:border-[ButtonText]"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-px size-5 rounded-full transition-[left]",
          checked ? "left-[21px] bg-primary-foreground forced-colors:bg-[Highlight]" : "left-[1px] bg-muted-foreground forced-colors:bg-[ButtonText]"
        )}
      />
    </button>
  );
}

/**
 * Which commit this copy was built from (src/lib/buildInfo.ts), so the privacy claims above can be checked against
 * the exact code that is running, not only against the repository's latest version.
 */
function BuildSourceLine() {
  const build = currentBuildSource();
  const link = "text-accent-link underline underline-offset-2";
  return (
    <p className="text-[13px] text-muted-foreground">
      Swift is open source.{" "}
      {build ? (
        <>
          This copy was built from commit{" "}
          <a href={build.url} target="_blank" rel="noreferrer" className={cn(link, "font-mono")}>
            {build.short}
          </a>
          , so you can read the exact code you're running.
        </>
      ) : (
        <>
          This copy doesn't record which commit it was built from. The code is on{" "}
          <a href={SOURCE_URL} target="_blank" rel="noreferrer" className={link}>
            GitHub
          </a>
          .
        </>
      )}
    </p>
  );
}

function DatasetRow({ title, detail, action }: { title: string; detail: string; action: ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <div className="flex min-w-0 grow flex-col gap-0.5">
        <span className="text-sm font-medium">{title}</span>
        <span className="font-mono text-xs break-words text-muted-foreground">{detail}</span>
      </div>
      {action}
    </div>
  );
}

/**
 * The header's Settings button. It is a door to the Settings view, which is a tab like
 * any other (`SETTINGS_TAB`), so it only says where to go; `aria-current` marks it while
 * that view is showing. Ghost, in muted text: it leads to rarely-used controls, so it
 * shouldn't out-weigh the section links beside it.
 */
export function SettingsButton({ active, onOpen }: { active: boolean; onOpen: () => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn("h-9 gap-2 text-muted-foreground hover:text-foreground", active && "text-foreground")}
      aria-label="Settings"
      aria-current={active ? "page" : undefined}
      onClick={onOpen}
    >
      <SlidersHorizontal className="size-3.5" aria-hidden="true" />
      {/* The word shows at every width: alone on a phone, the sliders glyph read as "filters" next to the view's scope controls. */}
      <span>Settings</span>
    </Button>
  );
}

/**
 * Everything on the dashboard that is neither navigation nor view scope, as a view of
 * its own behind the header's single Settings button: replacing either uploaded file,
 * backing up to or restoring from a file, syncing to or from another device, accent and
 * color mode, and Start over.
 *
 * These are used monthly at most (a fresh export, a new device, a one-time theme pick), so
 * they don't earn permanent header space next to controls used on every visit. Each control
 * calls the handler a first upload or the header once used (`handleFile`,
 * `handleBodyCompFile`, the sync handlers, `reset`); the page changes where they live, not
 * what they do.
 *
 * The page is mounted only while it is showing, so what a passphrase typed for a backup
 * holds is cleared on leaving, by unmounting.
 *
 * Start over keeps its existing split: confirmed through an AlertDialog when
 * real uploaded data is at stake, immediate in sample mode, where nothing
 * persisted can be lost. Sync is shown but disabled in sample mode — sample
 * data was never meant to leave this device, and a disabled control with a
 * one-line reason is clearer than a control that's simply absent.
 */
export function SettingsPage(props: SettingsPageProps) {
  const { accent, setAccent, mode, setMode, resolvedMode } = useTheme();
  const upload = props.source === "upload";
  // Per device, like the theme: it only sets the wording on the upload page,
  // which reads it fresh the next time it mounts (after Start over).
  const [audience, setAudience] = useState<Audience>(() => readAudience() ?? "athlete");
  // Only an athlete is nudged about an old upload, so only an athlete is shown when a file was added.
  const showAdded = upload && audience === "athlete";
  const otherAudience: Audience = audience === "coach" ? "athlete" : "coach";

  // Passphrase for a new encrypted backup. Held here only while the page is
  // showing: leaving it unmounts this component, and finishing a download clears all three.
  const [protect, setProtect] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const clearPassphrase = () => {
    setPassphrase("");
    setConfirmation("");
  };
  const canDownload = upload && (!protect || passphraseProblem(passphrase, confirmation) === null);
  // Sample data is never stored, so importing over it has nothing to confirm.
  const backupRestore = useBackupRestore({
    existing: {
      workout: upload ? props.workoutRows.length : null,
      bodyComp: upload && props.bodyComp.status === "ready" ? props.bodyComp.rows.length : null,
      timeline: upload && props.timeline.length > 0 ? props.timeline.length : null,
      weighIns: upload && props.weighIns.length > 0 ? props.weighIns.length : null,
      nutrition: upload && props.nutrition.status === "ready" ? props.nutrition.days.length : null,
    },
    handlers: {
      workout: props.onSyncedWorkoutData,
      bodyComp: props.onSyncedBodyCompData,
      timeline: props.onSyncedTimeline,
      weighIns: props.onSyncedWeighIns,
      nutrition: props.onSyncedNutrition,
    },
  });

  const reset = props.onReset;

  const [persistence, setPersistence] = useState<PersistenceStatus | "checking">("checking");
  const [persistenceNote, setPersistenceNote] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void persistenceStatus().then((status) => {
      if (live) setPersistence(status);
    });
    return () => {
      live = false;
    };
  }, []);
  const keepMyData = async () => {
    const status = await requestPersistence();
    setPersistence(status);
    setPersistenceNote(
      status === "granted"
        ? null
        : "The browser didn't allow it. A backup file is the safe copy."
    );
  };

  const [analytics, setAnalytics] = useState(() => analyticsPreference());
  const changeAnalytics = (next: boolean) => {
    setAnalyticsChoice(next ? "on" : "off");
    applyAnalyticsPreference();
    setAnalytics(analyticsPreference());
  };
  const titles = [
    "Your data",
    "Backup",
    "Other devices",
    "Privacy",
    "Appearance",
    ...(audience === "coach" ? ["Branding"] : []),
    "Role",
    "Start over",
  ];

  return (
    <div className="flex flex-col">
      <Button
        variant="ghost"
        size="sm"
        onClick={props.onBack}
        className="-ml-2 mb-2 h-8 gap-1.5 self-start text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to {props.backLabel}
      </Button>
      <div className="grid gap-x-12 lg:grid-cols-[11rem_minmax(0,40rem)]">
        <SettingsRail titles={titles} />
        <div className="flex flex-col lg:col-start-2 lg:row-start-1">
        <Section title="Your data">
          <DatasetRow
            title="Workout log"
            detail={joinDetail([
              `SugarWOD · ${props.workoutRows.length.toLocaleString()} workouts`,
              showAdded && dayLabel(props.uploadedAt) ? `added ${dayLabel(props.uploadedAt)}` : null,
            ])}
            action={
              <FilePickerButton onFile={props.onWorkoutFile} ariaLabel="Replace file, workout log" className="h-8">
                Replace file
              </FilePickerButton>
            }
          />
          <DatasetRow
            title="Body composition"
            detail={
              props.bodyComp.status === "ready"
                ? joinDetail([
                    `InBody · ${props.bodyComp.rows.length.toLocaleString()} scans`,
                    dayLabel(lastScanDay(props.bodyComp.rows)) ? `last ${dayLabel(lastScanDay(props.bodyComp.rows))}` : null,
                    showAdded && dayLabel(props.bodyCompUploadedAt) ? `added ${dayLabel(props.bodyCompUploadedAt)}` : null,
                  ])
                : "No InBody file yet"
            }
            action={
              <div className="flex items-center gap-2">
                <FilePickerButton
                  onFile={props.onBodyCompFile}
                  ariaLabel={props.bodyComp.status === "ready" ? "Replace file, InBody" : "Add file, InBody"}
                  className="h-8"
                >
                  {props.bodyComp.status === "ready" ? "Replace file" : "Add file"}
                </FilePickerButton>
                {upload && props.bodyComp.status === "ready" ? (
                  <RemoveDatasetButton
                    label="body composition"
                    what={`your ${props.bodyComp.rows.length.toLocaleString()} InBody scans`}
                    stays="workout log, weigh-ins, timeline entries and nutrition log"
                    onConfirm={() => props.onRemoveDataset("bodyComp")}
                  />
                ) : null}
              </div>
            }
          />
          <DatasetRow
            title="Nutrition"
            detail={
              props.nutrition.status === "ready"
                ? joinDetail([
                    `${props.nutritionSource ? NUTRITION_SOURCE_NAMES[props.nutritionSource] : "Food diary"} · ${props.nutrition.days.length.toLocaleString()} ${props.nutrition.days.length === 1 ? "day" : "days"}`,
                    `last ${formatDate(props.nutrition.days[props.nutrition.days.length - 1]!.date)}`,
                    showAdded && dayLabel(props.nutritionUploadedAt) ? `added ${dayLabel(props.nutritionUploadedAt)}` : null,
                  ])
                : props.nutrition.status === "loading"
                  ? "Reading the file…"
                  : "No food diary yet"
            }
            action={
              <div className="flex items-center gap-2">
                <FilePickerButton
                  onFile={props.onNutritionFile}
                  ariaLabel={props.nutrition.status === "ready" ? "Replace file, food diary" : "Add file, food diary"}
                  accept={NUTRITION_FILE_ACCEPT}
                  className="h-8"
                >
                  {props.nutrition.status === "ready" ? "Replace file" : "Add file"}
                </FilePickerButton>
                {upload && props.nutrition.status === "ready" ? (
                  <RemoveDatasetButton
                    label="nutrition log"
                    what={`your nutrition log of ${props.nutrition.days.length.toLocaleString()} days`}
                    stays="workout log, InBody scans, weigh-ins and timeline entries"
                    onConfirm={() => props.onRemoveDataset("nutrition")}
                  />
                ) : null}
              </div>
            }
          />
          {props.nutrition.status === "error" ? (
            <p role="alert" className="text-[13px] text-destructive">
              {props.nutrition.message}
            </p>
          ) : null}
          <DatasetRow
            title="Weigh-ins"
            detail={
              props.weighIns.length > 0
                ? joinDetail([
                    `${props.weighIns.length.toLocaleString()} ${props.weighIns.length === 1 ? "entry" : "entries"}`,
                    `last ${formatDate(props.weighIns.reduce((m, w) => (w.date > m ? w.date : m), ""))}`,
                  ])
                : "No weigh-ins yet"
            }
            action={
              upload && props.weighIns.length > 0 ? (
                <RemoveDatasetButton
                  label="weigh-ins"
                  what={`your ${props.weighIns.length.toLocaleString()} weigh-ins`}
                  stays="workout log, InBody scans, timeline entries and nutrition log"
                  onConfirm={() => props.onRemoveDataset("weighIns")}
                />
              ) : null
            }
          />
          <DatasetRow
            title="Timeline"
            detail={
              props.timeline.length > 0
                ? `${props.timeline.length.toLocaleString()} ${props.timeline.length === 1 ? "entry" : "entries"}`
                : "No entries yet"
            }
            action={
              upload && props.timeline.length > 0 ? (
                <RemoveDatasetButton
                  label="timeline entries"
                  what={`your ${props.timeline.length.toLocaleString()} timeline entries`}
                  stays="workout log, InBody scans, weigh-ins and nutrition log"
                  onConfirm={() => props.onRemoveDataset("timeline")}
                />
              ) : null
            }
          />
          <p className="text-[13px] text-muted-foreground">
            {upload
              ? "Stored in this browser only. There's no account and no server. The workout log has no Remove: the dashboard needs it, so Start over is the way out."
              : "This is sample data. Nothing is stored."}
          </p>
          {upload && (persistence === "granted" || persistence === "not-granted") ? (
            <div className="mt-1 flex flex-col gap-3 border-t border-dashed border-border pt-3.5">
              <h3 className="text-[13px] font-medium">Browser storage</h3>
              {persistence === "not-granted" ? (
                <p className="rounded-md bg-muted px-3 py-2.5 text-[13px] leading-relaxed">
                  Not protected. A browser can clear this data when space runs low, and Safari clears it after about a
                  week without a visit.
                </p>
              ) : null}
              <DatasetRow
                title="Keep my data"
                detail={
                  persistence === "granted"
                    ? "Protected from automatic clearing"
                    : "Asks the browser to hold on to it"
                }
                action={
                  persistence === "granted" ? (
                    <span className="flex items-center gap-1 font-mono text-xs text-muted-foreground">
                      <Check className="size-3" aria-hidden="true" />
                      On
                    </span>
                  ) : (
                    <Button variant="outline" size="sm" className="h-8" onClick={() => void keepMyData()}>
                      Request
                    </Button>
                  )
                }
              />
              {persistenceNote ? (
                <p role="status" className="text-[13px] text-muted-foreground">
                  {persistenceNote}
                </p>
              ) : null}
            </div>
          ) : null}
        </Section>

        <Section title="Backup">
          <p className="text-sm leading-relaxed">
            Save everything stored in this browser as one file, and restore it here or on another computer. The file
            holds your full training, body composition and nutrition history. Keep it somewhere private.
          </p>
          <DatasetRow
            title="Download backup"
            detail="One file, all your data"
            action={
              <DownloadBackupButton
                workoutRows={props.workoutRows}
                bodyComp={props.bodyComp}
                timeline={props.timeline}
                weighIns={props.weighIns}
                nutrition={props.nutrition}
                passphrase={protect ? passphrase : undefined}
                onDownloaded={clearPassphrase}
                disabled={!canDownload}
              />
            }
          />
          {upload ? (
            <BackupPassphraseForm
              enabled={protect}
              onEnabledChange={(next) => {
                setProtect(next);
                if (!next) clearPassphrase();
              }}
              passphrase={passphrase}
              onPassphraseChange={setPassphrase}
              confirmation={confirmation}
              onConfirmationChange={setConfirmation}
              available={cryptoAvailable()}
            />
          ) : null}
          <DatasetRow
            title="Restore from backup"
            detail="Replaces what's stored"
            action={
              <FilePickerButton
                onFile={backupRestore.restoreFile}
                accept="application/json,.json"
                ariaLabel="Restore from backup"
                className="h-8"
              >
                Restore
              </FilePickerButton>
            }
          />
          {backupRestore.message ? (
            <p role="status" className="text-[13px] text-muted-foreground">
              {backupRestore.message}
            </p>
          ) : null}
          {!upload ? (
            <p className="text-[13px] text-muted-foreground">Sample data can't be backed up.</p>
          ) : null}
          {backupRestore.dialog}
        </Section>

        <Section title="Other devices">
          <p className="text-sm leading-relaxed">
            Copy your data straight to another browser by scanning a QR code on each screen.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <SyncEntryPoint
              role="host"
              outgoing={props.syncOutgoing}
              existingWorkoutCount={null}
              existingBodyCompCount={null}
              existingTimelineCount={null}
              existingWeighInsCount={null}
              existingNutritionCount={null}
              onSyncedWorkoutData={props.onSyncedWorkoutData}
              onSyncedBodyCompData={props.onSyncedBodyCompData}
              onSyncedTimeline={props.onSyncedTimeline}
              onSyncedWeighIns={props.onSyncedWeighIns}
              onSyncedNutrition={props.onSyncedNutrition}
              disabled={!upload}
              className="h-10 gap-2"
            >
              <ArrowUpFromLine className="size-3.5" aria-hidden="true" />
              Send to a device
            </SyncEntryPoint>
            <SyncEntryPoint
              role="joiner"
              existingWorkoutCount={props.workoutRows.length}
              existingBodyCompCount={props.bodyComp.status === "ready" ? props.bodyComp.rows.length : null}
              existingTimelineCount={props.timeline.length > 0 ? props.timeline.length : null}
              existingWeighInsCount={props.weighIns.length > 0 ? props.weighIns.length : null}
              existingNutritionCount={props.nutrition.status === "ready" ? props.nutrition.days.length : null}
              onSyncedWorkoutData={props.onSyncedWorkoutData}
              onSyncedBodyCompData={props.onSyncedBodyCompData}
              onSyncedTimeline={props.onSyncedTimeline}
              onSyncedWeighIns={props.onSyncedWeighIns}
              onSyncedNutrition={props.onSyncedNutrition}
              disabled={!upload}
              className="h-10 gap-2"
            >
              <ArrowDownToLine className="size-3.5" aria-hidden="true" />
              Receive from a device
            </SyncEntryPoint>
          </div>
          {!upload ? (
            <p className="text-[13px] text-muted-foreground">Available once you've uploaded your own log.</p>
          ) : null}
        </Section>

        <Section title="Privacy">
          <div className="flex items-center gap-4">
            <div className="flex min-w-0 grow flex-col gap-0.5">
              <span className="text-sm font-medium">Usage statistics</span>
              <span className="font-mono text-xs text-muted-foreground">
                {analytics.enabled
                  ? "On · anonymous counts only"
                  : analytics.reason === "browser-signal"
                    ? "Off · Do Not Track is on in this browser"
                    : "Off"}
              </span>
            </div>
            <Switch checked={analytics.enabled} onChange={changeAnalytics} label="Usage statistics" />
          </div>
          {!analytics.enabled && analytics.reason === "browser-signal" ? (
            <p className="text-[13px] text-muted-foreground">
              This browser asks sites not to track it, so Swift sends nothing. Turn this on to send anonymous usage counts anyway.
            </p>
          ) : analytics.enabled ? (
            <>
              <p className="text-sm leading-relaxed">
                Swift counts which views get opened and which buttons get used, so it knows what to fix. It never sends
                your workouts, movement names, notes, file names or exact row counts, and there is no account or
                profile to attach any of it to.
              </p>
              <div className="rounded-lg border border-border p-3.5">
                <h3 className="text-[13px] font-medium">Everything Swift can send</h3>
                <ul className="mt-1.5 list-disc pl-[18px] text-[13px] text-muted-foreground">
                  <li>That the app opened, or that the sample data was used, from its button or from a link</li>
                  <li>A view was opened (Overview, Progress, Body composition and so on)</li>
                  <li>A file was chosen, with a rounded size range and a rounded time, or a fixed reason it failed</li>
                  <li>A backup was downloaded or restored; a device sync started, finished or failed</li>
                  <li>Which buttons were used, such as a chart switched to a table or a report generated</li>
                  <li>Which accent, mode, date range preset or grouping was picked</li>
                </ul>
              </div>
            </>
          ) : (
            <p className="text-[13px] text-muted-foreground">Swift sends nothing from this browser.</p>
          )}
          <p className="text-[13px] text-muted-foreground">Applies to this browser only.</p>
          <BuildSourceLine />
        </Section>

        <Section title="Appearance">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm">Accent</span>
            <div role="radiogroup" aria-label="Accent color" className="flex items-center gap-2">
              {ACCENT_SWATCHES.map((swatch) => {
                const active = swatch.id === accent;
                // Preview each swatch as it will actually render in this mode.
                const { primary, primaryForeground } = accentRoles(swatch, resolvedMode);
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={swatch.name}
                    title={swatch.name}
                    onClick={() => {
                      setAccent(swatch.id);
                      capture({ name: "theme_changed", props: { accent: swatch.id } });
                    }}
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-110",
                      "forced-colors:forced-color-adjust-none", active && "ring-2 ring-foreground ring-offset-2 forced-colors:outline-2 forced-colors:outline-offset-2 forced-colors:outline-[Highlight] ring-offset-background"
                    )}
                    style={{ backgroundColor: formatOklch(primary) }}
                  >
                    {active ? (
                      <Check
                        className="size-3"
                        style={{ color: formatOklch(primaryForeground) }}
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm">Mode</span>
            <div role="radiogroup" aria-label="Color mode" className="flex gap-0.5 rounded-md border border-border p-0.5">
              {MODES.map(({ value, label, Icon }) => (
                <Button
                  key={value}
                  role="radio"
                  aria-checked={mode === value}
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMode(value);
                    capture({ name: "theme_changed", props: { mode: value } });
                  }}
                  className={cn("h-7 gap-1.5 px-2.5", mode === value && ACTIVE_SEGMENT_CLASSES)}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {label}
                </Button>
              ))}
            </div>
          </div>
        </Section>

        {audience === "coach" ? (
          <Section title="Branding">
            <BrandingControls />
          </Section>
        ) : null}

        <Section title="Role">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm">{audience === "coach" ? "Coach" : "Athlete"}</span>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 shrink-0">
                  Change
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Switch to {otherAudience}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    The upload page will use {otherAudience} wording from now on.{" "}
                    {otherAudience === "coach"
                      ? "Settings gains Branding for reports, and reminders about old files stop."
                      : "Branding is kept but hidden from Settings and reports, and reminders about old files start."}{" "}
                    Your data stays as it is.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      writeAudience(otherAudience);
                      setAudience(otherAudience);
                    }}
                    className={buttonVariants({ size: "sm" })}
                  >
                    Switch to {otherAudience}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
          {/* Role does more than wording: it shows Branding (coach) and the stale-file reminders (athlete). Said here so the switch isn't a surprise. */}
          <p className="text-[13px] text-muted-foreground">
            Sets the wording on the upload page.{" "}
            {audience === "coach" ? "As a coach you also get Branding for reports." : "As an athlete you also get a reminder when a file gets old."}
          </p>
        </Section>

        <Section title="Start over">
          <div className="flex items-center gap-4">
            <p className="grow text-[13px] leading-relaxed text-muted-foreground">
              {upload
                ? "Deletes your workout log, body composition history, weigh-ins, timeline entries and nutrition log from this browser."
                : "Leaves the sample and goes back to the upload screen."}
            </p>
            {upload ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 shrink-0 border-destructive/40 text-destructive">
                    Start over
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Start over?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This deletes your uploaded workout log, body composition history, weigh-ins, nutrition log
                      and any timeline entries you've added. This can't be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={reset}
                      className={buttonVariants({ variant: "destructive", size: "sm" })}
                    >
                      Reset
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : (
              <Button variant="outline" size="sm" onClick={reset} className="h-8 shrink-0">
                Start over
              </Button>
            )}
          </div>
        </Section>
        </div>
      </div>
    </div>
  );
}
