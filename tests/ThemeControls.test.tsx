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

  it("switches color mode", () => {
    renderControls();

    const dark = screen.getByRole("radio", { name: "Dark" });
    expect(dark).toHaveAttribute("aria-checked", "false");

    fireEvent.click(dark);

    expect(dark).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
