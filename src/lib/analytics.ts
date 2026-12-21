import {
  Customer,
  Expense,
  Payment,
  PaymentMethod,
  PaymentSchedule,
  Project,
} from '../types/hbt';

export type AnalyticsPeriod = 'day' | 'week' | 'month' | 'year';
export type AnalyticsMetric = 'collections' | 'expenses' | 'outstanding';

export interface AnalyticsFilters {
  period: AnalyticsPeriod;
  metric: AnalyticsMetric;
  anchorDate: string; // YYYY-MM-DD
  dateFrom?: string;
  dateTo?: string;
  projectId: string; // 'all' or project id
  customerId: string; // 'all' or customer id
  paymentMethod: 'all' | PaymentMethod;
}

export interface AnalyticsBucketPoint {
  key: string;
  label: string;
  shortLabel: string;
  dateLabel: string;
  value: number;
  cumulativeValue: number;
  count: number;
  transactions: Array<{
    id: string;
    code: string;
    date: string;
    day: string;
    time: string;
    amount: number;
    customerName: string;
    projectName: string;
    method: string;
    type: 'collection' | 'expense' | 'schedule';
  }>;
}

export interface AnalyticsResult {
  points: AnalyticsBucketPoint[];
  periodTotal: number;
  previousPeriodTotal: number;
  percentChange: number | null;
  totalCollections: number;
  totalExpenses: number;
  totalOutstanding: number;
  averagePerActiveBucket: number;
  periodHigh: number;
  periodLow: number;
  highestBucket: AnalyticsBucketPoint | null;
  // Forecasting / Estimation
  expectedWeekly: number;
  expectedMonthly: number;
  upcomingSchedules: Array<
    PaymentSchedule & { customerName: string; projectName: string }
  >;
  actualVsEstimatedPercent: number;
  periodRangeLabel: string;
}

function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function monthNamesShort(idx: number): string {
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][idx] || '';
}

