import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { INBODY_STEPS, stepParts, sugarwodSteps } from "@/lib/exportSteps";

interface ExportSource {
  id: string;
  label: string;
  /** Where the steps happen, shown above them, or null when the first step says. */
  where: string | null;
  steps: readonly string[];
}

// The steps are shared with the marketing site's export page (src/lib/exportSteps.ts), so the two can't drift apart.
const SOURCES: readonly ExportSource[] = [
  { id: "sugarwod", label: "SugarWOD", where: "In the SugarWOD app", steps: sugarwodSteps("drop in above") },
  { id: "inbody", label: "InBody", where: null, steps: INBODY_STEPS },
] as const;

/** Collapsed by default — a step-by-step guide for athletes who don't have their export yet. */
export function ExportGuide() {
  return (
    <Collapsible className="mt-6">
      <CollapsibleTrigger asChild>
        <Button variant="link" size="sm" className="group h-auto p-0 text-xs">
          Don't have your export yet?
          <ChevronDown
            className="size-3 transition-transform group-data-[state=open]:rotate-180"
            aria-hidden="true"
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Tabs defaultValue="sugarwod" className="mx-auto mt-5 max-w-md text-left">
          <TabsList className="mx-auto">
            {SOURCES.map((source) => (
              <TabsTrigger key={source.id} value={source.id}>
                {source.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {SOURCES.map((source) => (
            // A real tab widget with text-only panels, so each panel stays a focus stop (the WAI-ARIA tabs pattern), with a visible ring.
            <TabsContent key={source.id} value={source.id} tabIndex={0} className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              <div className="rounded-lg border border-border p-4">
                {source.where && (
                  <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{source.where}</p>
                )}
                <ol className="flex flex-col gap-3">
                  {source.steps.map((step, i) => (
                    <li key={step} className="flex gap-3">
                      <span
                        className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[11px] font-semibold tabular"
                        aria-hidden="true"
                      >
                        {i + 1}
                      </span>
                      <span className="text-sm leading-relaxed text-muted-foreground">
                        {stepParts(step).map((part, j) =>
                          part.bold ? <strong key={j} className="font-semibold text-foreground">{part.text}</strong> : part.text
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </CollapsibleContent>
    </Collapsible>
  );
}
