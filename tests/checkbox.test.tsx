import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "@/components/ui/checkbox";

describe("Checkbox", () => {
  it("is a 24 by 24 target drawing a 16 by 16 box (WCAG 2.5.8), with the extra taken back from the layout", () => {
    // jsdom has no layout, so the sizes are pinned as classes; they were measured in Chromium.
    render(<Checkbox aria-label="Ongoing" />);
    const root = screen.getByRole("checkbox", { name: "Ongoing" });
    expect(root).toHaveClass("size-6", "-m-1");
    const box = root.querySelector('[data-slot="checkbox-box"]');
    expect(box).toHaveClass("size-4");
  });

  it("still toggles, and shows its checked state through the box", () => {
    const onChange = vi.fn();
    render(<Checkbox aria-label="Ongoing" onCheckedChange={onChange} />);
    const root = screen.getByRole("checkbox", { name: "Ongoing" });
    fireEvent.click(root);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(root).toBeChecked();
    expect(root.querySelector('[data-slot="checkbox-indicator"]')).not.toBeNull();
  });

  it("is not clickable when disabled", () => {
    const onChange = vi.fn();
    render(<Checkbox aria-label="Ongoing" disabled onCheckedChange={onChange} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Ongoing" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
