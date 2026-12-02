import { formatNaira } from "@contracts/money";
import { getCachedBusinessSettings } from "@/lib/businessSettings";

const esc = (s: string | null | undefined) =>
  (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const BASE_CSS = `
  * { box-sizing: border-box; }
  body { font-family: "Helvetica Neue", Arial, sans-serif; color: #1a1a1a; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0; letter-spacing: 0.06em; }
  .muted { color: #666; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1a1a1a; padding-bottom: 12px; }
  .head .biz { text-align: right; }
  .kpis { display: flex; gap: 12px; margin: 16px 0; flex-wrap: wrap; }
  .kpi { border: 1px solid #ddd; padding: 10px 14px; min-width: 130px; }
  .kpi b { display: block; font-size: 9px; text-transform: uppercase; letter-spacing: 0.1em; color: #666; margin-bottom: 3px; }
  .kpi span { font-size: 15px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #666; border-bottom: 1px solid #999; padding: 6px 8px; }
  td { padding: 6px 8px; vertical-align: top; border-bottom: 1px solid #eee; }
  .r { text-align: right; }
  .pos { color: #0a7a3d; } .neg { color: #b00020; }
  tfoot td { font-weight: 700; border-top: 2px solid #1a1a1a; border-bottom: none; }
  .foot { margin-top: 28px; padding-top: 10px; border-top: 1px solid #ccc; display: flex; justify-content: space-between; }
  .sig { margin-top: 42px; display: flex; gap: 60px; }
  .sig div { border-top: 1px solid #666; padding-top: 4px; font-size: 10px; color: #666; min-width: 180px; }
  @media print { body { margin: 12mm; } }
`;

export interface PrintableProfitLoss {
  revenueKobo: number;
  salesCount: number;
  returnsKobo: number;
  returnsCount: number;
  cogsKobo: number;
  grossProfitKobo: number;
  grossMarginPct: number;
  wasteKobo: number;
  expenseCategories: { category: string; totalKobo: number; count: number }[];
  expensesKobo: number;
  payrollKobo: number;
  payrollRuns: number;
  netProfitKobo: number;
  netMarginPct: number;
}

function openPrintWindow(title: string, body: string): boolean {
  const html = `<!doctype html>
<html><head><meta charset="utf-8"/><title>${esc(title)}</title>
<style>${BASE_CSS}</style></head>
<body>${body}
<script>window.onload = () => { window.print(); };</script>
</body></html>`;
  const w = window.open("", "_blank", "width=900,height=1100");
  if (!w) return false;
  w.document.write(html);
  w.document.close();
  return true;
}

/** Profit & loss statement: revenue → COGS → gross → waste/expenses/payroll → net. */
export function printProfitLoss({
  from,
  to,
  pnl,
}: {
  from: string;
  to: string;
  pnl: PrintableProfitLoss;
}): boolean {
  const biz = getCachedBusinessSettings();
  const money = (k: number) => esc(formatNaira(k));
  const signed = (k: number) => `<span class="${k < 0 ? "neg" : "pos"}">${money(k)}</span>`;

  const lines: { label: string; valueKobo: number; note?: string; strong?: boolean }[] = [
    { label: "Revenue (completed sales)", valueKobo: pnl.revenueKobo, note: `${pnl.salesCount} sales`, strong: true },
    { label: "Cost of goods sold (kitchen usage)", valueKobo: -pnl.cogsKobo },
    { label: "Gross profit", valueKobo: pnl.grossProfitKobo, note: `${pnl.grossMarginPct.toFixed(1)}% margin`, strong: true },
    { label: "Stock waste (loss)", valueKobo: -pnl.wasteKobo },
    { label: "Expenses (approved)", valueKobo: -pnl.expensesKobo },
    { label: "Payroll (paid runs)", valueKobo: -pnl.payrollKobo, note: `${pnl.payrollRuns} run${pnl.payrollRuns === 1 ? "" : "s"}` },
    { label: "Net profit", valueKobo: pnl.netProfitKobo, note: `${pnl.netMarginPct.toFixed(1)}% margin`, strong: true },
  ];

  const body = `
  <div class="head">
    <div>
      <h1>Profit &amp; loss</h1>
      <div class="muted">${esc(from)} → ${esc(to)} · generated ${new Date().toLocaleString("en-NG")}</div>
    </div>
    <div class="biz">
      <strong>${esc(biz?.businessName) || "Royal Bite Kitchen"}</strong><br/>
      ${biz?.businessAddress ? `${esc(biz.businessAddress)}<br/>` : ""}
      ${biz?.businessPhone ? esc(biz.businessPhone) : ""}
    </div>
  </div>

  <div class="kpis">
    <div class="kpi"><b>Revenue</b><span>${money(pnl.revenueKobo)}</span></div>
    <div class="kpi"><b>COGS</b><span>${money(pnl.cogsKobo)}</span></div>
    <div class="kpi"><b>Gross profit</b><span>${money(pnl.grossProfitKobo)}</span></div>
    <div class="kpi"><b>Expenses</b><span>${money(pnl.expensesKobo)}</span></div>
    <div class="kpi"><b>Payroll</b><span>${money(pnl.payrollKobo)}</span></div>
    <div class="kpi"><b>Net profit</b><span>${money(pnl.netProfitKobo)}</span></div>
  </div>

  <table>
    <thead><tr><th>Line</th><th class="r">Amount</th><th>Note</th></tr></thead>
    <tbody>
      ${lines
        .map(
          (l) => `<tr>
        <td>${l.strong ? `<strong>${esc(l.label)}</strong>` : esc(l.label)}</td>
        <td class="r">${signed(l.valueKobo)}</td>
        <td class="muted">${esc(l.note ?? "")}</td>
      </tr>`,
        )
        .join("")}
    </tbody>
  </table>

  ${
    pnl.expenseCategories.length > 0
      ? `<table>
    <thead><tr><th>Expense category</th><th class="r">Count</th><th class="r">Amount</th></tr></thead>
    <tbody>
      ${pnl.expenseCategories
        .map(
          (c) => `<tr>
        <td>${esc(c.category[0].toUpperCase() + c.category.slice(1))}</td>
        <td class="r">${c.count}</td>
        <td class="r">${money(c.totalKobo)}</td>
      </tr>`,
        )
        .join("")}
    </tbody>
    <tfoot><tr><td>Total expenses</td><td class="r">${pnl.expenseCategories.reduce((s, c) => s + c.count, 0)}</td><td class="r">${money(pnl.expensesKobo)}</td></tr></tfoot>
  </table>`
      : ""
  }

  <div class="sig">
    <div>Prepared by</div>
    <div>Reviewed by</div>
  </div>

  <div class="foot">
    <span class="muted">COGS uses each stock movement's unit-cost snapshot at the time it happened.</span>
    <span class="muted">Generated by ${esc(biz?.businessName) || "Royal Bite Kitchen"} POS</span>
  </div>`;

  return openPrintWindow(`Profit & loss ${from} to ${to}`, body);
}

/**
 * Generic tabular report printer used by the Reports Center: a business
 * header, optional KPI boxes, and one table of pre-formatted string cells.
 */
export function printTableReport({
  title,
  subtitle,
  kpis,
  columns,
  rows,
  footerNote,
}: {
  title: string;
  /** e.g. "2026-12-01 → 2026-12-02 · staff: all · generated …" */
  subtitle?: string;
  kpis?: { label: string; value: string }[];
  columns: { label: string; align?: "left" | "right" }[];
  rows: string[][];
  footerNote?: string;
}): boolean {
  const biz = getCachedBusinessSettings();
  const body = `
  <div class="head">
    <div>
      <h1>${esc(title)}</h1>
      ${subtitle ? `<div class="muted">${esc(subtitle)}</div>` : ""}
    </div>
    <div class="biz">
      <strong>${esc(biz?.businessName) || "Royal Bite Kitchen"}</strong><br/>
      ${biz?.businessAddress ? `${esc(biz.businessAddress)}<br/>` : ""}
      ${biz?.businessPhone ? esc(biz.businessPhone) : ""}
    </div>
  </div>

  ${
    kpis && kpis.length > 0
      ? `<div class="kpis">${kpis
          .map((k) => `<div class="kpi"><b>${esc(k.label)}</b><span>${esc(k.value)}</span></div>`)
          .join("")}</div>`
      : ""
  }

  <table>
    <thead><tr>${columns
      .map((c) => `<th class="${c.align === "right" ? "r" : ""}">${esc(c.label)}</th>`)
      .join("")}</tr></thead>
    <tbody>
      ${rows
        .map(
          (r) => `<tr>${r
            .map((cell, i) => `<td class="${columns[i]?.align === "right" ? "r" : ""}">${esc(cell)}</td>`)
            .join("")}</tr>`,
        )
        .join("")}
    </tbody>
  </table>

  <div class="foot">
    <span class="muted">${rows.length} row${rows.length === 1 ? "" : "s"}${footerNote ? ` · ${esc(footerNote)}` : ""}</span>
    <span class="muted">Generated by ${esc(biz?.businessName) || "Royal Bite Kitchen"} POS</span>
  </div>`;

  return openPrintWindow(title, body);
}
