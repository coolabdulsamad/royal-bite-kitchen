import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Bike,
  Boxes,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  Info,
  Layers,
  Loader2,
  Printer,
  Receipt,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
  XCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { trpc } from "@/providers/trpc";
import { formatNaira } from "@contracts/money";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@contracts/orders";
import { ORDER_SOURCES, ORDER_SOURCE_LABEL, type OrderSource } from "@contracts/partners";
import { printProfitLoss, printTableReport } from "../lib/printReport";
import { downloadCsv } from "../lib/csv";

const ACCENT = "#C084FC";
const PRIMARY = "#9333EA";
const DIM = "#B3A897";
const LINE = "#3B2560";

type RangeKey = "today" | "yesterday" | "week" | "month" | "custom";
const RANGES: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "Last 7 days" },
  { key: "month", label: "Last 30 days" },
  { key: "custom", label: "Custom" },
];

type ReportKey =
  | "overview"
  | "daily"
  | "items"
  | "categories"
  | "payments"
  | "staff"
  | "hours"
  | "expenses"
  | "pnl"
  | "cogs"
  | "stockmovements"
  | "valuation"
  | "cashflow"
  | "payroll"
  | "debtors"
  | "settlements"
  | "delivery";

const REPORTS: { key: ReportKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "daily", label: "Daily sales" },
  { key: "items", label: "Sales by item" },
  { key: "categories", label: "By category" },
  { key: "payments", label: "Payment methods" },
  { key: "staff", label: "Staff performance" },
  { key: "hours", label: "Peak hours" },
  { key: "expenses", label: "Expenses" },
  { key: "pnl", label: "Profit & loss" },
  { key: "cogs", label: "COGS" },
  { key: "stockmovements", label: "Stock movements" },
  { key: "valuation", label: "Stock valuation" },
  { key: "cashflow", label: "Cash flow" },
  { key: "payroll", label: "Payroll" },
  { key: "debtors", label: "Customer debtors" },
  { key: "settlements", label: "Partner settlements" },
  { key: "delivery", label: "Own delivery" },
];

type Method = "cash" | "bank_pos" | "transfer";
const METHOD_LABEL: Record<Method, string> = {
  cash: "Cash",
  bank_pos: "Bank POS",
  transfer: "Transfer",
};

function isoDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function rangeFor(key: RangeKey, customFrom: string, customTo: string) {
  const today = new Date();
  const from = new Date();
  switch (key) {
    case "today":
      break;
    case "yesterday":
      from.setDate(from.getDate() - 1);
      today.setDate(today.getDate() - 1);
      break;
    case "week":
      from.setDate(from.getDate() - 6);
      break;
    case "month":
      from.setDate(from.getDate() - 29);
      break;
    case "custom":
      return { from: customFrom, to: customTo };
  }
  return { from: isoDay(from), to: isoDay(today) };
}

function KpiTile({ label, value, testid, tone }: { label: string; value: string; testid: string; tone?: "accent" | "red" }) {
  return (
    <div className="border border-royal-line bg-royal-panel px-4 py-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim">{label}</p>
      <p
        className={`mt-1 text-xl font-bold ${
          tone === "accent" ? "text-royal-accent" : tone === "red" ? "text-red-300" : "text-royal-cream"
        }`}
        data-testid={testid}
      >
        {value}
      </p>
    </div>
  );
}

/** Ranked horizontal bars, hand-rolled for a cleaner editorial look. */
function BarList({
  rows,
  testid,
  empty,
}: {
  rows: { label: string; value: string; pct: number; sub?: string }[];
  testid: string;
  empty: string;
}) {
  if (rows.length === 0) return <p className="mt-4 text-sm text-royal-dim">{empty}</p>;
  return (
    <div className="mt-4 space-y-3" data-testid={testid}>
      {rows.map((r, i) => (
        <div key={`${r.label}-${i}`}>
          <div className="flex items-baseline justify-between gap-3">
            <p className="truncate text-sm text-royal-cream">
              <span className="mr-2 text-[10px] uppercase tracking-[0.2em] text-royal-dim">{i + 1}</span>
              {r.label}
            </p>
            <p className="shrink-0 text-sm font-semibold text-royal-accent">{r.value}</p>
          </div>
          <div className="mt-1 h-1.5 w-full bg-royal-faint">
            <div
              className="h-full bg-gradient-to-r from-royal-primary to-royal-accent"
              style={{ width: `${Math.max(2, Math.round(r.pct * 100))}%` }}
            />
          </div>
          {r.sub && <p className="mt-0.5 text-[11px] text-royal-dim">{r.sub}</p>}
        </div>
      ))}
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="border border-royal-line bg-royal-panel p-6">
      <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-royal-accent">
        {icon}
        {title}
      </p>
      {children}
    </section>
  );
}

/** Print + CSV buttons for a report panel. */
function ActionBar({
  base,
  onPrint,
  onCsv,
  csvDisabled,
}: {
  base: string;
  onPrint?: () => void;
  onCsv?: () => void;
  csvDisabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      {onPrint && (
        <button
          type="button"
          onClick={onPrint}
          className="flex items-center gap-2 border border-royal-line px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim transition-colors hover:text-royal-cream"
          data-testid={`${base}-print`}
        >
          <Printer className="h-3.5 w-3.5" strokeWidth={2} />
          Print
        </button>
      )}
      {onCsv && (
        <button
          type="button"
          onClick={onCsv}
          disabled={csvDisabled}
          className="flex items-center gap-2 border border-royal-line px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim transition-colors hover:text-royal-cream disabled:opacity-40"
          data-testid={`${base}-csv`}
        >
          <Download className="h-3.5 w-3.5" strokeWidth={2} />
          CSV
        </button>
      )}
    </div>
  );
}

/** Debounce a free-text search box before it hits the server. */
function useDebounced(value: string, ms = 350): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

const inputCls =
  "royal-date mt-1 border-b border-royal-line bg-transparent py-1.5 text-sm text-royal-cream focus:border-royal-accent focus:outline-none";

const selectCls =
  "mt-1 border-b border-royal-line bg-transparent py-1.5 text-sm text-royal-cream focus:border-royal-accent focus:outline-none [&>option]:bg-royal-panel";

const TONE_STYLE: Record<string, { border: string; icon: React.ReactNode; label: string }> = {
  bad: {
    border: "border-red-400/50",
    icon: <XCircle className="h-4 w-4 shrink-0 text-red-300" strokeWidth={2} />,
    label: "text-red-300",
  },
  warn: {
    border: "border-amber-400/50",
    icon: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" strokeWidth={2} />,
    label: "text-amber-300",
  },
  good: {
    border: "border-royal-accent/50",
    icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-royal-accent" strokeWidth={2} />,
    label: "text-royal-accent",
  },
  info: {
    border: "border-royal-line",
    icon: <Info className="h-4 w-4 shrink-0 text-royal-dim" strokeWidth={2} />,
    label: "text-royal-cream",
  },
};

