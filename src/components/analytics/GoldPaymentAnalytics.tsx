import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  TrendingUp,
  FileDown,
  FileSpreadsheet,
  Printer,
  Calendar,
  Filter,
  IndianRupee,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  X,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import {
  AnalyticsBucketPoint,
  AnalyticsMetric,
  AnalyticsPeriod,
  computePaymentAnalytics,
} from '../../lib/analytics';
import { formatDate, formatINR, todayISO } from '../../lib/format';
import { generateTabularReportPDF } from '../../lib/pdf';
import { generateTabularReportWord } from '../../lib/word';
import { PaymentMethod } from '../../types/hbt';
import { Card, StatusBadge } from '../ui/CommonUI';

const GOLD = '#C69A32';
const GOLD_DARK = '#9F781E';
const NAVY = '#102A43';
const TEAL = '#269DA5';

function buildSmoothSvgPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export const GoldPaymentAnalytics: React.FC = () => {
  const { state, language, getProjectFinancials } = useCRM();

  const [period, setPeriod] = useState<AnalyticsPeriod>('month');
  const [metric, setMetric] = useState<AnalyticsMetric>('collections');
  const [chartMode, setChartMode] = useState<'rate_trend' | 'period_bars'>('rate_trend');
  const [anchorDate, setAnchorDate] = useState<string>(() => {
    const latest = [...state.payments].sort((a, b) => b.payment_date.localeCompare(a.payment_date))[0];
    return latest?.payment_date || todayISO();
  });
  const [projectId, setProjectId] = useState<string>('all');
  const [customerId, setCustomerId] = useState<string>('all');
  const [paymentMethod, setPaymentMethod] = useState<'all' | PaymentMethod>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedBucket, setSelectedBucket] = useState<AnalyticsBucketPoint | null>(null);

  const analytics = useMemo(
    () =>
      computePaymentAnalytics({
        filters: {
          period,
          metric,
          anchorDate,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          projectId,
          customerId,
          paymentMethod,
        },
        payments: state.payments,
        expenses: state.expenses,
        projects: state.projects,
        customers: state.customers,
        schedules: state.paymentSchedules,
      }),
    [
      period,
      metric,
      anchorDate,
      dateFrom,
      dateTo,
      projectId,
      customerId,
      paymentMethod,
      state.payments,
      state.expenses,
      state.projects,
      state.customers,
      state.paymentSchedules,
    ]
  );

  // SVG Chart Geometry
  const svgW = 860;
  const svgH = 300;
  const padL = 74;
  const padR = 78;
  const padT = 26;
  const padB = 42;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const plottedValues = analytics.points.map((p) =>
    chartMode === 'rate_trend' ? p.cumulativeValue : p.value
  );
  const maxVal = Math.max(100000, ...plottedValues);
  const niceMax = Math.ceil(maxVal / 100000) * 100000;

  const coords = analytics.points.map((pt, idx) => {
    const val = chartMode === 'rate_trend' ? pt.cumulativeValue : pt.value;
    const x =
      analytics.points.length <= 1
        ? padL + plotW / 2
        : padL + (idx / (analytics.points.length - 1)) * plotW;
    const y = padT + plotH - (val / niceMax) * plotH;
    return { x, y, val };
  });

  const linePath = buildSmoothSvgPath(coords);
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
    val: Math.round(niceMax * frac),
    y: padT + plotH - frac * plotH,
  }));

  const refHighVal = chartMode === 'rate_trend' ? analytics.periodTotal : analytics.periodHigh;
  const refAvgVal =
    chartMode === 'rate_trend'
      ? Math.round(
          plottedValues.reduce((s, v) => s + v, 0) / Math.max(1, plottedValues.length)
        )
      : analytics.averagePerActiveBucket;
  const refHighY = padT + plotH - (refHighVal / niceMax) * plotH;
  const refAvgY = padT + plotH - (refAvgVal / niceMax) * plotH;

  const latestActiveIdx = (() => {
    for (let i = analytics.points.length - 1; i >= 0; i--) {
      if (analytics.points[i].value > 0) return i;
    }
    return analytics.points.length - 1;
  })();

  const hoveredPoint = hoveredIdx !== null ? analytics.points[hoveredIdx] : null;
  const hoveredCoord = hoveredIdx !== null ? coords[hoveredIdx] : null;

  const handleExportPDF = () => {
    generateTabularReportPDF({
      title: `Payment Rate Analytics (${metric.toUpperCase()} — ${period.toUpperCase()})`,
      subtitle: `${analytics.periodRangeLabel} | Period Total: ${formatINR(analytics.periodTotal)}`,
      columns: ['Period Bucket', 'Date Range', 'Entries', 'Slot Amount', 'Cumulative Trend'],
      rows: analytics.points.map((pt) => [
        pt.label,
        pt.dateLabel,
        pt.count,
        formatINR(pt.value),
        formatINR(pt.cumulativeValue),
      ]),
      filename: `HBT-Gold-Rate-Analytics-${period}-${anchorDate}.pdf`,
    });
  };

  const handleExportWord = () => {
    generateTabularReportWord({
      title: `Payment Rate Analytics (${metric.toUpperCase()} — ${period.toUpperCase()})`,
      subtitle: `${analytics.periodRangeLabel} | Period Total: ${formatINR(analytics.periodTotal)}`,
      columns: ['Period Bucket', 'Date Range', 'Entries', 'Slot Amount', 'Cumulative Trend'],
      rows: analytics.points.map((pt) => [
        pt.label,
        pt.dateLabel,
        pt.count,
        formatINR(pt.value),
        formatINR(pt.cumulativeValue),
      ]),
      filename: `HBT-Gold-Rate-Analytics-${period}-${anchorDate}.docx`,
    });
  };

  const handleExportExcel = () => {
    const ws = XLSX.utils.json_to_sheet(
      analytics.points.map((pt) => ({
        Bucket: pt.label,
        DateRange: pt.dateLabel,
        Transactions: pt.count,
        SlotAmountINR: pt.value,
        CumulativeTrendINR: pt.cumulativeValue,
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PaymentAnalytics');
    XLSX.writeFile(wb, `HBT-Gold-Analytics-${period}-${anchorDate}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* 6 Financial Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="hbt-glass-card rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Total Collections</div>
          <div className="text-xl font-bold text-[#269DA5] mt-1">{formatINR(analytics.totalCollections)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Verified receipts only</div>
        </div>
        <div className="hbt-glass-card rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Total Expenses</div>
          <div className="text-xl font-bold text-[#102A43] mt-1">{formatINR(analytics.totalExpenses)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Approved site spend</div>
        </div>
        <div className="hbt-glass-card rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Outstanding Payments</div>
          <div className="text-xl font-bold text-red-700 mt-1">{formatINR(analytics.totalOutstanding)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Receivable balance</div>
        </div>
        <div className="hbt-glass-card rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Average Collection</div>
          <div className="text-xl font-bold text-[#102A43] mt-1">
            {formatINR(analytics.averagePerActiveBucket)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Per active {period} slot</div>
        </div>
        <div className="hbt-glass-card rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Highest Period</div>
          <div className="text-xl font-bold text-[#9F781E] mt-1">
            {analytics.highestBucket ? formatINR(analytics.highestBucket.value) : '₹0'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
            {analytics.highestBucket ? analytics.highestBucket.shortLabel || analytics.highestBucket.label : 'No activity'}
          </div>
        </div>
        <div className="hbt-glass-card rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">vs Previous {period}</div>
          <div className="flex items-center gap-1 text-xl font-bold text-[#102A43] mt-1">
            {analytics.percentChange === null ? (
              <span className="text-sm text-slate-500">Baseline</span>
            ) : analytics.percentChange >= 0 ? (
              <span className="text-[#269DA5] inline-flex items-center gap-0.5">
                <ArrowUpRight className="w-5 h-5" />+{analytics.percentChange}%
              </span>
            ) : (
              <span className="text-red-700 inline-flex items-center gap-0.5">
                <ArrowDownRight className="w-5 h-5" />
                {analytics.percentChange}%
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Prev: {formatINR(analytics.previousPeriodTotal)}
          </div>
        </div>
      </div>

      {/* Main Gold Analytics Chart Card */}
      <Card
        title="Payment Collection Analytics"
        subtitle={`${analytics.periodRangeLabel} • Live verified HBT ONE ledger data`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportPDF}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white text-xs font-semibold"
            >
              <FileDown className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={handleExportWord}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#102A43]/30 bg-white hover:bg-[#F0FAFB] text-[#102A43] text-xs font-semibold"
            >
              <FileDown className="w-3.5 h-3.5 text-[#102A43]" />
              Word (.docx)
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#102A43]/30 bg-white hover:bg-[#F0FAFB] text-[#102A43] text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#269DA5]" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#102A43]/30 bg-white hover:bg-[#F0FAFB] text-[#102A43] text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5 text-[#102A43]" />
              Print
            </button>
          </div>
        }
      >
        {/* Period & Metric Switchers */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">Period:</span>
            {(['day', 'week', 'month', 'year'] as AnalyticsPeriod[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPeriod(p);
                  setSelectedBucket(null);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wide border transition-colors ${
                  period === p
                    ? 'bg-[#102A43] text-white border-[#102A43]'
                    : 'hbt-glass-inner text-[#102A43] hover:bg-[#F0FAFB]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">Category:</span>
            {(
              [
                { id: 'collections', label: 'Customer Collections' },
                { id: 'expenses', label: 'Project Expenses' },
                { id: 'outstanding', label: 'Scheduled / Outstanding' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMetric(m.id);
                  setSelectedBucket(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  metric === m.id
                    ? 'bg-[#269DA5] text-white border-[#269DA5]'
                    : 'bg-[#F5F7F9] text-[#102A43] border-slate-200 hover:bg-[#E6F6F7]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 py-4 border-b border-slate-100">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-[#269DA5]" />
              Focus Date
            </label>
            <input
              type="date"
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value || todayISO())}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-[#102A43]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Project / Site</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Projects</option>
              {state.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.project_code} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Customer</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Customers</option>
              {state.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customer_code} — {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Payment Method</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as 'all' | PaymentMethod)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Methods</option>
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cheque">Cheque</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-[#102A43]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">To Date</label>
            <div className="flex gap-1.5">
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-[#102A43]"
              />
              {(dateFrom || dateTo || projectId !== 'all' || customerId !== 'all' || paymentMethod !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFrom('');
                    setDateTo('');
                    setProjectId('all');
                    setCustomerId('all');
                    setPaymentMethod('all');
                  }}
                  className="px-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  title="Reset filters"
                >
                  <Filter className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Gold Rate Analysis Ticker Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 pb-3">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: GOLD }} />
                {period.toUpperCase()} {metric.toUpperCase()} RATE TREND
              </div>
              <div className="flex items-baseline gap-3 mt-0.5">
                <span className="text-3xl font-bold text-[#102A43]">{formatINR(analytics.periodTotal)}</span>
                {analytics.percentChange !== null && (
                  <span
                    className={`inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      analytics.percentChange >= 0
                        ? 'bg-[#E6F6F7] text-[#146C73] border-[#A7E1E5]'
                        : 'bg-red-50 text-red-700 border-red-200'
                    }`}
                  >
                    {analytics.percentChange >= 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    )}
                    {analytics.percentChange >= 0 ? '+' : ''}
                    {analytics.percentChange}% vs prev {period}
                  </span>
                )}
              </div>
            </div>

            {/* High / Low / Avg Ticker Pills */}
            <div className="flex flex-wrap gap-2 text-xs">
              <div className="px-3 py-1.5 rounded-xl hbt-glass-inner">
                <span className="text-slate-500">Peak: </span>
                <strong className="text-[#9F781E]">{formatINR(analytics.periodHigh)}</strong>
              </div>
              <div className="px-3 py-1.5 rounded-xl hbt-glass-inner">
                <span className="text-slate-500">Low: </span>
                <strong className="text-[#102A43]">{formatINR(analytics.periodLow)}</strong>
              </div>
              <div className="px-3 py-1.5 rounded-xl hbt-glass-inner">
                <span className="text-slate-500">Slot Avg: </span>
                <strong className="text-[#269DA5]">{formatINR(analytics.averagePerActiveBucket)}</strong>
              </div>
            </div>
          </div>

          {/* Chart Style Switcher */}
          <div className="flex items-center gap-1.5 rounded-xl bg-[#F5F7F9] p-1 border border-slate-200 text-xs font-bold">
            <button
              type="button"
              onClick={() => setChartMode('rate_trend')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                chartMode === 'rate_trend'
                  ? 'bg-[#C69A32] text-white shadow-sm'
                  : 'text-[#102A43] hover:bg-white'
              }`}
            >
              Gold Rate Trend
            </button>
            <button
              type="button"
              onClick={() => setChartMode('period_bars')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                chartMode === 'period_bars'
                  ? 'bg-[#102A43] text-white shadow-sm'
                  : 'text-[#102A43] hover:bg-white'
              }`}
            >
              Period Bars
            </button>
          </div>
        </div>

        {/* Interactive Gold Rate Line + Gradient Area SVG Chart */}
        <div className="relative hbt-glass-inner rounded-xl p-2 overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full min-w-[620px] h-76 select-none"
            role="img"
            aria-label="HBT ONE Gold Rate Payment Analytics Chart"
          >
            <defs>
              <linearGradient id="hbtGoldArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={GOLD} stopOpacity="0.38" />
                <stop offset="55%" stopColor="#F5D076" stopOpacity="0.16" />
                <stop offset="100%" stopColor={GOLD} stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id="hbtGoldBar" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={GOLD} stopOpacity="0.65" />
                <stop offset="100%" stopColor={GOLD} stopOpacity="0.15" />
              </linearGradient>
            </defs>

            {/* Horizontal Fine Grey Grid Lines & Y-Axis Rupee Labels */}
            {yTicks.map((tick) => (
              <g key={tick.val}>
                <line
                  x1={padL}
                  y1={tick.y}
                  x2={svgW - padR}
                  y2={tick.y}
                  stroke="#E2E8F0"
                  strokeDasharray={tick.val === 0 ? undefined : '4 4'}
                  strokeWidth="1"
                />
                <text
                  x={padL - 10}
                  y={tick.y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="600"
                  fill="#64748B"
                >
                  {tick.val >= 100000
                    ? `₹${(tick.val / 100000).toFixed(1)}L`
                    : tick.val === 0
                    ? '₹0'
                    : `₹${Math.round(tick.val / 1000)}k`}
                </text>
              </g>
            ))}

            {/* Peak & Average Reference Lines (Gold Rate Style) */}
            {refHighVal > 0 && (
              <g>
                <line
                  x1={padL}
                  y1={refHighY}
                  x2={svgW - padR}
                  y2={refHighY}
                  stroke={GOLD_DARK}
                  strokeDasharray="5 4"
                  strokeWidth="1.1"
                  opacity="0.7"
                />
                <rect x={svgW - padR + 4} y={refHighY - 9} width="70" height="18" rx="6" fill="#FDF6E2" stroke={GOLD} />
                <text x={svgW - padR + 39} y={refHighY + 3.5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={GOLD_DARK}>
                  Peak {refHighVal >= 100000 ? `${(refHighVal / 100000).toFixed(1)}L` : `${Math.round(refHighVal / 1000)}k`}
                </text>
              </g>
            )}

            {refAvgVal > 0 && Math.abs(refAvgY - refHighY) > 20 && (
              <g>
                <line
                  x1={padL}
                  y1={refAvgY}
                  x2={svgW - padR}
                  y2={refAvgY}
                  stroke={TEAL}
                  strokeDasharray="3 4"
                  strokeWidth="1.1"
                  opacity="0.75"
                />
                <rect x={svgW - padR + 4} y={refAvgY - 9} width="70" height="18" rx="6" fill="#E6F6F7" stroke={TEAL} />
                <text x={svgW - padR + 39} y={refAvgY + 3.5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#146C73">
                  Avg {refAvgVal >= 100000 ? `${(refAvgVal / 100000).toFixed(1)}L` : `${Math.round(refAvgVal / 1000)}k`}
                </text>
              </g>
            )}

            {/* Optional Period Bars in Bar+Line Mode */}
            {chartMode === 'period_bars' &&
              analytics.points.map((pt, idx) => {
                const c = coords[idx];
                const barW = Math.max(8, Math.min(34, plotW / Math.max(1, analytics.points.length) - 8));
                const barH = Math.max(0, padT + plotH - c.y);
                return (
                  <rect
                    key={`bar-${pt.key}`}
                    x={c.x - barW / 2}
                    y={c.y}
                    width={barW}
                    height={barH}
                    rx="4"
                    fill="url(#hbtGoldBar)"
                  />
                );
              })}

            {/* Gold Gradient Area Fill */}
            {areaPath && <path d={areaPath} fill="url(#hbtGoldArea)" />}

            {/* Smooth Metallic Gold Line */}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke={GOLD}
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Vertical & Horizontal Hover Crosshair */}
            {hoveredCoord && (
              <g>
                <line
                  x1={hoveredCoord.x}
                  y1={padT}
                  x2={hoveredCoord.x}
                  y2={padT + plotH}
                  stroke={TEAL}
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <line
                  x1={padL}
                  y1={hoveredCoord.y}
                  x2={svgW - padR}
                  y2={hoveredCoord.y}
                  stroke={GOLD_DARK}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.6"
                />
              </g>
            )}

            {/* Gold Data Point Indicators & Halo Ring */}
            {analytics.points.map((pt, idx) => {
              const c = coords[idx];
              const isHovered = hoveredIdx === idx;
              const isSelected = selectedBucket?.key === pt.key;
              const isSpotlight = isHovered || isSelected || (hoveredIdx === null && idx === latestActiveIdx);
              return (
                <g
                  key={pt.key}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setSelectedBucket(pt)}
                >
                  <circle cx={c.x} cy={c.y} r="15" fill="transparent" />
                  {isSpotlight && (
                    <circle cx={c.x} cy={c.y} r="11" fill={GOLD} fillOpacity="0.22" />
                  )}
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isSpotlight ? 6.8 : pt.value > 0 ? 4.8 : 3}
                    fill={pt.value > 0 || chartMode === 'rate_trend' ? GOLD : '#FFFFFF'}
                    stroke={isSpotlight ? NAVY : GOLD_DARK}
                    strokeWidth={isSpotlight ? 2.4 : 1.8}
                  />
                  {pt.shortLabel && (
                    <text
                      x={c.x}
                      y={svgH - 12}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isSpotlight ? '700' : '600'}
                      fill={isSpotlight ? NAVY : '#475569'}
                    >
                      {pt.shortLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Interactive Frosted Glass Hover Tooltip */}
          {hoveredPoint && hoveredCoord && (
            <div
              className="pointer-events-none absolute top-3 left-20 bg-[#102A43]/90 backdrop-blur-md text-white rounded-xl shadow-xl px-4 py-3 text-xs max-w-xs border border-[#C69A32]/50"
            >
              <div className="font-bold text-[#E6F6F7]">{hoveredPoint.label}</div>
              <div className="text-lg font-bold text-[#F5D076] mt-0.5">
                {formatINR(chartMode === 'rate_trend' ? hoveredPoint.cumulativeValue : hoveredPoint.value)}
              </div>
              <div className="text-slate-300 mt-0.5">
                Slot: <strong className="text-white">{formatINR(hoveredPoint.value)}</strong> •{' '}
                {hoveredPoint.count} {hoveredPoint.count === 1 ? 'entry' : 'entries'}
              </div>
              {hoveredPoint.transactions.slice(0, 2).map((tx) => (
                <div key={tx.id} className="mt-1.5 pt-1.5 border-t border-white/15 text-[11px]">
                  <div className="font-semibold text-white">
                    {tx.customerName} — {formatINR(tx.amount)}
                  </div>
                  <div className="text-slate-300">
                    {tx.projectName} • {tx.method} {tx.time ? `• ${tx.time}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Click-to-Inspect Filtered Transaction Details Drawer */}
        {selectedBucket && (
          <div className="mt-4 p-4 rounded-xl hbt-glass-teal space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-[#102A43]">
                  Transactions for {selectedBucket.label} ({formatINR(selectedBucket.value)})
                </h4>
                <p className="text-xs text-slate-500">{selectedBucket.dateLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBucket(null)}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-[#102A43]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {selectedBucket.transactions.length === 0 ? (
              <div className="text-xs text-slate-500">No verified entries recorded in this period bucket.</div>
            ) : (
              <div className="overflow-x-auto hbt-glass-inner rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#102A43] text-white">
                    <tr>
                      <th className="px-3 py-2">Ref / Receipt</th>
                      <th className="px-3 py-2">Date & Time</th>
                      <th className="px-3 py-2">Customer / Party</th>
                      <th className="px-3 py-2">Project</th>
                      <th className="px-3 py-2">Method</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedBucket.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="px-3 py-2 font-mono font-bold text-[#102A43]">{tx.code}</td>
                        <td className="px-3 py-2">
                          {formatDate(tx.date)} {tx.time ? `• ${tx.time}` : ''}
                        </td>
                        <td className="px-3 py-2 font-semibold">{tx.customerName}</td>
                        <td className="px-3 py-2">{tx.projectName}</td>
                        <td className="px-3 py-2">{tx.method}</td>
                        <td className="px-3 py-2 text-right font-bold text-[#269DA5]">{formatINR(tx.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Estimation & Forecasting + Project-Wise Payment Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Forecasting Card */}
        <div className="lg:col-span-5">
          <Card
            title="Estimated Upcoming Collections"
            subtitle="Scheduled milestones (clearly separated from verified received payments)"
          >
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl hbt-glass-inner border border-slate-200">
                  <div className="text-xs font-semibold text-slate-500">Expected This Week</div>
                  <div className="text-lg font-bold text-[#102A43] mt-1">{formatINR(analytics.expectedWeekly)}</div>
                </div>
                <div className="p-3.5 rounded-xl hbt-glass-inner border border-slate-200">
                  <div className="text-xs font-semibold text-slate-500">Expected Next 30 Days</div>
                  <div className="text-lg font-bold text-[#269DA5] mt-1">{formatINR(analytics.expectedMonthly)}</div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1.5">
                  <span className="text-[#102A43]">Actual Verified vs Planned Pool</span>
                  <span className="text-[#269DA5]">{analytics.actualVsEstimatedPercent}% Collected</span>
                </div>
                <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, analytics.actualVsEstimatedPercent)}%`,
                      backgroundColor: GOLD,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto">
                {analytics.upcomingSchedules.length === 0 ? (
                  <div className="text-xs text-slate-500 py-2">No unpaid payment milestones scheduled.</div>
                ) : (
                  analytics.upcomingSchedules.map((sch) => (
                    <div
                      key={sch.id}
                      className="p-3 rounded-xl hbt-glass-inner bg-white flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#102A43] truncate">{sch.milestone_name}</div>
                        <div className="text-slate-500 truncate">
                          {sch.customerName} • {sch.projectName}
                        </div>
                        <div className="text-slate-500 inline-flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          Due {formatDate(sch.due_date)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-[#102A43]">
                          {formatINR(Math.max(0, sch.due_amount - sch.paid_amount))}
                        </div>
                        <StatusBadge status={sch.status} language={language} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Project-Wise Payment Performance */}
        <div className="lg:col-span-7">
          <Card title="Project-Wise Payment Performance" subtitle="Verified receipts vs contract value & expenses">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#102A43] text-white">
                  <tr>
                    <th className="px-3 py-2.5">Project</th>
                    <th className="px-3 py-2.5 text-right">Contract</th>
                    <th className="px-3 py-2.5 text-right">Collected</th>
                    <th className="px-3 py-2.5 text-right">Expenses</th>
                    <th className="px-3 py-2.5 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.projects.map((p) => {
                    const fin = getProjectFinancials(p.id);
                    const pct =
                      fin.contractValue > 0 ? Math.round((fin.totalPaid / fin.contractValue) * 100) : 0;
                    return (
                      <tr key={p.id} className="hover:bg-[#F5F7F9]">
                        <td className="px-3 py-3">
                          <div className="font-bold text-[#102A43]">{p.name}</div>
                          <div className="text-xs text-slate-500">
                            {p.project_code} • {pct}% collected
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-medium">{formatINR(fin.contractValue)}</td>
                        <td className="px-3 py-3 text-right font-bold text-[#269DA5]">
                          {formatINR(fin.totalPaid)}
                        </td>
                        <td className="px-3 py-3 text-right text-slate-700">{formatINR(fin.totalExpenses)}</td>
                        <td className="px-3 py-3 text-right font-bold text-[#102A43]">
                          {formatINR(fin.outstandingBalance)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
