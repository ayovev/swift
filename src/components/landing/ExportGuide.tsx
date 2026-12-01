import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface ExportSource {
  id: string;
  label: string;
  steps: readonly string[];
}

const SOURCES: readonly ExportSource[] = [
  {
    id: "sugarwod",
    label: "SugarWOD",
    steps: [
      "In the SugarWOD app, tap your profile photo at the top right, then Account Settings.",
      "Tap Export Workouts, then Export Workouts again to confirm.",
      "SugarWOD emails you a CSV of every workout you've logged.",
      "Save the CSV from that email. That's the file to drop in above.",
    ],
  },
  {
    id: "inbody",
    label: "InBody",
    steps: [
      "Open the InBody app and go to your result history.",
      "Tap Export or Share on a scan, and choose CSV.",
      "Include as many past scans as you want tracked.",
      "That CSV goes on the Body Comp tab, once you're in the dashboard.",
    ],
  },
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
              <ol className="flex flex-col gap-3 rounded-lg border border-border p-4">
                {source.steps.map((step, i) => (
                  <li key={step} className="flex gap-3">
                    <span
                      className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[11px] font-semibold tabular"
                      aria-hidden="true"
                    >
                      {i + 1}
                    </span>
                    <span className="text-sm leading-relaxed text-muted-foreground">{step}</span>
                  </li>
                ))}
              </ol>
            </TabsContent>
          ))}
        </Tabs>
      </CollapsibleContent>
    </Collapsible>
  );
}
