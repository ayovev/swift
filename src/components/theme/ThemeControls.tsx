import { Monitor, Moon, Smartphone, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ACTIVE_SEGMENT_CLASSES } from "@/components/dashboard/SegmentedControl";
import { capture } from "@/lib/posthog";
import { useTheme, type ModePreference } from "@/lib/theme/useTheme";
import { cn } from "@/lib/utils";

const ICON_CLASS = "size-3.5";

/**
 * "System" follows the device, so its icon is the device: a phone on a touch
 * screen (a coarse primary pointer), a monitor otherwise. Both are rendered
 * and CSS picks one, so there is no script, no resize listener and no flash.
 * It follows the input, not the window width, so a narrow desktop window
 * keeps the monitor.
 */
function SystemIcon() {
  return (
    <>
      <Monitor className={cn(ICON_CLASS, "pointer-coarse:hidden")} aria-hidden="true" />
      <Smartphone className={cn(ICON_CLASS, "hidden pointer-coarse:block")} aria-hidden="true" />
    </>
  );
}

const MODE_OPTIONS: { value: ModePreference; label: string; Icon: () => React.JSX.Element }[] = [
  { value: "light", label: "Light", Icon: () => <Sun className={ICON_CLASS} aria-hidden="true" /> },
  { value: "dark", label: "Dark", Icon: () => <Moon className={ICON_CLASS} aria-hidden="true" /> },
  { value: "system", label: "System", Icon: SystemIcon },
];

/**
 * Light, dark or system, as one bordered segmented pill in Landing's header.
 * Mode is the only theme control on the landing page: the accent is chosen in
 * Settings once there is data to style (Settings renders its own accent and
 * mode controls from the same `useTheme()` state).
 */
export function ThemeControls() {
  const { mode, setMode } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Color mode"
      className="flex items-center gap-0.5 rounded-md border border-border p-0.5"
    >
      {MODE_OPTIONS.map(({ value, label, Icon }) => {
        const active = mode === value;
        return (
          <Button
            key={value}
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            variant="ghost"
            size="sm"
            onClick={() => {
              setMode(value);
              capture({ name: "theme_changed", props: { mode: value } });
            }}
            className={cn("h-7 w-8 px-0", active && ACTIVE_SEGMENT_CLASSES)}
          >
            <Icon />
          </Button>
        );
      })}
    </div>
  );
}
