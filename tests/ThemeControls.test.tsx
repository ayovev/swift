import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ThemeControls } from "@/components/theme/ThemeControls";
import { ThemeProvider } from "@/components/theme/ThemeProvider";

afterEach(() => {
  localStorage.removeItem("swift.theme");
});

function renderControls() {
  return render(
    <ThemeProvider>
      <ThemeControls />
    </ThemeProvider>
  );
}

describe("ThemeControls", () => {
  it("offers light, dark and system, and no accent picker", () => {
    renderControls();

    for (const name of ["Light", "Dark", "System"]) screen.getByRole("radio", { name });
    expect(screen.queryByRole("button", { name: /accent color/i })).not.toBeInTheDocument();
  });

  // jsdom evaluates no media queries, so this pins the classes, as checkbox.test.tsx does for sizes. The swap itself
  // (a phone icon only on a coarse primary pointer, a monitor otherwise) was measured in Chromium with touch emulation.
  it("draws System as a monitor, and as a phone only on a touch screen, with CSS and no script", () => {
    renderControls();

    const icons = screen.getByRole("radio", { name: "System" }).querySelectorAll("svg");
    expect(icons).toHaveLength(2);
    const monitor = icons[0]!;
    const phone = icons[1]!;
    expect(monitor).toHaveClass("lucide-monitor", "pointer-coarse:hidden");
    expect(phone).toHaveClass("lucide-smartphone", "hidden", "pointer-coarse:block");
    for (const icon of icons) expect(icon).toHaveAttribute("aria-hidden", "true");
    // The accessible name stays "System" whichever icon shows.
    expect(screen.getByRole("radio", { name: "System" })).toHaveAttribute("aria-label", "System");
  });

  it("switches color mode", () => {
    renderControls();

    const dark = screen.getByRole("radio", { name: "Dark" });
    expect(dark).toHaveAttribute("aria-checked", "false");

    fireEvent.click(dark);

    expect(dark).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
