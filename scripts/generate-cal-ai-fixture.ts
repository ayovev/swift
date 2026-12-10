/**
 * Writes `tests/fixtures/cal-ai-report-synthetic.pdf`, a made-up Cal AI report for `tests/calAiPdf.test.ts`.
 *
 * Dev-only and run once, like `generate_parity_fixture.py`; never bundled. Every name, food and number below is invented. It
 * copies the layout of the one real report seen (summary pages with the person's details, then a block per day: the date, a
 * header row, a row per food, a TOTAL line), printed by Chromium as Cal AI's own report is, so the test runs the real pdf.js
 * text path. No real report is committed: it is a person's diary.
 *
 *     node scripts/generate-cal-ai-fixture.ts
 *
 * Needs Playwright's Chromium (pre-installed in Swift's cloud sessions; not a dependency of the app).
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

interface Food {
  name: string;
  kcal: number;
  p: number;
  c: number;
  f: number;
  time: string;
}
interface Day {
  heading: string;
  foods: Food[];
  burned?: number;
}

const DAYS: Day[] = [
  {
    heading: "March 2, 2026",
    foods: [
      { name: "Oatmeal with Berries", kcal: 310, p: 9, c: 54, f: 6, time: "7:05am" },
      { name: "Grilled Chicken Rice Bowl with Roasted Vegetables and Tahini Dressing", kcal: 640, p: 48, c: 62, f: 20, time: "12:40pm" },
      { name: "Protein Shake", kcal: 160, p: 30, c: 5, f: 2, time: "4:15pm" },
      { name: "Salmon and Potatoes", kcal: 580, p: 42, c: 45, f: 24, time: "7:30pm" },
    ],
  },
  {
    heading: "March 3, 2026",
    burned: 250,
    foods: Array.from({ length: 22 }, (_, i) => ({ name: `Snack ${i + 1}`, kcal: 50, p: 3, c: 6, f: 1, time: `${(i % 12) + 1}:00pm` })),
  },
  {
    heading: "March 5, 2026",
    foods: [
      { name: "Eggs and Toast", kcal: 420, p: 24, c: 30, f: 22, time: "8:10am" },
      { name: "Turkey Sandwich", kcal: 510, p: 35, c: 48, f: 18, time: "1:05pm" },
    ],
  },
];

const RUNNING_HEADER = `<div class="run"><div>Sample Athlete's Report</div><div>Start: 03/01/2026 · End: 03/31/2026</div></div>`;

const row = (f: Food) =>
  `<tr><td class="name">${f.name}</td><td>${f.kcal}</td><td>${f.p}g</td><td>${f.c}g</td><td>${f.f}g</td><td>0g</td><td>0g</td><td>0mg</td><td>${f.time}</td></tr>`;

function dayBlock(d: Day): string {
  const eaten = d.foods.reduce((s, f) => s + f.kcal, 0);
  const burned = d.burned ?? 0;
  return `<section class="day"><h2>${d.heading}</h2><table>
<thead><tr><th class="name">Foods</th><th>Calories</th><th>Protein</th><th>Carbs</th><th>Fat</th><th>Fiber</th><th>Sugar</th><th>Sodium</th><th>Time</th></tr></thead>
<tbody>${d.foods.map(row).join("")}</tbody></table>
<p class="total"><span>TOTAL</span><span>Calories eaten: ${eaten}</span><span>Calories burned: ${burned}</span><span>Net (eaten-burned): ${eaten - burned}</span></p></section>`;
}

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Cal AI Report</title><style>
@page { size: 8.5in 8.5in; margin: 0.4in; }
body { font: 9pt sans-serif; }
.run { font-size: 8pt; margin-bottom: 12pt; }
h1 { font-size: 16pt; } h2 { text-align: center; font-size: 11pt; margin: 8pt 0; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
td, th { text-align: right; padding: 3pt 4pt; font-weight: normal; }
.name { text-align: left; width: 34%; }
.total { display: flex; justify-content: space-between; font-weight: bold; }
.page { break-after: page; }
</style></head><body>
<div class="page">${RUNNING_HEADER}<h1>Cal AI Report</h1><p>Overview</p>
<table><tr><td class="name">Starting weight</td><td>150 lbs</td></tr><tr><td class="name">Date of birth</td><td>January 1, 1990</td></tr>
<tr><td class="name">Height</td><td>5 ft 6 in</td></tr></table>
<p>Weight History</p><table><tr><td class="name">150 lbs</td><td>March 1, 2026</td></tr><tr><td class="name">149 lbs</td><td>March 4, 2026</td></tr></table>
<p>Weekly summary</p><table><tr><td class="name">Summary for March 2 – March 5, 2026</td><td>2600</td><td>170g</td><td>240g</td><td>70g</td></tr></table></div>
<div>${RUNNING_HEADER}${DAYS.map(dayBlock).join("")}</div>
</body></html>`;

const require = createRequire(import.meta.url);
const { chromium } = require("playwright") as typeof import("playwright");
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html);
const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: false });
await browser.close();
writeFileSync(new URL("../tests/fixtures/cal-ai-report-synthetic.pdf", import.meta.url), pdf);
console.log(`wrote ${pdf.length} bytes`);
