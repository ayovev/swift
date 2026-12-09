import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EmptyStatePreview, FileEmptyState, NeedsBodyWeight, type UploadPromptState } from "@/components/dashboard/EmptyState";

function renderEmpty(state: UploadPromptState = { status: "idle" }, onFile = vi.fn()) {
  render(
    <FileEmptyState
      state={state}
      onFile={onFile}
      eyebrow="InBody"
      title="Weight over time"
      points={["Weight, scan by scan"]}
      buttonLabel="Add your InBody file"
      loadingLabel="Reading your scans…"
      which="The .csv file from Export."
      steps={["Open the app.", "Tap Export."]}
      preview="body"
    >
      Needs an InBody export.
    </FileEmptyState>
  );
  return { onFile, card: screen.getByRole("region", { name: "Weight over time" }) };
}

const csv = () => new File(["date\n"], "scans.csv", { type: "text/csv" });

describe("FileEmptyState", () => {
  it("names the view, says what it shows, and has one button", () => {
    renderEmpty();
    expect(screen.getByRole("heading", { level: 2, name: "Weight over time" })).toBeInTheDocument();
    expect(screen.getByText("Needs an InBody export.")).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("Weight, scan by scan");
    expect(screen.getByRole("button", { name: "Add your InBody file" })).toBeEnabled();
    expect(screen.getByText("Your files never leave this browser.")).toBeInTheDocument();
  });

  it("forwards a file picked through the button", () => {
    const { onFile } = renderEmpty();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input).toHaveAttribute("aria-hidden", "true");
    const file = csv();
    fireEvent.change(input, { target: { files: [file] } });
    expect(onFile).toHaveBeenCalledWith(file);
  });

  it("takes a file dropped anywhere on the card, and shows where to drop it while one is dragged over", () => {
    const { onFile, card } = renderEmpty();
    fireEvent.dragEnter(card, { dataTransfer: { types: ["Files"] } });
    expect(screen.getByText("Drop the file to add it")).toBeInTheDocument();
    const file = csv();
    fireEvent.drop(card, { dataTransfer: { files: [file], types: ["Files"] } });
    expect(onFile).toHaveBeenCalledWith(file);
    expect(screen.queryByText("Drop the file to add it")).not.toBeInTheDocument();
  });

  it("ignores a drag that carries no file", () => {
    const { card } = renderEmpty();
    fireEvent.dragEnter(card, { dataTransfer: { types: ["text/plain"] } });
    expect(screen.queryByText("Drop the file to add it")).not.toBeInTheDocument();
  });

  it("while a file is read, the button says so and takes no second file", () => {
    const { onFile, card } = renderEmpty({ status: "loading" });
    expect(screen.getByRole("button", { name: "Reading your scans…" })).toBeDisabled();
    fireEvent.drop(card, { dataTransfer: { files: [csv()], types: ["Files"] } });
    expect(onFile).not.toHaveBeenCalled();
  });

  it("states a refused file plainly", () => {
    renderEmpty({ status: "error", message: "This isn't an InBody export." });
    expect(screen.getByText("That file didn't work")).toBeInTheDocument();
    expect(screen.getByText("This isn't an InBody export.")).toBeInTheDocument();
  });

  it("opens the export steps on request", () => {
    renderEmpty();
    const toggle = screen.getByRole("button", { name: "How to export" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Tap Export.")).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Tap Export.")).toBeInTheDocument();
  });

  it("keeps the sketch out of the accessibility tree and out of forced colors: it is decoration, not data", () => {
    renderEmpty();
    const preview = screen.getByTestId("empty-state-preview");
    expect(preview).toHaveAttribute("aria-hidden", "true");
    expect(preview.className).toContain("forced-colors:hidden");
    // Hidden on a phone, where it would push the button down.
    expect(preview.className).toContain("hidden");
    expect(preview.className).toContain("md:block");
    // No numbers, and nothing focusable: the one line of text is the hint saying what the real charts do.
    expect(preview.textContent).toBe("Hover to read a point. Drag across to choose dates.");
    expect(preview.querySelector("[tabindex], button, a, input")).toBeNull();
  });
});

