/**
 * Text lines from a PDF page's positioned text items. Pure, so it is tested without pdf.js: `readPdfText.ts` hands it what
 * pdf.js's `getTextContent()` returns.
 *
 * A PDF has no lines, only runs of text placed at x, y. Runs whose baselines are within `SAME_LINE_PT` of each other are one
 * line (a table row's cells share a baseline), read left to right. Two runs are joined with a space when there is a visible
 * gap between them, and run together when one ends where the next starts (a word a PDF writer split in two).
 */

export interface PositionedText {
  str: string;
  /** Left edge, in PDF points. */
  x: number;
  /** Baseline, in PDF points, growing upward. */
  y: number;
  width: number;
}

const SAME_LINE_PT = 2;
const WORD_GAP_PT = 1;

export function linesFromItems(items: readonly PositionedText[]): string[] {
  const visible = items.filter((i) => i.str.trim() !== "");
  // Top of the page first, then left to right.
  const sorted = [...visible].sort((a, b) => b.y - a.y || a.x - b.x);

  const rows: PositionedText[][] = [];
  for (const item of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0]!.y - item.y) <= SAME_LINE_PT) row.push(item);
    else rows.push([item]);
  }

  return rows.map((row) => {
    const cells = [...row].sort((a, b) => a.x - b.x);
    let text = "";
    let end = -Infinity;
    for (const cell of cells) {
      text += text !== "" && cell.x - end > WORD_GAP_PT ? ` ${cell.str}` : cell.str;
      end = cell.x + cell.width;
    }
    return text.replace(/\s+/g, " ").trim();
  });
}

/** A text item as pdf.js's `getTextContent()` gives it; a marked-content item has no `str` and is skipped. */
export type PdfTextItem = { str: string; transform: number[]; width: number } | { type: string };

/** One page's lines, straight from pdf.js's items (the mapping `readPdfText.ts` uses, shared so the tests run the same code). */
export function linesFromPdfItems(items: readonly PdfTextItem[]): string[] {
  const positioned: PositionedText[] = [];
  for (const item of items) {
    if (!("str" in item)) continue;
    positioned.push({ str: item.str, x: item.transform[4] ?? 0, y: item.transform[5] ?? 0, width: item.width });
  }
  return linesFromItems(positioned);
}
