import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { UploadDropzone } from "@/components/landing/UploadDropzone";

/** The part of an optional upload's state the prompt reads (`BodyCompState`, `NutritionState`). */
export type UploadPromptState = { status: "idle" } | { status: "loading" } | { status: "error"; message: string } | { status: "ready" };

/**
 * The static state a view that needs an optional file shows until one is loaded: what the view does (`children`, one
 * sentence or two), an error if the last upload failed, and a dropzone. One component for Body composition's InBody file and
 * Nutrition's MyFitnessPal file, so the two prompts cannot drift apart.
 *
 * "Your files" is plural on purpose: by the time any dashboard view is showing, a SugarWOD log is loaded as well.
 */
export function UploadPrompt({
  state,
  onFile,
  header,
  ariaLabel,
  loadingLabel,
  hint,
  children,
}: {
  state: UploadPromptState;
  onFile: (file: File) => void;
  /** Optional strip above the copy (Body composition puts the InBody mark here). */
  header?: ReactNode;
  ariaLabel: string;
  loadingLabel: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <Card>
      {header ? <CardHeader className="flex flex-row items-center gap-3 pb-2">{header}</CardHeader> : null}
      <CardContent className="flex flex-col gap-4">
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{children}</p>

        {state.status === "error" ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertTitle>That file didn't work</AlertTitle>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        ) : null}

        <UploadDropzone
          loading={state.status === "loading"}
          onFile={onFile}
          ariaLabel={ariaLabel}
          loadingLabel={loadingLabel}
          loadingHint="This only takes a moment."
          hint={hint}
        />
        <p className="text-xs text-muted-foreground">Your files never leave this browser.</p>
      </CardContent>
    </Card>
  );
}

/** Body composition's prompt: `UploadPrompt` with the InBody file's words. */
export function InBodyUploadPrompt({
  state,
  onFile,
  header,
  children,
}: {
  state: UploadPromptState;
  onFile: (file: File) => void;
  header?: ReactNode;
  children: ReactNode;
}) {
  return (
    <UploadPrompt
      state={state}
      onFile={onFile}
      header={header}
      ariaLabel="Upload your InBody CSV export"
      loadingLabel="Reading your body composition history…"
      hint="The .csv file the InBody app gives you from Export"
    >
      {children}
    </UploadPrompt>
  );
}