describe("EmptyStatePreview", () => {
  // jsdom has no layout, so give the chart a width: 200px over 20 bars is 10px a bar.
  const sized = (el: Element, width = 200) => {
    el.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 90, width, height: 90, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    return el;
  };
  const move = (el: Element, clientX: number, pointerType = "mouse") => fireEvent.pointerMove(el, { clientX, pointerType });

  it("follows a hover with a crosshair and a tooltip that holds no number, and clears on leave", () => {
    render(<EmptyStatePreview kind="nutrition" />);
    const chart = sized(screen.getByTestId("sketch-chart"));
    expect(screen.queryByTestId("sketch-tooltip")).toBeNull();
    move(chart, 55);
    const tip = screen.getByTestId("sketch-tooltip");
    expect(tip.textContent).toBe("");
    // Bar 5 of 20 sits left of the middle, so the tooltip opens to the right of the crosshair.
    expect(tip.style.left).toBe("30.5%");
    move(chart, 185);
    expect(screen.getByTestId("sketch-tooltip").style.right).not.toBe("");
    fireEvent.pointerLeave(chart);
    expect(screen.queryByTestId("sketch-tooltip")).toBeNull();
  });

  it("draws a band across the bars a mouse drags over, and none for a click that does not move", () => {
    render(<EmptyStatePreview kind="nutrition" />);
    const chart = sized(screen.getByTestId("sketch-chart"));
    fireEvent.pointerDown(chart, { clientX: 35, pointerType: "mouse" });
    move(chart, 95);
    fireEvent.pointerUp(chart, { clientX: 95, pointerType: "mouse" });
    const band = screen.getByTestId("sketch-band");
    expect(band.getAttribute("x")).toBe("30");
    expect(band.getAttribute("width")).toBe("70");

    fireEvent.pointerDown(chart, { clientX: 35, pointerType: "mouse" });
    fireEvent.pointerUp(chart, { clientX: 35, pointerType: "mouse" });
    expect(screen.queryByTestId("sketch-band")).toBeNull();
  });

  it("never draws a band for a finger, which is how the page scrolls", () => {
    render(<EmptyStatePreview kind="nutrition" />);
    const chart = sized(screen.getByTestId("sketch-chart"));
    expect(chart.getAttribute("class")).toContain("touch-pan-y");
    fireEvent.pointerDown(chart, { clientX: 35, pointerType: "touch" });
    move(chart, 95, "touch");
    expect(screen.queryByTestId("sketch-band")).toBeNull();
  });

  it("moves one crosshair across every Body composition row, and a drag on one row bands them all", () => {
    render(<EmptyStatePreview kind="body" />);
    const rows = screen.getAllByTestId("sketch-row").map((r) => sized(r, 90));
    expect(rows).toHaveLength(3);
    fireEvent.pointerDown(rows[1]!, { clientX: 20, pointerType: "mouse" });
    move(rows[1]!, 50);
    fireEvent.pointerUp(rows[1]!, { clientX: 50, pointerType: "mouse" });
    // 10 points over 90px is a point every 10px: 20px is point 2, 50px is point 5, and every row shows the band.
    const bands = screen.getAllByTestId("sketch-band");
    expect(bands).toHaveLength(3);
    for (const row of rows) expect(row.querySelectorAll("line")).toHaveLength(1);
  });
});

describe("NeedsBodyWeight", () => {
  it("offers both sources of a body weight when both handlers are passed", () => {
    const onOpenBody = vi.fn();
    render(
      <NeedsBodyWeight title="Needs a body weight" onBodyCompFile={vi.fn()} onOpenBody={onOpenBody}>
        It divides by body weight.
      </NeedsBodyWeight>
    );
    expect(screen.getByRole("button", { name: "Add your InBody file" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Log a weigh-in" }));
    expect(onOpenBody).toHaveBeenCalledOnce();
  });

  it("offers nothing it cannot do", () => {
    render(<NeedsBodyWeight title="Needs a body weight">It divides by body weight.</NeedsBodyWeight>);
    expect(screen.getByRole("heading", { name: "Needs a body weight" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
