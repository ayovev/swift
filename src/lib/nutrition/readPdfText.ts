import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { linesFromPdfItems } from "./pdfLines";

/**
 * The one file that touches pdf.js (Mozilla's PDF reader). It is fetched only when an athlete picks a PDF (`readNutritionFile.ts`
 * imports it on demand), so no other visit pays for it.
 *
 * Everything happens in this browser: the file's bytes are handed to pdf.js, which parses them in a web worker served from our
 * own origin (the CSP's `worker-src 'self'` already allows it; nothing is fetched from anywhere else, and no font, CMap or
 * image decoder is asked for, because only text is read). Pages are read for their text alone and nothing is rendered.
 */
GlobalWorkerOptions.workerSrc = workerUrl;

/** Every page's text, as lines, in page order. */
export async function readPdfLines(data: ArrayBuffer): Promise<string[]> {
  const task = getDocument({ data: new Uint8Array(data), stopAtErrors: true });
  try {
    const doc = await task.promise;
    const lines: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      lines.push(...linesFromPdfItems(content.items));
      page.cleanup();
    }
    return lines;
  } finally {
    // Ends the worker too, so nothing of the file stays in memory once its days are read.
    void task.destroy();
  }
}
