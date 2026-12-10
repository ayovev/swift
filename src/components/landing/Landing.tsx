import { useCallback, useEffect, useState } from "react";
import { AlertCircle, FileUp, Lock, PlayCircle, Smartphone } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ThemeControls } from "@/components/theme/ThemeControls";
import { FilePickerButton } from "@/components/dashboard/FilePickerButton";
import { useBackupRestore } from "@/components/backup/useBackupRestore";
import { looksLikeBackup } from "@/lib/backup/backup";
import { readAudience, writeAudience, type Audience } from "@/lib/audience";
import { SyncEntryPoint } from "@/components/sync/SyncEntryPoint";
import { ExportGuide } from "./ExportGuide";
import { Splash } from "./Splash";
import { HowItWorks } from "./HowItWorks";
import { UploadDropzone } from "./UploadDropzone";
import { UploadReveal } from "./UploadReveal";
import { WhiteboardTexture } from "./WhiteboardTexture";
import { SwiftMark } from "@/components/SwiftMark";
import { BrandMark } from "@/components/BrandMark";
import type { InBodyRow } from "@/types/inbody";
import type { SugarWodRow } from "@/types/sugarwod";
import type { TimelineEntry } from "@/types/timeline";
import type { WeighIn } from "@/types/weighIn";
import type { NutritionDay } from "@/types/nutrition";

interface RevealSummary {
  workoutCount: number;
  prCount: number;
  newCount?: number | undefined;
}

interface LandingProps {
  loading: boolean;
  reveal: RevealSummary | null;
  error: string | null;
  onFile: (file: File) => void;
  onSample: () => void;
  onDismissError: () => void;
  onSyncedWorkoutData: (rows: SugarWodRow[]) => void;
  onSyncedBodyCompData: (rows: InBodyRow[]) => void;
  onSyncedTimeline: (entries: TimelineEntry[]) => void;
  onSyncedWeighIns: (weighIns: WeighIn[]) => void;
  onSyncedNutrition: (days: NutritionDay[]) => void;
}

