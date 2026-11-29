import * as React from "react"
import { Check } from "lucide-react"
import { Checkbox as CheckboxPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

/**
 * The control is a 24 by 24 target (WCAG 2.5.8) drawing a 16 by 16 box. The root is the target and the box is a child, so the hit area is
 * larger than what is seen; `-m-1` takes the extra 4px back from the layout, so a row lays out as it did when the root was the box itself.
 * Focus, checked and disabled styling live on the box through `group-*`, since the root no longer draws anything.
 */
function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer group -m-1 flex size-6 shrink-0 items-center justify-center rounded-md outline-none",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      <span
        data-slot="checkbox-box"
        className={cn(
          "flex size-4 items-center justify-center rounded-[4px] border border-input bg-background text-current shadow-xs transition-shadow dark:bg-input/30",
          "group-focus-visible:border-ring group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50",
          "group-data-[state=checked]:border-primary group-data-[state=checked]:bg-primary group-data-[state=checked]:text-primary-foreground"
        )}
      >
        <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="flex items-center justify-center text-current">
          <Check className="size-3.5" aria-hidden="true" />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