function InsightsSection({ range }: { range: { from: string; to: string } }) {
  const query = trpc.insights.generate.useQuery(range);
  const insights = query.data?.insights ?? [];

  return (
    <section className="border border-royal-line bg-royal-panel p-6" data-testid="insights">
      <div className="flex items-center justify-between gap-4">
        <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-royal-accent">
          <Sparkles className="h-4 w-4" strokeWidth={2} />
          Insights for this period
        </p>
        {query.data?.generatedAt && (
          <p className="text-[11px] text-royal-dim">
            computed {new Date(query.data.generatedAt).toLocaleTimeString()}
          </p>
        )}
      </div>
      {query.isLoading ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-royal-dim">
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} /> Analysing…
        </div>
      ) : (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {insights.map((i) => {
            const tone = TONE_STYLE[i.tone] ?? TONE_STYLE.info;
            return (
              <div
                key={i.id}
                className={`border ${tone.border} bg-royal-bg px-4 py-3`}
                data-testid={`insight-${i.id}`}
              >
                <p className={`flex items-center gap-2 text-sm font-semibold ${tone.label}`}>
                  {tone.icon}
                  {i.title}
                </p>
                <p className="mt-1.5 text-[13px] leading-5 text-royal-dim">{i.body}</p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

const tooltipStyle = {
  contentStyle: {
    background: "#1E0F35",
    border: `1px solid ${LINE}`,
    borderRadius: 0,
    fontSize: 12,
  },
  labelStyle: { color: DIM },
  itemStyle: { color: ACCENT },
};

type Filters = {
  range: { from: string; to: string };
  staffId: number | null;
  method: Method | null;
  channel: OrderSource | null;
};

function filterSuffix(f: Filters, staffList?: { id: number; name: string; staffCode: string }[]) {
  const parts: string[] = [`${f.range.from} → ${f.range.to}`];
  if (f.staffId) {
    const s = staffList?.find((x) => x.id === f.staffId);
    parts.push(`staff: ${s ? `${s.name} (${s.staffCode})` : `#${f.staffId}`}`);
  }
  if (f.method) parts.push(`method: ${METHOD_LABEL[f.method]}`);
  if (f.channel) parts.push(`channel: ${ORDER_SOURCE_LABEL[f.channel]}`);
  return parts.join(" · ");
}

/* ─── Overview: the classic dashboard, filter-aware ─── */
function OverviewPanel({ filters }: { filters: Filters }) {
  const input = { ...filters.range, staffId: filters.staffId, method: filters.method, channel: filters.channel };
  const overview = trpc.reports.overview.useQuery(input);
  const topItems = trpc.reports.topItems.useQuery({ ...input, limit: 10 });
  const payments = trpc.reports.paymentMethods.useQuery(input);
  const cats = trpc.reports.categories.useQuery(input);
  const staff = trpc.reports.staff.useQuery(input);
  const expenseCats = trpc.reports.expenseCategories.useQuery(filters.range);

  const o = overview.data;
  const loading = overview.isLoading;

  const maxTop = Math.max(1, ...(topItems.data?.items ?? []).map((i) => i.revenueKobo));
  const maxPay = Math.max(1, ...(payments.data?.methods ?? []).map((m) => m.totalKobo));

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-royal-dim">
        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} /> Loading reports…
      </div>
    );
  }

  return (
    <>
      <InsightsSection range={filters.range} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile label="Revenue" value={formatNaira(o?.revenueKobo ?? 0)} testid="kpi-revenue" tone="accent" />
        <KpiTile label="Sales" value={String(o?.salesCount ?? 0)} testid="kpi-sales" />
        <KpiTile label="Average ticket" value={formatNaira(o?.avgTicketKobo ?? 0)} testid="kpi-avg" />
        <KpiTile label="Items sold" value={String(o?.itemsSold ?? 0)} testid="kpi-items" />
        <KpiTile label="Expenses" value={formatNaira(o?.expensesKobo ?? 0)} testid="kpi-expenses" tone="red" />
        <KpiTile label="Net (revenue − expenses)" value={formatNaira(o?.netKobo ?? 0)} testid="kpi-net" />
        <KpiTile label="Discounts given" value={formatNaira(o?.discountKobo ?? 0)} testid="kpi-discounts" />
        <KpiTile label="Returns" value={String(o?.returnsCount ?? 0)} testid="kpi-returns" />
      </div>

      <DailySection filters={filters} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Section icon={<Trophy className="h-4 w-4" strokeWidth={2} />} title="Top-selling items">
          <BarList
            testid="top-items"
            empty="No items sold in this period."
            rows={(topItems.data?.items ?? []).map((i) => ({
              label: i.itemName,
              value: formatNaira(i.revenueKobo),
              pct: i.revenueKobo / maxTop,
              sub: `${i.quantity} sold`,
            }))}
          />
        </Section>

        <Section icon={<CreditCard className="h-4 w-4" strokeWidth={2} />} title="Payment methods">
          <BarList
            testid="payment-methods"
            empty="No payments in this period."
            rows={(payments.data?.methods ?? []).map((m) => ({
              label: METHOD_LABEL[m.method as Method] ?? m.method,
              value: formatNaira(m.totalKobo),
              pct: m.totalKobo / maxPay,
              sub: `${m.payments} payment${m.payments === 1 ? "" : "s"}`,
            }))}
          />
        </Section>

        <Section icon={<BarChart3 className="h-4 w-4" strokeWidth={2} />} title="Sales by category">
          <BarList
            testid="category-breakdown"
            empty="No category sales in this period."
            rows={(cats.data?.categories ?? []).map((c) => ({
              label: c.categoryName,
              value: formatNaira(c.revenueKobo),
              pct:
                c.revenueKobo /
                Math.max(1, ...(cats.data?.categories ?? []).map((x) => x.revenueKobo)),
              sub: `${c.quantity} items`,
            }))}
          />
        </Section>

        <HoursSection filters={filters} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section icon={<Users className="h-4 w-4" strokeWidth={2} />} title="Staff performance">
          {(staff.data?.staff ?? []).length === 0 ? (
            <p className="mt-4 text-sm text-royal-dim">No sales in this period.</p>
          ) : (
            <div className="mt-4 divide-y divide-royal-line border border-royal-line" data-testid="staff-table">
              {(staff.data?.staff ?? []).map((s) => (
                <div key={s.staffCode} className="flex items-center gap-4 px-5 py-3" data-testid={`staff-row-${s.staffCode}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-royal-cream">{s.staffName}</p>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-royal-dim">{s.staffCode}</p>
                  </div>
                  <p className="text-xs text-royal-dim">{s.salesCount} sales</p>
                  <p className="text-sm font-bold text-royal-accent">{formatNaira(s.revenueKobo)}</p>
                </div>
              ))}
            </div>
          )}
        </Section>

        <Section icon={<Receipt className="h-4 w-4" strokeWidth={2} />} title="Expenses by category">
          <BarList
            testid="expense-categories"
            empty="No expenses in this period."
            rows={(expenseCats.data?.categories ?? []).map((c) => ({
              label: c.category[0].toUpperCase() + c.category.slice(1),
              value: formatNaira(c.totalKobo),
              pct:
                c.totalKobo /
                Math.max(1, ...(expenseCats.data?.categories ?? []).map((x) => x.totalKobo)),
              sub: `${c.count} expense${c.count === 1 ? "" : "s"}`,
            }))}
          />
        </Section>
      </div>
    </>
  );
}

/* ─── Shared chart sections (used by Overview and their own panels) ─── */
function DailySection({ filters }: { filters: Filters }) {
  const daily = trpc.reports.daily.useQuery({
    ...filters.range,
    staffId: filters.staffId,
    method: filters.method,
    channel: filters.channel,
  });
  return (
    <Section icon={<TrendingUp className="h-4 w-4" strokeWidth={2} />} title="Daily revenue">
      {(daily.data?.days ?? []).length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No sales in this period.</p>
      ) : (
        <div className="mt-4 h-64" data-testid="daily-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={daily.data?.days ?? []} margin={{ left: 8, right: 8, top: 8 }}>
              <defs>
                <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={ACCENT} stopOpacity={0.45} />
                  <stop offset="100%" stopColor={PRIMARY} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={LINE} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: DIM, fontSize: 11 }} stroke={LINE} />
              <YAxis
                tick={{ fill: DIM, fontSize: 11 }}
                stroke={LINE}
                tickFormatter={(v: number) => `₦${Math.round(v / 100000)}k`}
                width={56}
              />
              <Tooltip
                {...tooltipStyle}
                formatter={(v: number) => [formatNaira(v), "Revenue"]}
              />
              <Area type="monotone" dataKey="revenueKobo" stroke={ACCENT} strokeWidth={2} fill="url(#rev)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Section>
  );
}

function HoursSection({ filters }: { filters: Filters }) {
  const hours = trpc.reports.hours.useQuery({
    ...filters.range,
    staffId: filters.staffId,
    method: filters.method,
    channel: filters.channel,
  });
  return (
    <Section icon={<Clock3 className="h-4 w-4" strokeWidth={2} />} title="Peak hours">
      {(hours.data?.hours ?? []).length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No sales in this period.</p>
      ) : (
        <div className="mt-4 h-56" data-testid="hours-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hours.data?.hours ?? []} margin={{ left: 8, right: 8, top: 8 }}>
              <CartesianGrid stroke={LINE} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="hour"
                tick={{ fill: DIM, fontSize: 11 }}
                stroke={LINE}
                tickFormatter={(h: number) => `${String(h).padStart(2, "0")}:00`}
              />
              <YAxis tick={{ fill: DIM, fontSize: 11 }} stroke={LINE} allowDecimals={false} width={40} />
              <Tooltip
                {...tooltipStyle}
                labelFormatter={(h: number) => `${String(h).padStart(2, "0")}:00 – ${String((h + 1) % 24).padStart(2, "0")}:00`}
                formatter={(v: number, name: string) => [
                  name === "revenueKobo" ? formatNaira(v) : v,
                  name === "revenueKobo" ? "Revenue" : "Sales",
                ]}
              />
              <Bar dataKey="salesCount" fill={ACCENT} radius={0} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Section>
  );
}

/* ─── Daily sales panel: chart + day-by-day table with print/CSV ─── */
function DailyPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const daily = trpc.reports.daily.useQuery({
    ...filters.range,
    staffId: filters.staffId,
    method: filters.method,
    channel: filters.channel,
  });
  const days = daily.data?.days ?? [];
  return (
    <>
      <DailySection filters={filters} />
      <Section icon={<TrendingUp className="h-4 w-4" strokeWidth={2} />} title="Day-by-day breakdown">
        <div className="mt-4 flex justify-end">
          <ActionBar
            base="daily"
            onPrint={() =>
              printTableReport({
                title: "Daily sales",
                subtitle: `${filterSuffix(filters, staffList)} · generated ${new Date().toLocaleString("en-NG")}`,
                columns: [
                  { label: "Date" },
                  { label: "Sales", align: "right" },
                  { label: "Revenue", align: "right" },
                ],
                rows: days.map((d) => [d.date, String(d.salesCount), formatNaira(d.revenueKobo)]),
              })
            }
            onCsv={() =>
              downloadCsv(
                `daily-sales_${filters.range.from}_${filters.range.to}.csv`,
                ["Date", "Sales", "Revenue"],
                days.map((d) => [d.date, d.salesCount, d.revenueKobo / 100]),
              )
            }
            csvDisabled={days.length === 0}
          />
        </div>
        {days.length === 0 ? (
          <p className="mt-4 text-sm text-royal-dim">No sales in this period.</p>
        ) : (
          <div className="mt-4 divide-y divide-royal-line border border-royal-line" data-testid="daily-table">
            {days.map((d) => (
              <div key={d.date} className="flex items-center gap-4 px-5 py-2.5" data-testid={`daily-row-${d.date}`}>
                <p className="min-w-0 flex-1 text-sm font-semibold text-royal-cream">{d.date}</p>
                <p className="text-xs text-royal-dim">{d.salesCount} sales</p>
                <p className="text-sm font-semibold text-royal-accent">{formatNaira(d.revenueKobo)}</p>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

/* ─── Sales by item: full ranking + search + print + CSV ─── */
function ItemsPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const [search, setSearch] = useState("");
  const q = trpc.reports.topItems.useQuery({
    ...filters.range,
    staffId: filters.staffId,
    method: filters.method,
    channel: filters.channel,
    limit: 50,
  });
  const items = (q.data?.items ?? []).filter((i) =>
    i.itemName.toLowerCase().includes(search.toLowerCase()),
  );
  const csv = () =>
    downloadCsv(
      `sales-by-item_${filters.range.from}_${filters.range.to}.csv`,
      ["Item", "Quantity sold", "Revenue"],
      items.map((i) => [i.itemName, i.quantity, i.revenueKobo / 100]),
    );
  const print = () =>
    printTableReport({
      title: "Sales by item",
      subtitle: `${filterSuffix(filters, staffList)} · generated ${new Date().toLocaleString("en-NG")}`,
      columns: [
        { label: "Item" },
        { label: "Qty sold", align: "right" },
        { label: "Revenue", align: "right" },
      ],
      rows: items.map((i) => [i.itemName, String(i.quantity), formatNaira(i.revenueKobo)]),
    });

  return (
    <Section icon={<Trophy className="h-4 w-4" strokeWidth={2} />} title="Sales by item">
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search items…"
          className={inputCls}
          data-testid="items-search"
        />
        <ActionBar base="items" onPrint={print} onCsv={csv} csvDisabled={items.length === 0} />
      </div>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No items sold in this period.</p>
      ) : (
        <div className="mt-4 divide-y divide-royal-line border border-royal-line" data-testid="items-table">
          {items.map((i, idx) => (
            <div key={`${i.itemName}-${idx}`} className="flex items-center gap-4 px-5 py-2.5" data-testid={`item-row-${idx}`}>
              <p className="w-6 text-[10px] uppercase tracking-[0.2em] text-royal-dim">{idx + 1}</p>
              <p className="min-w-0 flex-1 truncate text-sm font-semibold text-royal-cream">{i.itemName}</p>
              <p className="text-xs text-royal-dim">{i.quantity} sold</p>
              <p className="text-sm font-semibold text-royal-accent">{formatNaira(i.revenueKobo)}</p>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/* ─── By category ─── */
function CategoriesPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const q = trpc.reports.categories.useQuery({
    ...filters.range,
    staffId: filters.staffId,
    method: filters.method,
    channel: filters.channel,
  });
  const cats = q.data?.categories ?? [];
  const max = Math.max(1, ...cats.map((c) => c.revenueKobo));
  return (
    <Section icon={<BarChart3 className="h-4 w-4" strokeWidth={2} />} title="Sales by category">
      <div className="mt-4 flex justify-end">
        <ActionBar
          base="categories"
          onPrint={() =>
            printTableReport({
              title: "Sales by category",
              subtitle: `${filterSuffix(filters, staffList)} · generated ${new Date().toLocaleString("en-NG")}`,
              columns: [{ label: "Category" }, { label: "Items", align: "right" }, { label: "Revenue", align: "right" }],
              rows: cats.map((c) => [c.categoryName, String(c.quantity), formatNaira(c.revenueKobo)]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `sales-by-category_${filters.range.from}_${filters.range.to}.csv`,
              ["Category", "Quantity", "Revenue"],
              cats.map((c) => [c.categoryName, c.quantity, c.revenueKobo / 100]),
            )
          }
          csvDisabled={cats.length === 0}
        />
      </div>
      <BarList
        testid="categories-panel"
        empty="No category sales in this period."
        rows={cats.map((c) => ({
          label: c.categoryName,
          value: formatNaira(c.revenueKobo),
          pct: c.revenueKobo / max,
          sub: `${c.quantity} items`,
        }))}
      />
    </Section>
  );
}

/* ─── Payment methods ─── */
function PaymentsPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const q = trpc.reports.paymentMethods.useQuery({
    ...filters.range,
    staffId: filters.staffId,
    method: filters.method,
    channel: filters.channel,
  });
  const methods = q.data?.methods ?? [];
  const max = Math.max(1, ...methods.map((m) => m.totalKobo));
  return (
    <Section icon={<CreditCard className="h-4 w-4" strokeWidth={2} />} title="Payment methods">
      <div className="mt-4 flex justify-end">
        <ActionBar
          base="payments"
          onPrint={() =>
            printTableReport({
              title: "Payments by method",
              subtitle: `${filterSuffix(filters, staffList)} · generated ${new Date().toLocaleString("en-NG")}`,
              columns: [{ label: "Method" }, { label: "Payments", align: "right" }, { label: "Amount", align: "right" }],
              rows: methods.map((m) => [METHOD_LABEL[m.method as Method] ?? m.method, String(m.payments), formatNaira(m.totalKobo)]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `payment-methods_${filters.range.from}_${filters.range.to}.csv`,
              ["Method", "Payments", "Amount"],
              methods.map((m) => [METHOD_LABEL[m.method as Method] ?? m.method, m.payments, m.totalKobo / 100]),
            )
          }
          csvDisabled={methods.length === 0}
        />
      </div>
      <BarList
        testid="payments-panel"
        empty="No payments in this period."
        rows={methods.map((m) => ({
          label: METHOD_LABEL[m.method as Method] ?? m.method,
          value: formatNaira(m.totalKobo),
          pct: m.totalKobo / max,
          sub: `${m.payments} payment${m.payments === 1 ? "" : "s"}`,
        }))}
      />
    </Section>
  );
}

/* ─── Staff performance ─── */
function StaffPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const q = trpc.reports.staff.useQuery({
    ...filters.range,
    staffId: filters.staffId,
    method: filters.method,
    channel: filters.channel,
  });
  const staff = q.data?.staff ?? [];
  return (
    <Section icon={<Users className="h-4 w-4" strokeWidth={2} />} title="Staff performance">
      <div className="mt-4 flex justify-end">
        <ActionBar
          base="staff"
          onPrint={() =>
            printTableReport({
              title: "Staff performance",
              subtitle: `${filterSuffix(filters, staffList)} · generated ${new Date().toLocaleString("en-NG")}`,
              columns: [{ label: "Staff" }, { label: "Code" }, { label: "Sales", align: "right" }, { label: "Revenue", align: "right" }],
              rows: staff.map((s) => [s.staffName, s.staffCode, String(s.salesCount), formatNaira(s.revenueKobo)]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `staff-performance_${filters.range.from}_${filters.range.to}.csv`,
              ["Staff", "Code", "Sales", "Revenue"],
              staff.map((s) => [s.staffName, s.staffCode, s.salesCount, s.revenueKobo / 100]),
            )
          }
          csvDisabled={staff.length === 0}
        />
      </div>
      {staff.length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No sales in this period.</p>
      ) : (
        <div className="mt-4 divide-y divide-royal-line border border-royal-line" data-testid="staff-panel-table">
          {staff.map((s) => (
            <div key={s.staffCode} className="flex items-center gap-4 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-royal-cream">{s.staffName}</p>
                <p className="text-[11px] uppercase tracking-[0.2em] text-royal-dim">{s.staffCode}</p>
              </div>
              <p className="text-xs text-royal-dim">{s.salesCount} sales</p>
              <p className="text-sm font-bold text-royal-accent">{formatNaira(s.revenueKobo)}</p>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/* ─── Expenses: detailed register with server-side search ─── */
const EXPENSE_CATEGORIES = ["supplies", "utilities", "wages", "rent", "transport", "equipment", "other"] as const;

function ExpensesPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("");
  const debounced = useDebounced(search);
  const q = trpc.reports.expenseDetail.useQuery({
    ...filters.range,
    category: category === "" ? null : (category as (typeof EXPENSE_CATEGORIES)[number]),
    staffId: filters.staffId,
    q: debounced === "" ? null : debounced,
    limit: 300,
  });
  const rows = q.data?.rows ?? [];
  const t = q.data?.totals;
  const statusOf = (r: { status: string; voided: boolean }) =>
    r.voided ? "VOIDED" : r.status.toUpperCase();

  return (
    <Section icon={<Receipt className="h-4 w-4" strokeWidth={2} />} title="Expenses">
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile label="Rows" value={String(t?.count ?? 0)} testid="expenses-kpi-count" />
        <KpiTile label="Approved" value={formatNaira(t?.approvedKobo ?? 0)} testid="expenses-kpi-approved" tone="red" />
        <KpiTile label="Pending approval" value={formatNaira(t?.pendingKobo ?? 0)} testid="expenses-kpi-pending" />
        <KpiTile label="Voided" value={String(t?.voidedCount ?? 0)} testid="expenses-kpi-voided" />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes…"
            className={inputCls}
            data-testid="expenses-search"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={selectCls}
            data-testid="expenses-category"
          >
            <option value="">All categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </div>
        <ActionBar
          base="expenses"
          onPrint={() =>
            printTableReport({
              title: "Expenses",
              subtitle: `${filterSuffix(filters, staffList)}${category ? ` · category: ${category}` : ""} · generated ${new Date().toLocaleString("en-NG")}`,
              kpis: [
                { label: "Approved", value: formatNaira(t?.approvedKobo ?? 0) },
                { label: "Pending", value: formatNaira(t?.pendingKobo ?? 0) },
              ],
              columns: [
                { label: "Date" },
                { label: "Category" },
                { label: "Note" },
                { label: "Staff" },
                { label: "Status" },
                { label: "Amount", align: "right" },
              ],
              rows: rows.map((r) => [
                new Date(r.expenseAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }),
                r.category,
                r.note ?? "",
                r.staffName ?? "",
                statusOf(r),
                formatNaira(r.amountKobo),
              ]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `expenses_${filters.range.from}_${filters.range.to}.csv`,
              ["Date", "Category", "Note", "Staff", "Status", "Amount"],
              rows.map((r) => [
                r.expenseAt.slice(0, 10),
                r.category,
                r.note ?? "",
                r.staffName ?? "",
                statusOf(r),
                r.amountKobo / 100,
              ]),
            )
          }
          csvDisabled={rows.length === 0}
        />
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No expenses match this period.</p>
      ) : (
        <>
          <div className="royal-scroll mt-4 overflow-x-auto border border-royal-line" data-testid="expenses-table">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-royal-line text-left text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim">
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2">Category</th>
                  <th className="px-4 py-2">Note</th>
                  <th className="px-4 py-2">Staff</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-royal-line">
                {rows.map((r) => (
                  <tr key={r.id} data-testid={`expense-row-${r.id}`}>
                    <td className="px-4 py-2 text-xs text-royal-dim">
                      {new Date(r.expenseAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
                    </td>
                    <td className="px-4 py-2 text-xs uppercase tracking-[0.15em] text-royal-dim">{r.category}</td>
                    <td className="max-w-[220px] truncate px-4 py-2 text-sm text-royal-cream">{r.note ?? "—"}</td>
                    <td className="px-4 py-2 text-xs text-royal-dim">{r.staffName ?? "—"}</td>
                    <td className={`px-4 py-2 text-xs ${r.voided ? "text-red-300" : r.status === "approved" ? "text-royal-accent" : "text-amber-300"}`}>
                      {statusOf(r)}
                    </td>
                    <td className="px-4 py-2 text-right text-sm font-semibold text-royal-cream">{formatNaira(r.amountKobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {q.data?.truncated && (
            <p className="mt-2 text-[11px] text-royal-dim">Showing the first {rows.length} of {t?.count} rows — narrow the filters.</p>
          )}
        </>
      )}
    </Section>
  );
}

/* ─── Profit & loss ─── */
function PnlPanel({ filters }: { filters: Filters }) {
  const profitLoss = trpc.reports.profitAndLoss.useQuery(filters.range);
  const p = profitLoss.data;
  return (
    <Section icon={<TrendingUp className="h-4 w-4" strokeWidth={2} />} title="Profit & loss">
      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="text-[11px] text-royal-dim">
          Revenue minus kitchen cost (COGS), waste, approved expenses and paid payroll.
        </p>
        <ActionBar
          base="pnl"
          onPrint={() =>
            p && printProfitLoss({ from: filters.range.from, to: filters.range.to, pnl: p })
          }
          onCsv={() =>
            p &&
            downloadCsv(
              `profit-loss_${filters.range.from}_${filters.range.to}.csv`,
              ["Line", "Amount"],
              [
                ["Revenue", p.revenueKobo / 100],
                ["COGS (kitchen usage)", -p.cogsKobo / 100],
                ["Gross profit", p.grossProfitKobo / 100],
                ["Waste", -p.wasteKobo / 100],
                ["Expenses", -p.expensesKobo / 100],
                ["Payroll", -p.payrollKobo / 100],
                ["Net profit", p.netProfitKobo / 100],
              ],
            )
          }
        />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile label="Revenue" value={formatNaira(p?.revenueKobo ?? 0)} testid="pnl-kpi-revenue" tone="accent" />
        <KpiTile label="COGS (kitchen usage)" value={formatNaira(p?.cogsKobo ?? 0)} testid="pnl-kpi-cogs" tone="red" />
        <KpiTile
          label={`Gross profit · ${(p?.grossMarginPct ?? 0).toFixed(1)}%`}
          value={formatNaira(p?.grossProfitKobo ?? 0)}
          testid="pnl-kpi-gross"
        />
        <KpiTile label="Waste (stock loss)" value={formatNaira(p?.wasteKobo ?? 0)} testid="pnl-kpi-waste" tone="red" />
        <KpiTile label="Expenses" value={formatNaira(p?.expensesKobo ?? 0)} testid="pnl-kpi-expenses" tone="red" />
        <KpiTile
          label={`Payroll · ${p?.payrollRuns ?? 0} paid run${(p?.payrollRuns ?? 0) === 1 ? "" : "s"}`}
          value={formatNaira(p?.payrollKobo ?? 0)}
          testid="pnl-kpi-payroll"
          tone="red"
        />
        <KpiTile
          label={`Net profit · ${(p?.netMarginPct ?? 0).toFixed(1)}%`}
          value={formatNaira(p?.netProfitKobo ?? 0)}
          testid="pnl-kpi-net"
          tone={(p?.netProfitKobo ?? 0) < 0 ? "red" : "accent"}
        />
        <KpiTile label="Returns" value={formatNaira(p?.returnsKobo ?? 0)} testid="pnl-kpi-returns" />
      </div>
      {(p?.expenseCategories ?? []).length > 0 && (
        <BarList
          testid="pnl-expenses"
          empty=""
          rows={(p?.expenseCategories ?? []).map((c) => ({
            label: c.category[0].toUpperCase() + c.category.slice(1),
            value: formatNaira(c.totalKobo),
            pct:
              c.totalKobo /
              Math.max(1, ...(p?.expenseCategories ?? []).map((x) => x.totalKobo)),
            sub: `${c.count} expense${c.count === 1 ? "" : "s"}`,
          }))}
        />
      )}
    </Section>
  );
}

/* ─── COGS ─── */
function CogsPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const [search, setSearch] = useState("");
  const cogs = trpc.reports.cogs.useQuery(filters.range);
  const items = (cogs.data?.items ?? []).filter((it) =>
    it.itemName.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <Section icon={<Boxes className="h-4 w-4" strokeWidth={2} />} title="Cost of goods (COGS)">
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search items…"
          className={inputCls}
          data-testid="cogs-search"
        />
        <ActionBar
          base="cogs"
          onPrint={() =>
            printTableReport({
              title: "Cost of goods sold",
              subtitle: `${filterSuffix(filters, staffList)} · generated ${new Date().toLocaleString("en-NG")}`,
              kpis: [
                { label: "Usage cost", value: formatNaira(cogs.data?.usageCostKobo ?? 0) },
                { label: "Waste cost", value: formatNaira(cogs.data?.wasteCostKobo ?? 0) },
                { label: "Total COGS", value: formatNaira(cogs.data?.cogsKobo ?? 0) },
              ],
              columns: [
                { label: "Item" },
                { label: "Usage qty", align: "right" },
                { label: "Waste qty", align: "right" },
                { label: "Cost", align: "right" },
              ],
              rows: items.map((it) => [
                it.itemName,
                (it.usageMilli / 1000).toLocaleString(),
                (it.wasteMilli / 1000).toLocaleString(),
                formatNaira(it.usageCostKobo + it.wasteCostKobo),
              ]),
              footerNote: "Each movement is costed at its unit-cost snapshot.",
            })
          }
          onCsv={() =>
            downloadCsv(
              `cogs_${filters.range.from}_${filters.range.to}.csv`,
              ["Item", "Usage qty", "Waste qty", "Usage cost", "Waste cost", "Total cost"],
              items.map((it) => [
                it.itemName,
                it.usageMilli / 1000,
                it.wasteMilli / 1000,
                it.usageCostKobo / 100,
                it.wasteCostKobo / 100,
                (it.usageCostKobo + it.wasteCostKobo) / 100,
              ]),
            )
          }
          csvDisabled={items.length === 0}
        />
      </div>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No kitchen usage recorded in this period.</p>
      ) : (
        <>
          <div className="mt-4 divide-y divide-royal-line border border-royal-line" data-testid="cogs-table">
            <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 px-5 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim">
              <span>Item</span>
              <span className="text-right">Usage</span>
              <span className="text-right">Waste</span>
              <span className="text-right">Cost</span>
            </div>
            {items.map((it) => (
              <div
                key={it.itemId}
                className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-3 px-5 py-2.5"
                data-testid={`cogs-item-${it.itemId}`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-royal-cream">{it.itemName}</p>
                  {it.unpricedMilli > 0 && (
                    <p className="text-[10px] text-amber-300">unpriced qty {(it.unpricedMilli / 1000).toLocaleString()}</p>
                  )}
                </div>
                <p className="text-right text-xs text-royal-dim">{(it.usageMilli / 1000).toLocaleString()}</p>
                <p className="text-right text-xs text-royal-dim">{(it.wasteMilli / 1000).toLocaleString()}</p>
                <p className="text-right text-sm font-semibold text-royal-accent">
                  {formatNaira(it.usageCostKobo + it.wasteCostKobo)}
                </p>
              </div>
            ))}
            <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 border-t border-royal-line px-5 py-3">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim">Totals</span>
              <span className="text-right text-xs font-semibold text-royal-cream" data-testid="cogs-total-usage">
                {formatNaira(cogs.data?.usageCostKobo ?? 0)}
              </span>
              <span className="text-right text-xs font-semibold text-red-300" data-testid="cogs-total-waste">
                {formatNaira(cogs.data?.wasteCostKobo ?? 0)}
              </span>
              <span className="text-right text-sm font-bold text-royal-accent" data-testid="cogs-total">
                {formatNaira(cogs.data?.cogsKobo ?? 0)}
              </span>
            </div>
          </div>
          {(cogs.data?.items ?? []).some((it) => it.unpricedMilli > 0) && (
            <p className="mt-3 text-[11px] text-amber-300" data-testid="cogs-unpriced-note">
              Some movements have no unit price — set a cost on those stock items so COGS reflects them.
            </p>
          )}
        </>
      )}
    </Section>
  );
}

/* ─── Stock valuation ─── */
function ValuationPanel() {
  const [search, setSearch] = useState("");
  const valuation = trpc.reports.stockValuation.useQuery();
  const items = (valuation.data?.items ?? []).filter((it) =>
    it.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <Section icon={<Layers className="h-4 w-4" strokeWidth={2} />} title="Stock valuation">
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search items…"
          className={inputCls}
          data-testid="valuation-search"
        />
        <ActionBar
          base="valuation"
          onPrint={() =>
            printTableReport({
              title: "Stock valuation",
              subtitle: `as of ${new Date().toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })} · generated ${new Date().toLocaleString("en-NG")}`,
              kpis: [{ label: "Total stock value", value: formatNaira(valuation.data?.totalValueKobo ?? 0) }],
              columns: [
                { label: "Item" },
                { label: "Qty on hand", align: "right" },
                { label: "Unit cost", align: "right" },
                { label: "Value", align: "right" },
              ],
              rows: items.map((it) => [
                it.name,
                (it.quantityMilli / 1000).toLocaleString(),
                it.costPerUnitKobo != null ? formatNaira(it.costPerUnitKobo) : "no cost",
                formatNaira(it.valueKobo),
              ]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `stock-valuation_${isoDay(new Date())}.csv`,
              ["Item", "Qty on hand", "Unit cost", "Value"],
              items.map((it) => [
                it.name,
                it.quantityMilli / 1000,
                it.costPerUnitKobo != null ? it.costPerUnitKobo / 100 : "",
                it.valueKobo / 100,
              ]),
            )
          }
          csvDisabled={items.length === 0}
        />
      </div>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No active stock items.</p>
      ) : (
        <>
          <div className="mt-4 max-h-96 overflow-y-auto divide-y divide-royal-line border border-royal-line" data-testid="valuation-table">
            {items.map((it) => (
              <div key={it.id} className="flex items-center gap-4 px-5 py-2.5" data-testid={`valuation-item-${it.id}`}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-royal-cream">{it.name}</p>
                  <p className="text-[11px] text-royal-dim">
                    {(it.quantityMilli / 1000).toLocaleString()} units
                    {it.costPerUnitKobo != null ? ` · ${formatNaira(it.costPerUnitKobo)}/unit` : " · no cost set"}
                  </p>
                </div>
                <p className="text-sm font-semibold text-royal-accent">{formatNaira(it.valueKobo)}</p>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 border-t border-royal-line px-5 py-3">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim">
                Total stock value
              </span>
              <span className="text-sm font-bold text-royal-accent" data-testid="valuation-total">
                {formatNaira(valuation.data?.totalValueKobo ?? 0)}
              </span>
            </div>
          </div>
          {(valuation.data?.unpricedCount ?? 0) > 0 && (
            <p className="mt-3 text-[11px] text-amber-300" data-testid="valuation-unpriced-note">
              {valuation.data?.unpricedCount} priced-less item{valuation.data?.unpricedCount === 1 ? "" : "s"} with stock on
              hand are excluded from the total — set their unit cost to include them.
            </p>
          )}
        </>
      )}
    </Section>
  );
}

/* ─── Stock movements ledger ─── */
const MOVEMENT_TYPES = ["restock", "usage", "waste", "adjustment"] as const;

function StockMovementsPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState<string>("");
  const debounced = useDebounced(search);
  const q = trpc.reports.stockMovements.useQuery({
    ...filters.range,
    type: type === "" ? null : (type as (typeof MOVEMENT_TYPES)[number]),
    staffId: filters.staffId,
    q: debounced === "" ? null : debounced,
    limit: 300,
  });
  const rows = q.data?.rows ?? [];
  const t = q.data?.totals;
  const TYPE_TONE: Record<string, string> = {
    restock: "text-royal-accent",
    usage: "text-royal-cream",
    waste: "text-red-300",
    adjustment: "text-amber-300",
  };
  return (
    <Section icon={<Boxes className="h-4 w-4" strokeWidth={2} />} title="Stock movements">
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile label="Movements" value={String(t?.count ?? 0)} testid="sm-kpi-count" />
        <KpiTile label="Restocked" value={`${((t?.restockMilli ?? 0) / 1000).toLocaleString()} units`} testid="sm-kpi-restocked" />
        <KpiTile label="Restock spend" value={formatNaira(t?.restockSpendKobo ?? 0)} testid="sm-kpi-spend" tone="red" />
        <KpiTile label="Usage + waste cost" value={formatNaira((t?.usageCostKobo ?? 0) + (t?.wasteCostKobo ?? 0))} testid="sm-kpi-cost" />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item name…"
            className={inputCls}
            data-testid="sm-search"
          />
          <select value={type} onChange={(e) => setType(e.target.value)} className={selectCls} data-testid="sm-type">
            <option value="">All types</option>
            {MOVEMENT_TYPES.map((m) => (
              <option key={m} value={m}>
                {m[0].toUpperCase() + m.slice(1)}
              </option>
            ))}
          </select>
        </div>
        <ActionBar
          base="sm"
          onPrint={() =>
            printTableReport({
              title: "Stock movements",
              subtitle: `${filterSuffix(filters, staffList)}${type ? ` · type: ${type}` : ""} · generated ${new Date().toLocaleString("en-NG")}`,
              columns: [
                { label: "Time" },
                { label: "Item" },
                { label: "Type" },
                { label: "Qty", align: "right" },
                { label: "Balance", align: "right" },
                { label: "Unit cost", align: "right" },
                { label: "Staff" },
                { label: "Note" },
              ],
              rows: rows.map((r) => [
                new Date(r.createdAt).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
                r.itemName,
                r.type,
                (r.deltaMilli / 1000).toLocaleString(),
                (r.balanceAfterMilli / 1000).toLocaleString(),
                r.unitCostKobo != null ? formatNaira(r.unitCostKobo) : "—",
                r.staffName ?? "—",
                r.note ?? "",
              ]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `stock-movements_${filters.range.from}_${filters.range.to}.csv`,
              ["Time", "Item", "Type", "Qty", "Balance after", "Unit cost", "Total cost", "Staff", "Note"],
              rows.map((r) => [
                r.createdAt,
                r.itemName,
                r.type,
                r.deltaMilli / 1000,
                r.balanceAfterMilli / 1000,
                r.unitCostKobo != null ? r.unitCostKobo / 100 : "",
                r.totalCostKobo != null ? r.totalCostKobo / 100 : "",
                r.staffName ?? "",
                r.note ?? "",
              ]),
            )
          }
          csvDisabled={rows.length === 0}
        />
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No movements match this period.</p>
      ) : (
        <>
          <div className="royal-scroll mt-4 overflow-x-auto border border-royal-line" data-testid="sm-table">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-royal-line text-left text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim">
                  <th className="px-4 py-2">Time</th>
                  <th className="px-4 py-2">Item</th>
                  <th className="px-4 py-2">Type</th>
                  <th className="px-4 py-2 text-right">Qty</th>
                  <th className="px-4 py-2 text-right">Balance</th>
                  <th className="px-4 py-2 text-right">Unit cost</th>
                  <th className="px-4 py-2">Staff</th>
                  <th className="px-4 py-2">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-royal-line">
                {rows.map((r) => (
                  <tr key={r.id} data-testid={`sm-row-${r.id}`}>
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-royal-dim">
                      {new Date(r.createdAt).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-2 text-sm text-royal-cream">{r.itemName}</td>
                    <td className={`px-4 py-2 text-xs uppercase tracking-[0.15em] ${TYPE_TONE[r.type] ?? "text-royal-cream"}`}>
                      {r.type}
                    </td>
                    <td className={`px-4 py-2 text-right text-xs ${r.deltaMilli >= 0 ? "text-royal-accent" : "text-red-300"}`}>
                      {r.deltaMilli >= 0 ? "+" : ""}{(r.deltaMilli / 1000).toLocaleString()}
                    </td>
                    <td className="px-4 py-2 text-right text-xs text-royal-dim">{(r.balanceAfterMilli / 1000).toLocaleString()}</td>
                    <td className="px-4 py-2 text-right text-xs text-royal-dim">
                      {r.unitCostKobo != null ? formatNaira(r.unitCostKobo) : "—"}
                    </td>
                    <td className="px-4 py-2 text-xs text-royal-dim">{r.staffName ?? "—"}</td>
                    <td className="max-w-[180px] truncate px-4 py-2 text-xs text-royal-dim">{r.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {q.data?.truncated && (
            <p className="mt-2 text-[11px] text-royal-dim">Showing the first {rows.length} of {t?.count} movements — narrow the filters.</p>
          )}
        </>
      )}
    </Section>
  );
}

/* ─── Cash flow: account in/out + ledger-kind breakdown ─── */
const KIND_LABEL: Record<string, string> = {
  sale_payment: "Sales payments",
  expense: "Expenses",
  transfer: "Transfers (internal)",
  money_in: "Money in",
  money_out: "Money out",
  adjustment: "Adjustments",
  credit_repayment: "Credit repayments",
  payroll: "Payroll",
};

function CashFlowPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const q = trpc.reports.cashFlow.useQuery(filters.range);
  const d = q.data;
  const maxNet = Math.max(1, ...(d?.kinds ?? []).map((k) => Math.max(k.inKobo, k.outKobo)));
  return (
    <Section icon={<Receipt className="h-4 w-4" strokeWidth={2} />} title="Cash flow">
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile label="Total in" value={formatNaira(d?.totalInKobo ?? 0)} testid="cf-kpi-in" tone="accent" />
        <KpiTile label="Total out" value={formatNaira(d?.totalOutKobo ?? 0)} testid="cf-kpi-out" tone="red" />
        <KpiTile
          label="Net flow"
          value={formatNaira(d?.netKobo ?? 0)}
          testid="cf-kpi-net"
          tone={(d?.netKobo ?? 0) < 0 ? "red" : undefined}
        />
        <KpiTile label="Ledger entries" value={String((d?.kinds ?? []).reduce((s, k) => s + (k.inKobo || k.outKobo ? 1 : 0), 0))} testid="cf-kpi-kinds" />
      </div>
      <div className="mt-4 flex justify-end">
        <ActionBar
          base="cf"
          onPrint={() =>
            printTableReport({
              title: "Cash flow",
              subtitle: `${filterSuffix(filters, staffList)} · generated ${new Date().toLocaleString("en-NG")}`,
              kpis: [
                { label: "Total in", value: formatNaira(d?.totalInKobo ?? 0) },
                { label: "Total out", value: formatNaira(d?.totalOutKobo ?? 0) },
                { label: "Net", value: formatNaira(d?.netKobo ?? 0) },
              ],
              columns: [
                { label: "Account" },
                { label: "In", align: "right" },
                { label: "Out", align: "right" },
                { label: "Net", align: "right" },
              ],
              rows: (d?.accounts ?? []).map((a) => [a.name, formatNaira(a.inKobo), formatNaira(a.outKobo), formatNaira(a.netKobo)]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `cash-flow_${filters.range.from}_${filters.range.to}.csv`,
              ["Account", "In", "Out", "Net"],
              (d?.accounts ?? []).map((a) => [a.name, a.inKobo / 100, a.outKobo / 100, a.netKobo / 100]),
            )
          }
          csvDisabled={(d?.accounts ?? []).length === 0}
        />
      </div>
      {(d?.accounts ?? []).length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No ledger activity in this period.</p>
      ) : (
        <div className="mt-4 grid gap-6 lg:grid-cols-2">
          <div className="divide-y divide-royal-line border border-royal-line" data-testid="cf-accounts">
            <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 px-5 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim">
              <span>Account</span>
              <span className="text-right">In</span>
              <span className="text-right">Out</span>
              <span className="text-right">Net</span>
            </div>
            {(d?.accounts ?? []).map((a) => (
              <div key={a.code} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-3 px-5 py-2.5" data-testid={`cf-account-${a.code}`}>
                <p className="truncate text-sm font-semibold text-royal-cream">{a.name}</p>
                <p className="text-right text-xs text-royal-accent">{formatNaira(a.inKobo)}</p>
                <p className="text-right text-xs text-red-300">{formatNaira(a.outKobo)}</p>
                <p className="text-right text-sm font-semibold text-royal-cream">{formatNaira(a.netKobo)}</p>
              </div>
            ))}
          </div>
          <BarList
            testid="cf-kinds"
            empty="No ledger activity."
            rows={(d?.kinds ?? []).map((k) => ({
              label: KIND_LABEL[k.kind] ?? k.kind,
              value: `+${formatNaira(k.inKobo)} / −${formatNaira(k.outKobo)}`,
              pct: Math.max(k.inKobo, k.outKobo) / maxNet,
            }))}
          />
        </div>
      )}
    </Section>
  );
}

/* ─── Payroll summary ─── */
function payrollPeriodLabel(period: string) {
  return new Date(`${period}-02T00:00:00`).toLocaleDateString("en-NG", { month: "long", year: "numeric" });
}

function PayrollPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const q = trpc.reports.payrollSummary.useQuery(filters.range);
  const d = q.data;
  const runs = d?.runs ?? [];
  return (
    <Section icon={<Users className="h-4 w-4" strokeWidth={2} />} title="Payroll paid">
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile label="Paid runs" value={String(d?.runCount ?? 0)} testid="payroll-kpi-runs" />
        <KpiTile label="Staff paid" value={String(d?.staffPaid ?? 0)} testid="payroll-kpi-staff" />
        <KpiTile label="Total paid" value={formatNaira(d?.totalKobo ?? 0)} testid="payroll-kpi-total" tone="red" />
        <KpiTile label="Period" value={`${filters.range.from} → ${filters.range.to}`} testid="payroll-kpi-period" />
      </div>
      <div className="mt-4 flex justify-end">
        <ActionBar
          base="payroll"
          onPrint={() =>
            printTableReport({
              title: "Payroll paid",
              subtitle: `${filterSuffix(filters, staffList)} · generated ${new Date().toLocaleString("en-NG")}`,
              kpis: [
                { label: "Runs", value: String(d?.runCount ?? 0) },
                { label: "Staff paid", value: String(d?.staffPaid ?? 0) },
                { label: "Total", value: formatNaira(d?.totalKobo ?? 0) },
              ],
              columns: [
                { label: "Period" },
                { label: "Staff", align: "right" },
                { label: "Base", align: "right" },
                { label: "Bonus", align: "right" },
                { label: "Deduction", align: "right" },
                { label: "Net paid", align: "right" },
                { label: "Account" },
                { label: "Paid at" },
              ],
              rows: runs.map((r) => [
                payrollPeriodLabel(r.period),
                String(r.staffCount),
                formatNaira(r.baseKobo),
                formatNaira(r.bonusKobo),
                formatNaira(r.deductionKobo),
                formatNaira(r.totalKobo),
                r.accountName ?? "—",
                r.paidAt ? new Date(r.paidAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—",
              ]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `payroll_${filters.range.from}_${filters.range.to}.csv`,
              ["Period", "Staff", "Base", "Bonus", "Deduction", "Net paid", "Account", "Paid at"],
              runs.map((r) => [
                r.period,
                r.staffCount,
                r.baseKobo / 100,
                r.bonusKobo / 100,
                r.deductionKobo / 100,
                r.totalKobo / 100,
                r.accountName ?? "",
                r.paidAt ?? "",
              ]),
            )
          }
          csvDisabled={runs.length === 0}
        />
      </div>
      {runs.length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No payroll runs paid in this period.</p>
      ) : (
        <div className="mt-4 divide-y divide-royal-line border border-royal-line" data-testid="payroll-table">
          {runs.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-4 px-5 py-3" data-testid={`payroll-row-${r.id}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-royal-cream">{payrollPeriodLabel(r.period)}</p>
                <p className="text-[11px] text-royal-dim">
                  {r.staffCount} staff · paid {r.paidAt ? new Date(r.paidAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" }) : "—"}
                  {r.accountName ? ` · from ${r.accountName}` : ""}
                </p>
              </div>
              <p className="text-xs text-royal-dim">
                base {formatNaira(r.baseKobo)}
                {r.bonusKobo > 0 ? ` + ${formatNaira(r.bonusKobo)}` : ""}
                {r.deductionKobo > 0 ? ` − ${formatNaira(r.deductionKobo)}` : ""}
              </p>
              <p className="text-sm font-bold text-royal-accent">{formatNaira(r.totalKobo)}</p>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/* ─── Customer debtors ─── */
function DebtorsPanel() {
  const [search, setSearch] = useState("");
  const q = trpc.reports.customerDebtors.useQuery();
  const debtors = (q.data?.debtors ?? []).filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.phone ?? "").includes(search),
  );
  return (
    <Section icon={<Users className="h-4 w-4" strokeWidth={2} />} title="Customer debtors">
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <KpiTile label="Debtors" value={String(q.data?.count ?? 0)} testid="debtors-kpi-count" />
        <KpiTile label="Outstanding credit" value={formatNaira(q.data?.totalKobo ?? 0)} testid="debtors-kpi-total" tone="red" />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or phone…"
          className={inputCls}
          data-testid="debtors-search"
        />
        <ActionBar
          base="debtors"
          onPrint={() =>
            printTableReport({
              title: "Customer debtors",
              subtitle: `generated ${new Date().toLocaleString("en-NG")}`,
              kpis: [{ label: "Outstanding", value: formatNaira(q.data?.totalKobo ?? 0) }],
              columns: [{ label: "Customer" }, { label: "Phone" }, { label: "Balance", align: "right" }],
              rows: debtors.map((c) => [c.name, c.phone ?? "—", formatNaira(c.creditBalanceKobo)]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `customer-debtors_${isoDay(new Date())}.csv`,
              ["Customer", "Phone", "Outstanding balance"],
              debtors.map((c) => [c.name, c.phone ?? "", c.creditBalanceKobo / 100]),
            )
          }
          csvDisabled={debtors.length === 0}
        />
      </div>
      {debtors.length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No outstanding customer credit — everyone is settled.</p>
      ) : (
        <div className="mt-4 divide-y divide-royal-line border border-royal-line" data-testid="debtors-table">
          {debtors.map((c) => (
            <div key={c.id} className="flex items-center gap-4 px-5 py-2.5" data-testid={`debtor-${c.id}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-royal-cream">{c.name}</p>
                <p className="text-[11px] text-royal-dim">{c.phone ?? "no phone"}</p>
              </div>
              <p className="text-sm font-bold text-red-300">{formatNaira(c.creditBalanceKobo)}</p>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/* ─── Partner settlements ─── */
/**
 * Own delivery (Phase 6) — web/WhatsApp orders carried by our own riders.
 * Operational pipeline (zones, statuses, riders) comes from the orders
 * table; "recognised fees" is the delivery-fee revenue already settled in
 * completed sales, so it reconciles with the daily sales reports.
 */
function DeliveryPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const q = trpc.reports.deliverySummary.useQuery(filters.range);
  const d = q.data;
  const zones = d?.zones ?? [];
  const riders = d?.riders ?? [];
  const byStatus = d?.byStatus ?? [];
  const maxStatus = Math.max(1, ...byStatus.map((s) => s.count));

  return (
    <Section icon={<Bike className="h-4 w-4" strokeWidth={2} />} title="Own delivery">
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiTile label="Delivery orders" value={String(d?.orderCount ?? 0)} testid="delivery-kpi-orders" />
        <KpiTile label="Delivered" value={String(d?.deliveredCount ?? 0)} testid="delivery-kpi-delivered" />
        <KpiTile label="Cancelled" value={String(d?.cancelledCount ?? 0)} testid="delivery-kpi-cancelled" tone="red" />
        <KpiTile label="Fees booked" value={formatNaira(d?.feesKobo ?? 0)} testid="delivery-kpi-fees" tone="accent" />
        <KpiTile label="Fee revenue (paid)" value={formatNaira(d?.recognisedFeesKobo ?? 0)} testid="delivery-kpi-recognised" tone="accent" />
      </div>
      <p className="mt-2 text-[11px] text-royal-dim">
        "Fees booked" is charged on orders; "fee revenue (paid)" only counts settled sales — unpaid tickets haven't brought the fee in yet.
      </p>

      <div className="mt-4 flex justify-end">
        <ActionBar
          base="delivery"
          onPrint={() =>
            printTableReport({
              title: "Own delivery",
              subtitle: `${filterSuffix(filters, staffList)} · generated ${new Date().toLocaleString("en-NG")}`,
              columns: [
                { label: "Zone" },
                { label: "Orders", align: "right" },
                { label: "Delivered", align: "right" },
                { label: "Fees", align: "right" },
              ],
              rows: zones.map((z) => [
                z.zoneName,
                String(z.orderCount),
                String(z.deliveredCount),
                formatNaira(z.feesKobo),
              ]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `own-delivery_${filters.range.from}_${filters.range.to}.csv`,
              ["Zone", "Orders", "Delivered", "Fees (₦)"],
              zones.map((z) => [z.zoneName, z.orderCount, z.deliveredCount, z.feesKobo / 100]),
            )
          }
          csvDisabled={zones.length === 0}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* Zones */}
        <div className="border border-royal-line p-4" data-testid="delivery-zones">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim">By zone</p>
          {zones.length === 0 ? (
            <p className="mt-4 text-sm text-royal-dim">No own-delivery orders in this period.</p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="border-b border-royal-line text-left text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim">
                  <th className="py-2">Zone</th>
                  <th className="py-2 text-right">Orders</th>
                  <th className="py-2 text-right">Delivered</th>
                  <th className="py-2 text-right">Fees</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-royal-line">
                {zones.map((z) => (
                  <tr key={z.zoneName} data-testid={`delivery-zone-${z.zoneName}`}>
                    <td className="py-2 text-sm font-semibold text-royal-cream">{z.zoneName}</td>
                    <td className="py-2 text-right text-xs text-royal-dim">{z.orderCount}</td>
                    <td className="py-2 text-right text-xs text-royal-dim">{z.deliveredCount}</td>
                    <td className="py-2 text-right text-xs text-royal-accent">{formatNaira(z.feesKobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Status pipeline */}
        <div className="border border-royal-line p-4" data-testid="delivery-status">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim">Pipeline</p>
          <BarList
            testid="delivery-status-bars"
            empty="No own-delivery orders in this period."
            rows={byStatus.map((s) => ({
              label: ORDER_STATUS_LABEL[s.status as OrderStatus] ?? s.status,
              value: String(s.count),
              pct: s.count / maxStatus,
            }))}
          />
        </div>

        {/* Riders */}
        <div className="border border-royal-line p-4" data-testid="delivery-riders">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim">By rider</p>
          {riders.length === 0 ? (
            <p className="mt-4 text-sm text-royal-dim">No rider assignments in this period.</p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="border-b border-royal-line text-left text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim">
                  <th className="py-2">Rider</th>
                  <th className="py-2 text-right">Trips</th>
                  <th className="py-2 text-right">Delivered</th>
                  <th className="py-2 text-right">Fees</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-royal-line">
                {riders.map((r) => (
                  <tr key={r.riderId ?? "none"} data-testid={`delivery-rider-${r.riderId ?? "none"}`}>
                    <td className="py-2 text-sm font-semibold text-royal-cream">{r.riderName}</td>
                    <td className="py-2 text-right text-xs text-royal-dim">{r.orderCount}</td>
                    <td className="py-2 text-right text-xs text-royal-dim">{r.deliveredCount}</td>
                    <td className="py-2 text-right text-xs text-royal-accent">{formatNaira(r.feesKobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      {q.error && <p className="mt-3 text-sm text-red-400">{q.error.message}</p>}
    </Section>
  );
}

function SettlementsPanel({ filters, staffList }: { filters: Filters; staffList?: { id: number; name: string; staffCode: string }[] }) {
  const q = trpc.reports.partnerSettlements.useQuery(filters.range);
  const partners = q.data?.partners ?? [];
  const t = q.data?.totals;
  return (
    <Section icon={<CreditCard className="h-4 w-4" strokeWidth={2} />} title="Partner settlements">
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile label="Invoices" value={String(t?.invoices ?? 0)} testid="settle-kpi-invoices" />
        <KpiTile label="Gross orders" value={formatNaira(t?.grossKobo ?? 0)} testid="settle-kpi-gross" tone="accent" />
        <KpiTile label="Partner commission" value={formatNaira(t?.commissionKobo ?? 0)} testid="settle-kpi-commission" tone="red" />
        <KpiTile label="Outstanding (open)" value={formatNaira(t?.outstandingKobo ?? 0)} testid="settle-kpi-outstanding" />
      </div>
      <div className="mt-4 flex justify-end">
        <ActionBar
          base="settle"
          onPrint={() =>
            printTableReport({
              title: "Partner settlements",
              subtitle: `${filterSuffix(filters, staffList)} · generated ${new Date().toLocaleString("en-NG")}`,
              columns: [
                { label: "Partner" },
                { label: "Invoices", align: "right" },
                { label: "Gross", align: "right" },
                { label: "Commission", align: "right" },
                { label: "Net due", align: "right" },
                { label: "Open", align: "right" },
                { label: "Paid", align: "right" },
              ],
              rows: partners.map((p) => [
                p.partnerName,
                String(p.invoices),
                formatNaira(p.grossKobo),
                formatNaira(p.commissionKobo),
                formatNaira(p.netKobo),
                `${p.openCount} (${formatNaira(p.outstandingKobo)})`,
                String(p.paidCount),
              ]),
            })
          }
          onCsv={() =>
            downloadCsv(
              `partner-settlements_${filters.range.from}_${filters.range.to}.csv`,
              ["Partner", "Invoices", "Orders", "Gross", "Commission", "Net due", "Open invoices", "Outstanding", "Paid", "Cancelled"],
              partners.map((p) => [
                p.partnerName,
                p.invoices,
                p.orderCount,
                p.grossKobo / 100,
                p.commissionKobo / 100,
                p.netKobo / 100,
                p.openCount,
                p.outstandingKobo / 100,
                p.paidCount,
                p.cancelledCount,
              ]),
            )
          }
          csvDisabled={partners.length === 0}
        />
      </div>
      {partners.length === 0 ? (
        <p className="mt-4 text-sm text-royal-dim">No settlement invoices in this period.</p>
      ) : (
        <div className="royal-scroll mt-4 overflow-x-auto border border-royal-line" data-testid="settle-table">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-royal-line text-left text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim">
                <th className="px-4 py-2">Partner</th>
                <th className="px-4 py-2 text-right">Invoices</th>
                <th className="px-4 py-2 text-right">Gross</th>
                <th className="px-4 py-2 text-right">Commission</th>
                <th className="px-4 py-2 text-right">Net due</th>
                <th className="px-4 py-2 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-royal-line">
              {partners.map((p) => (
                <tr key={p.partnerName} data-testid={`settle-partner-${p.partnerName}`}>
                  <td className="px-4 py-2 text-sm font-semibold text-royal-cream">{p.partnerName}</td>
                  <td className="px-4 py-2 text-right text-xs text-royal-dim">{p.invoices}</td>
                  <td className="px-4 py-2 text-right text-xs text-royal-cream">{formatNaira(p.grossKobo)}</td>
                  <td className="px-4 py-2 text-right text-xs text-red-300">{formatNaira(p.commissionKobo)}</td>
                  <td className="px-4 py-2 text-right text-sm font-semibold text-royal-accent">{formatNaira(p.netKobo)}</td>
                  <td className="px-4 py-2 text-right text-xs text-amber-300">
                    {p.openCount} ({formatNaira(p.outstandingKobo)})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

/* ─── Main page ─── */
export default function ReportsPage() {
  const [rangeKey, setRangeKey] = useState<RangeKey>("week");
  const [customFrom, setCustomFrom] = useState(isoDay(new Date()));
  const [customTo, setCustomTo] = useState(isoDay(new Date()));
  const [report, setReport] = useState<ReportKey>("overview");
  const [staffId, setStaffId] = useState<number | null>(null);
  const [method, setMethod] = useState<Method | null>(null);
  const [channel, setChannel] = useState<OrderSource | null>(null);

  const range = useMemo(
    () => rangeFor(rangeKey, customFrom, customTo),
    [rangeKey, customFrom, customTo],
  );
  const filters: Filters = useMemo(() => ({ range, staffId, method, channel }), [range, staffId, method, channel]);

  const staffListQ = trpc.reports.staffList.useQuery();
  const staffList = staffListQ.data?.staff;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-royal-accent">
            Reports center
          </p>
          <p className="mt-2 max-w-lg text-sm leading-6 text-royal-dim">
            Pick a report, set the period and filters — every report prints and
            exports to CSV.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRangeKey(r.key)}
              className={`rounded-full border px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] transition-colors ${
                rangeKey === r.key
                  ? "border-royal-accent bg-royal-accent text-royal-bg"
                  : "border-royal-line text-royal-dim hover:text-royal-cream"
              }`}
              data-testid={`range-${r.key}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {rangeKey === "custom" && (
        <div className="flex flex-wrap items-center gap-6 border border-royal-line bg-royal-panel px-6 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim">From</p>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className={inputCls}
              data-testid="custom-from"
            />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim">To</p>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className={inputCls}
              data-testid="custom-to"
            />
          </div>
          <p className="text-xs text-royal-dim">
            {range.from} → {range.to}
          </p>
        </div>
      )}

      {/* Report picker */}
      <div className="royal-scroll flex flex-wrap gap-2" data-testid="report-picker">
        {REPORTS.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setReport(r.key)}
            className={`border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] transition-colors ${
              report === r.key
                ? "border-royal-accent bg-royal-accent text-royal-bg"
                : "border-royal-line text-royal-dim hover:text-royal-cream"
            }`}
            data-testid={`report-${r.key}`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Shared filters */}
      <div className="flex flex-wrap items-center gap-6 border border-royal-line bg-royal-panel px-6 py-4" data-testid="filter-bar">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim">Staff</p>
          <select
            value={staffId == null ? "" : String(staffId)}
            onChange={(e) => setStaffId(e.target.value === "" ? null : Number(e.target.value))}
            className={selectCls}
            data-testid="staff-filter"
          >
            <option value="">All staff</option>
            {(staffList ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.staffCode})
              </option>
            ))}
          </select>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim">Payment method</p>
          <select
            value={method ?? ""}
            onChange={(e) => setMethod(e.target.value === "" ? null : (e.target.value as Method))}
            className={selectCls}
            data-testid="method-filter"
          >
            <option value="">All methods</option>
            {(Object.keys(METHOD_LABEL) as Method[]).map((m) => (
              <option key={m} value={m}>
                {METHOD_LABEL[m]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-royal-dim">Channel</p>
          <select
            value={channel ?? ""}
            onChange={(e) => setChannel(e.target.value === "" ? null : (e.target.value as OrderSource))}
            className={selectCls}
            data-testid="channel-filter"
          >
            <option value="">All channels</option>
            {ORDER_SOURCES.map((c) => (
              <option key={c} value={c}>
                {ORDER_SOURCE_LABEL[c]}
              </option>
            ))}
          </select>
        </div>
        {(staffId != null || method != null || channel != null) && (
          <button
            type="button"
            onClick={() => {
              setStaffId(null);
              setMethod(null);
              setChannel(null);
            }}
            className="mt-3 border border-royal-line px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-royal-dim transition-colors hover:text-royal-cream"
            data-testid="filters-clear"
          >
            Clear filters
          </button>
        )}
        <p className="mt-3 text-[11px] text-royal-dim">Filters apply to all sales-based reports.</p>
      </div>

      {/* Active report panel */}
      <div className="space-y-8">
        {report === "overview" && <OverviewPanel filters={filters} />}
        {report === "daily" && <DailyPanel filters={filters} staffList={staffList} />}
        {report === "items" && <ItemsPanel filters={filters} staffList={staffList} />}
        {report === "categories" && <CategoriesPanel filters={filters} staffList={staffList} />}
        {report === "payments" && <PaymentsPanel filters={filters} staffList={staffList} />}
        {report === "staff" && <StaffPanel filters={filters} staffList={staffList} />}
        {report === "hours" && <HoursSection filters={filters} />}
        {report === "expenses" && <ExpensesPanel filters={filters} staffList={staffList} />}
        {report === "pnl" && <PnlPanel filters={filters} />}
        {report === "cogs" && <CogsPanel filters={filters} staffList={staffList} />}
        {report === "stockmovements" && <StockMovementsPanel filters={filters} staffList={staffList} />}
        {report === "valuation" && <ValuationPanel />}
        {report === "cashflow" && <CashFlowPanel filters={filters} staffList={staffList} />}
        {report === "payroll" && <PayrollPanel filters={filters} staffList={staffList} />}
        {report === "debtors" && <DebtorsPanel />}
        {report === "settlements" && <SettlementsPanel filters={filters} staffList={staffList} />}
        {report === "delivery" && <DeliveryPanel filters={filters} staffList={staffList} />}
      </div>

      <p className="flex items-center gap-2 text-[11px] text-royal-dim">
        <CalendarDays className="h-3.5 w-3.5" strokeWidth={2} />
        Figures cover completed, non-returned sales between {range.from} and {range.to} inclusive. Profit &amp; loss
        also reflects kitchen usage costs, waste, approved expenses and payroll paid in the period.
      </p>
    </div>
  );
}