export function Landing({
  loading,
  reveal,
  error,
  onFile,
  onSample,
  onDismissError,
  onSyncedWorkoutData,
  onSyncedBodyCompData,
  onSyncedTimeline,
  onSyncedWeighIns,
  onSyncedNutrition,
}: LandingProps) {
  const busy = loading || reveal !== null;
  const [audience, setAudience] = useState<Audience | null>(readAudience);
  const chooseAudience = useCallback((next: Audience) => {
    writeAudience(next);
    setAudience(next);
  }, []);
  const isCoach = audience === "coach";
  // Nothing is stored yet, so a backup restores without asking.
  const backupRestore = useBackupRestore({
    existing: { workout: null, bodyComp: null, timeline: null, weighIns: null, nutrition: null },
    handlers: {
      workout: onSyncedWorkoutData,
      bodyComp: onSyncedBodyCompData,
      timeline: onSyncedTimeline,
      weighIns: onSyncedWeighIns,
      nutrition: onSyncedNutrition,
    },
  });

  // The dropzone and paste take whatever file the athlete has to hand. A
  // backup dropped there is restored rather than fed to the CSV parser, which
  // would reject it.
  const { restoreFile } = backupRestore;
  const handleFile = useCallback(
    (file: File) => (looksLikeBackup(file) ? restoreFile(file) : onFile(file)),
    [restoreFile, onFile]
  );

  // A copied file works anywhere on the page, not just when the dropzone is
  // focused — the fastest of the three ways in, alongside drag/drop and browse.
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      if (busy) return;
      const file = e.clipboardData?.files?.[0];
      if (file) {
        e.preventDefault();
        handleFile(file);
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [busy, handleFile]);

  // Only once the stored data has been looked for: a returning visitor goes
  // straight to the dashboard and never reaches this, and an upload in flight
  // (a pasted file) keeps the page it started on.
  if (audience === null && !busy && !error) return <Splash onChoose={chooseAudience} />;

  return (
    <div className="relative isolate min-h-svh bg-background">
      <WhiteboardTexture />

      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-3">
          <SwiftMark />
          <BrandMark />
        </div>
        <ThemeControls />
      </header>

      <main className="mx-auto w-full max-w-5xl px-5 pb-24">
        <section className="mx-auto max-w-2xl pt-12 text-center sm:pt-20">
          <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            Athlete insights, no strings attached.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">
            {isCoach
              ? "Upload the SugarWOD export an athlete sends you and see what their workouts add up to — how often they showed up, what got heavier, and which of the ten physical skills their training has been building. An InBody file or a food diary can be added once it's open."
              : "Upload your SugarWOD export and see what years of workouts add up to — how often you showed up, what got heavier, and which of the ten physical skills your training has actually been building. An InBody file or a food diary can be added once you're in."}
          </p>

          <div className="mt-9">
            {reveal ? (
              <UploadReveal workoutCount={reveal.workoutCount} prCount={reveal.prCount} newCount={reveal.newCount} />
            ) : (
              <UploadDropzone
                loading={loading}
                onFile={handleFile}
                loadingVariant="bar"
                frame="soft"
                hint={
                  isCoach
                    ? "The .csv file SugarWOD gives an athlete from Export Workouts. A Swift backup works too."
                    : "The .csv file SugarWOD gives you from Export Workouts. A Swift backup works too."
                }
              />
            )}
          </div>

          {/* Right under the dropzone, because not having the export yet is what stops most first visits; it was last, below six
              smaller options. */}
          <ExportGuide />

          {error ? (
            <Alert variant="destructive" className="mt-5 text-left">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertTitle>That file didn't work</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3">
                <span>{error}</span>
                <Button variant="outline" size="sm" onClick={onDismissError}>
                  Try another file
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="mt-6 flex flex-col items-center gap-3">
            <Button variant="ghost" size="sm" onClick={onSample} disabled={busy} className="gap-2">
              <PlayCircle className="size-4" aria-hidden="true" />
              Or try it with sample data
            </Button>
            <div role="group" aria-labelledby="landing-returning" className="flex flex-col items-center gap-1">
              <p id="landing-returning" className="text-xs text-muted-foreground">
                Already use Swift?
              </p>
              <div className="flex flex-col items-center sm:flex-row sm:gap-2">
                <SyncEntryPoint
                  role="joiner"
                  existingWorkoutCount={null}
                  existingBodyCompCount={null}
                  existingTimelineCount={null}
                  existingWeighInsCount={null}
                  existingNutritionCount={null}
                  onSyncedWorkoutData={onSyncedWorkoutData}
                  onSyncedBodyCompData={onSyncedBodyCompData}
                  onSyncedTimeline={onSyncedTimeline}
                  onSyncedWeighIns={onSyncedWeighIns}
                  onSyncedNutrition={onSyncedNutrition}
                  disabled={busy}
                  variant="ghost"
                  className="gap-2"
                >
                  <Smartphone className="size-4" aria-hidden="true" />
                  Sync from another device
                </SyncEntryPoint>
                <FilePickerButton
                  onFile={backupRestore.restoreFile}
                  accept="application/json,.json"
                  variant="ghost"
                  disabled={busy}
                  className="gap-2"
                >
                  <FileUp className="size-4" aria-hidden="true" />
                  Restore from a backup
                </FilePickerButton>
              </div>
            </div>
            {backupRestore.message ? (
              <p role="status" className="text-center text-[13px] text-muted-foreground">
                {backupRestore.message}
              </p>
            ) : null}
            {backupRestore.dialog}
            <p className="flex items-center gap-1.5 text-left text-xs text-muted-foreground">
              <Lock className="size-3 shrink-0" aria-hidden="true" />
              <span>
                Your file never leaves this browser.
                <br />
                There's no account and no server.
              </span>
            </p>
            {/* The role is a per-device preference the page copy follows. It lives here, in the
                flow, rather than in the header, so it has the same place at every width. */}
            <button
              type="button"
              className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
              onClick={() => chooseAudience(isCoach ? "athlete" : "coach")}
            >
              {isCoach ? "I'm an athlete" : "I'm a coach"}
            </button>
          </div>

        </section>

        <section className="mt-28 sm:mt-32" aria-labelledby="how-it-works">
          <h2 id="how-it-works" className="mb-8 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            How it works
          </h2>
          <HowItWorks />
        </section>
      </main>
    </div>
  );
}
