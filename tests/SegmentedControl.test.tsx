import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl, type SegmentedControlOption } from "@/components/dashboard/SegmentedControl";

// jsdom doesn't implement ResizeObserver; Radix Tooltip's arrow sizing needs
// one to mount at all, the same way tests/setup.ts polyfills IndexedDB.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverStub);

type Choice = "a" | "b";

const OPTIONS: readonly SegmentedControlOption<Choice>[] = [
  { id: "a", label: "A" },
  { id: "b", label: "B", disabled: true, title: "Not available right now — do X to enable it." },
];

describe("SegmentedControl", () => {
  it("can collapse an option's label to its icon on a phone and keep the label as the accessible name", () => {
    render(
      <SegmentedControl
        value="a"
        onChange={vi.fn()}
        options={[
          { id: "a", label: "A", icon: <svg data-testid="icon-a" aria-hidden="true" />, collapseLabel: true },
          { id: "b", label: "B", icon: <svg data-testid="icon-b" aria-hidden="true" /> },
        ]}
        ariaLabel="Choice"
      />
    );
    // The name is the label either way; only the collapsing option's text is visually hidden below sm.
    expect(screen.getByRole("button", { name: "A" }).querySelector("span")?.className).toMatch(/max-sm:sr-only/);
    expect(screen.getByRole("button", { name: "B" }).querySelector("span")?.className ?? "").not.toMatch(/sr-only/);
    expect(screen.getByTestId("icon-a")).toBeInTheDocument();
  });

  it("renders a disabled option as an unclickable button", () => {
    const onChange = vi.fn();
    render(<SegmentedControl value="a" onChange={onChange} options={OPTIONS} ariaLabel="Choice" />);

    const disabledButton = screen.getByRole("button", { name: "B" });
    expect(disabledButton).toBeDisabled();

    fireEvent.click(disabledButton);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the disabled option's reason in a tooltip on hover, since a disabled button can't carry a native title", () => {
    render(<SegmentedControl value="a" onChange={vi.fn()} options={OPTIONS} ariaLabel="Choice" />);

    expect(screen.queryByText(/not available right now/i)).not.toBeInTheDocument();

    const disabledButton = screen.getByRole("button", { name: "B" });
    // The disabled button itself is pointer-events-none, so the hover target
    // that actually triggers the tooltip is its focusable wrapper span.
    const trigger = disabledButton.closest("span[tabindex]");
    expect(trigger).not.toBeNull();

    fireEvent.focus(trigger!);
    screen.getByText(/not available right now/i);

    fireEvent.blur(trigger!);
    expect(screen.queryByText(/not available right now/i)).not.toBeInTheDocument();
  });

  it("does not wrap an enabled option in a tooltip trigger", () => {
    render(<SegmentedControl value="a" onChange={vi.fn()} options={OPTIONS} ariaLabel="Choice" />);

    const enabledButton = screen.getByRole("button", { name: "A" });
    expect(enabledButton.closest("span[tabindex]")).toBeNull();
  });

  it("lays options out as equal cells on a phone only when asked, and not otherwise (R-71)", () => {
    // Seven options of different widths wrapped as 3, 3 and 1 with a ragged edge. jsdom has no layout; the classes are what Chromium measured at 320 and 375px.
    const { rerender } = render(<SegmentedControl value="a" onChange={vi.fn()} options={OPTIONS} ariaLabel="Choice" wrap />);
    expect(screen.getByRole("group", { name: "Choice" }).className).not.toMatch(/max-sm:grid/);
    expect(screen.getByRole("button", { name: "A" }).className).not.toMatch(/max-sm:w-full/);

    rerender(<SegmentedControl value="a" onChange={vi.fn()} options={OPTIONS} ariaLabel="Choice" wrap evenOnPhone />);
    const group = screen.getByRole("group", { name: "Choice" });
    expect(group.className).toMatch(/max-sm:grid/);
    expect(group.className).toMatch(/max-sm:grid-cols-3/);
    expect(group.className).toMatch(/max-sm:w-full/);
    expect(screen.getByRole("button", { name: "A" }).className).toMatch(/max-sm:w-full/);
    // The disabled option's tooltip wrapper fills its cell too.
    expect(screen.getByRole("button", { name: "B" }).closest("span[tabindex]")).toHaveClass("max-sm:flex");
  });
});