function formatHourLabel(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

export function computePaymentAnalytics(params: {
  filters: AnalyticsFilters;
  payments: Payment[];
  expenses: Expense[];
  projects: Project[];
  customers: Customer[];
  schedules: PaymentSchedule[];
}): AnalyticsResult {
  const { filters, payments, expenses, projects, customers, schedules } = params;

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const customerMap = new Map(customers.map((c) => [c.id, c]));

  // Filter projects/customers scope
  const scopedProjects = projects.filter((p) => {
    if (filters.projectId !== 'all' && p.id !== filters.projectId) return false;
    if (filters.customerId !== 'all' && p.customer_id !== filters.customerId) return false;
    return true;
  });
  const scopedProjectIds = new Set(scopedProjects.map((p) => p.id));

  // Only verified, non-reversed payments count toward actual collections
  const verifiedPayments = payments.filter((pay) => {
    if (pay.status !== 'Approved') return false;
    if (pay.entry_type === 'reversal') return false;
    if (!scopedProjectIds.has(pay.project_id)) return false;
    if (filters.paymentMethod !== 'all' && pay.payment_method !== filters.paymentMethod) return false;
    if (filters.dateFrom && pay.payment_date < filters.dateFrom) return false;
    if (filters.dateTo && pay.payment_date > filters.dateTo) return false;
    return true;
  });

  // Verified / approved expenses
  const verifiedExpenses = expenses.filter((exp) => {
    if (exp.status !== 'Approved' && exp.status !== 'Completed') return false;
    if (!scopedProjectIds.has(exp.project_id)) return false;
    if (filters.paymentMethod !== 'all' && exp.payment_method !== filters.paymentMethod) return false;
    if (filters.dateFrom && exp.expense_date < filters.dateFrom) return false;
    if (filters.dateTo && exp.expense_date > filters.dateTo) return false;
    return true;
  });

  // Independent overall totals for scoped filters
  const totalCollections = verifiedPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalExpenses = verifiedExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);

  // Outstanding per scoped projects (based on all verified net payments for those projects)
  const totalContract = scopedProjects.reduce((s, p) => s + Number(p.contract_value || 0), 0);
  const allVerifiedPaidForScoped = payments
    .filter((p) => scopedProjectIds.has(p.project_id) && p.status === 'Approved' && p.entry_type !== 'reversal')
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalOutstanding = Math.max(0, totalContract - allVerifiedPaidForScoped);

  // Build buckets for the selected period & anchorDate
  const anchor = parseISODate(filters.anchorDate);
  let buckets: AnalyticsBucketPoint[] = [];
  let prevStart = '';
  let prevEnd = '';
  let currStart = '';
  let currEnd = '';
  let periodRangeLabel = '';

  if (filters.period === 'day') {
    const dayIso = toISODate(anchor);
    currStart = dayIso;
    currEnd = dayIso;
    const prev = new Date(anchor);
    prev.setDate(prev.getDate() - 1);
    prevStart = toISODate(prev);
    prevEnd = prevStart;
    periodRangeLabel = `Day View — ${dayIso}`;

    // 24 hourly buckets (00:00 .. 23:00)
    buckets = Array.from({ length: 24 }, (_, hr) => ({
      key: String(hr).padStart(2, '0'),
      label: `${formatHourLabel(hr)} (${String(hr).padStart(2, '0')}:00)`,
      shortLabel: hr % 3 === 0 ? formatHourLabel(hr) : '',
      dateLabel: dayIso,
      value: 0,
      cumulativeValue: 0,
      count: 0,
      transactions: [],
    }));
  } else if (filters.period === 'week') {
    const mon = getMondayOfWeek(anchor);
    const sun = new Date(mon);
    sun.setDate(sun.getDate() + 6);
    currStart = toISODate(mon);
    currEnd = toISODate(sun);

    const prevMon = new Date(mon);
    prevMon.setDate(prevMon.getDate() - 7);
    const prevSun = new Date(prevMon);
    prevSun.setDate(prevSun.getDate() + 6);
    prevStart = toISODate(prevMon);
    prevEnd = toISODate(prevSun);
    periodRangeLabel = `Week View — ${currStart} to ${currEnd}`;

    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    buckets = dayLabels.map((dl, idx) => {
      const dt = new Date(mon);
      dt.setDate(dt.getDate() + idx);
      const iso = toISODate(dt);
      return {
        key: iso,
        label: `${dl} (${iso})`,
        shortLabel: dl,
        dateLabel: iso,
        value: 0,
        cumulativeValue: 0,
        count: 0,
        transactions: [],
      };
    });
  } else if (filters.period === 'month') {
    const y = anchor.getFullYear();
    const m = anchor.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    currStart = toISODate(new Date(y, m, 1));
    currEnd = toISODate(new Date(y, m, daysInMonth));

    const prevMonthLast = new Date(y, m, 0);
    prevStart = toISODate(new Date(prevMonthLast.getFullYear(), prevMonthLast.getMonth(), 1));
    prevEnd = toISODate(prevMonthLast);
    periodRangeLabel = `Month View — ${monthNamesShort(m)} ${y}`;

    const weekRanges = [
      { key: 'W1', label: 'Week 1 (1–7)', shortLabel: 'Week 1', start: 1, end: 7 },
      { key: 'W2', label: 'Week 2 (8–14)', shortLabel: 'Week 2', start: 8, end: 14 },
      { key: 'W3', label: 'Week 3 (15–21)', shortLabel: 'Week 3', start: 15, end: 21 },
      { key: 'W4', label: 'Week 4 (22–28)', shortLabel: 'Week 4', start: 22, end: 28 },
    ];
    if (daysInMonth > 28) {
      weekRanges.push({
        key: 'W5',
        label: `Week 5 (29–${daysInMonth})`,
        shortLabel: 'Week 5',
        start: 29,
        end: daysInMonth,
      });
    }
    buckets = weekRanges.map((wr) => ({
      key: wr.key,
      label: wr.label,
      shortLabel: wr.shortLabel,
      dateLabel: `${monthNamesShort(m)} ${wr.start}–${Math.min(wr.end, daysInMonth)}, ${y}`,
      value: 0,
      cumulativeValue: 0,
      count: 0,
      transactions: [],
    }));
  } else {
    const y = anchor.getFullYear();
    currStart = `${y}-01-01`;
    currEnd = `${y}-12-31`;
    prevStart = `${y - 1}-01-01`;
    prevEnd = `${y - 1}-12-31`;
    periodRangeLabel = `Year View — ${y}`;

    buckets = Array.from({ length: 12 }, (_, idx) => ({
      key: String(idx + 1).padStart(2, '0'),
      label: `${monthNamesShort(idx)} ${y}`,
      shortLabel: monthNamesShort(idx),
      dateLabel: `${monthNamesShort(idx)} ${y}`,
      value: 0,
      cumulativeValue: 0,
      count: 0,
      transactions: [],
    }));
  }

  const placeIntoBucket = (dateStr: string, timeStr: string): number => {
    if (dateStr < currStart || dateStr > currEnd) return -1;
    if (filters.period === 'day') {
      const hr = Math.min(23, Math.max(0, Number((timeStr || '12:00').split(':')[0]) || 12));
      return hr;
    }
    if (filters.period === 'week') {
      return buckets.findIndex((b) => b.key === dateStr);
    }
    if (filters.period === 'month') {
      const dayNum = Number(dateStr.split('-')[2]) || 1;
      const wIdx = Math.floor((dayNum - 1) / 7);
      return Math.min(buckets.length - 1, wIdx);
    }
    const monthNum = (Number(dateStr.split('-')[1]) || 1) - 1;
    return Math.min(11, Math.max(0, monthNum));
  };

  let previousPeriodTotal = 0;

  if (filters.metric === 'collections') {
    for (const pay of verifiedPayments) {
      if (pay.payment_date >= prevStart && pay.payment_date <= prevEnd) {
        previousPeriodTotal += Number(pay.amount || 0);
      }
      const idx = placeIntoBucket(pay.payment_date, pay.payment_time);
      if (idx >= 0) {
        const amt = Number(pay.amount || 0);
        const cust = customerMap.get(pay.customer_id);
        const proj = projectMap.get(pay.project_id);
        buckets[idx].value += amt;
        buckets[idx].count += 1;
        buckets[idx].transactions.push({
          id: pay.id,
          code: pay.receipt_code,
          date: pay.payment_date,
          day: pay.payment_day,
          time: pay.payment_time,
          amount: amt,
          customerName: cust?.name || 'Customer',
          projectName: proj?.name || 'Project',
          method: pay.payment_method,
          type: 'collection',
        });
      }
    }
  } else if (filters.metric === 'expenses') {
    for (const exp of verifiedExpenses) {
      if (exp.expense_date >= prevStart && exp.expense_date <= prevEnd) {
        previousPeriodTotal += Number(exp.amount || 0);
      }
      const idx = placeIntoBucket(exp.expense_date, '12:00');
      if (idx >= 0) {
        const amt = Number(exp.amount || 0);
        const proj = projectMap.get(exp.project_id);
        buckets[idx].value += amt;
        buckets[idx].count += 1;
        buckets[idx].transactions.push({
          id: exp.id,
          code: exp.expense_code,
          date: exp.expense_date,
          day: '',
          time: '',
          amount: amt,
          customerName: exp.vendor_name || exp.category,
          projectName: proj?.name || 'Project',
          method: exp.payment_method,
          type: 'expense',
        });
      }
    }
  } else {
    // Outstanding / Scheduled Due Breakdown across time buckets
    const activeSchedules = schedules.filter(
      (s) => scopedProjectIds.has(s.project_id) && s.status !== 'Completed'
    );
    for (const sch of activeSchedules) {
      const remDue = Math.max(0, Number(sch.due_amount || 0) - Number(sch.paid_amount || 0));
      if (sch.due_date >= prevStart && sch.due_date <= prevEnd) {
        previousPeriodTotal += remDue;
      }
      const idx = placeIntoBucket(sch.due_date, '12:00');
      if (idx >= 0) {
        const cust = customerMap.get(sch.customer_id);
        const proj = projectMap.get(sch.project_id);
        buckets[idx].value += remDue;
        buckets[idx].count += 1;
        buckets[idx].transactions.push({
          id: sch.id,
          code: sch.milestone_name,
          date: sch.due_date,
          day: '',
          time: '',
          amount: remDue,
          customerName: cust?.name || 'Customer',
          projectName: proj?.name || 'Project',
          method: sch.status,
          type: 'schedule',
        });
      }
    }
  }

  // Compute running cumulative trend values across the period
  let runningSum = 0;
  for (const b of buckets) {
    runningSum += b.value;
    b.cumulativeValue = runningSum;
  }

  const periodTotal = buckets.reduce((s, b) => s + b.value, 0);
  const activeBuckets = buckets.filter((b) => b.value > 0);
  const averagePerActiveBucket =
    activeBuckets.length > 0 ? Math.round(periodTotal / activeBuckets.length) : 0;

  const periodHigh = activeBuckets.length > 0 ? Math.max(...activeBuckets.map((b) => b.value)) : 0;
  const periodLow = activeBuckets.length > 0 ? Math.min(...activeBuckets.map((b) => b.value)) : 0;

  const highestBucket =
    activeBuckets.length > 0
      ? activeBuckets.reduce((best, cur) => (cur.value > best.value ? cur : best), activeBuckets[0])
      : null;

  const percentChange =
    previousPeriodTotal > 0
      ? Math.round(((periodTotal - previousPeriodTotal) / previousPeriodTotal) * 100)
      : null;

  // Estimation & Forecasting (strictly unpaid scheduled milestones, separate from verified collections)
  const upcomingSchedules = schedules
    .filter((s) => scopedProjectIds.has(s.project_id) && s.status !== 'Completed')
    .map((s) => ({
      ...s,
      customerName: customerMap.get(s.customer_id)?.name || 'Customer',
      projectName: projectMap.get(s.project_id)?.name || 'Project',
    }))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const todayDate = new Date();
  const in7Days = new Date(todayDate);
  in7Days.setDate(in7Days.getDate() + 7);
  const in30Days = new Date(todayDate);
  in30Days.setDate(in30Days.getDate() + 30);

  const in7Iso = toISODate(in7Days);
  const in30Iso = toISODate(in30Days);

  const expectedWeekly = upcomingSchedules
    .filter((s) => s.due_date <= in7Iso)
    .reduce((sum, s) => sum + Math.max(0, s.due_amount - s.paid_amount), 0);

  const expectedMonthly = upcomingSchedules
    .filter((s) => s.due_date <= in30Iso)
    .reduce((sum, s) => sum + Math.max(0, s.due_amount - s.paid_amount), 0);

  const totalPlannedPool = totalCollections + upcomingSchedules.reduce((s, x) => s + Math.max(0, x.due_amount - x.paid_amount), 0);
  const actualVsEstimatedPercent =
    totalPlannedPool > 0 ? Math.round((totalCollections / totalPlannedPool) * 100) : 0;

  return {
    points: buckets,
    periodTotal,
    previousPeriodTotal,
    percentChange,
    totalCollections,
    totalExpenses,
    totalOutstanding,
    averagePerActiveBucket,
    periodHigh,
    periodLow,
    highestBucket,
    expectedWeekly,
    expectedMonthly,
    upcomingSchedules,
    actualVsEstimatedPercent,
    periodRangeLabel,
  };
}
