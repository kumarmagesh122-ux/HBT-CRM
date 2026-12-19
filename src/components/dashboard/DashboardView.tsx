import React from 'react';
import {
  Building2,
  IndianRupee,
  AlertTriangle,
  CheckSquare,
  UserPlus,
  Calculator,
  ReceiptIndianRupee,
  ClipboardCheck,
  Users,
  TrendingUp,
  Clock,
  ArrowRight,
  CheckCircle2,
  Eye,
  Briefcase,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { NavSection } from '../../types/hbt';
import { ROLE_LABELS, t } from '../../i18n/translations';
import { formatDate, formatINR, todayISO } from '../../lib/format';
import { Card, StatusBadge } from '../ui/CommonUI';
import { GoldPaymentAnalytics } from '../analytics/GoldPaymentAnalytics';

interface DashboardViewProps {
  onNavigate: (section: NavSection, contextId?: string, subTab?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const {
    state,
    currentUser,
    language,
    visibleProjects,
    getProjectFinancials,
    approveQuotation,
    approveExpense,
    approveSiteReport,
    updateMaterialRequestStatus,
    approvePurchaseOrder,
  } = useCRM();

  const role = currentUser.role;
  const today = todayISO();

  // Verified financial aggregates
  const runningProjects = visibleProjects.filter((p) => p.status !== 'Completed');
  const totalProjectValue = visibleProjects.reduce((sum, p) => sum + getProjectFinancials(p.id).contractValue, 0);
  const totalCollected = visibleProjects.reduce((sum, p) => sum + getProjectFinancials(p.id).totalPaid, 0);
  const totalOutstanding = visibleProjects.reduce((sum, p) => sum + getProjectFinancials(p.id).outstandingBalance, 0);
  const totalExpenses = visibleProjects.reduce((sum, p) => sum + getProjectFinancials(p.id).totalExpenses, 0);

  const lowStockMaterials = state.materials.filter((m) => m.current_stock <= m.reorder_level);
  const delayedReports = state.siteReports.filter((r) => r.is_delayed);
  const attentionSites = visibleProjects.filter(
    (p) =>
      p.status === 'Overdue' ||
      delayedReports.some((r) => r.project_id === p.id) ||
      state.paymentSchedules.some((s) => s.project_id === p.id && s.status === 'Overdue')
  );

  const pendingQuotations = state.quotations.filter((q) => q.status === 'Pending');
  const pendingExpenses = state.expenses.filter((e) => e.status === 'Pending');
  const pendingMatRequests = state.materialRequests.filter((r) => r.status === 'Pending');
  const pendingPOs = state.purchaseOrders.filter((p) => p.status === 'Pending');
  const pendingSiteReports = state.siteReports.filter((r) => r.status === 'Pending');

  const totalPendingApprovals =
    pendingQuotations.length +
    pendingExpenses.length +
    pendingMatRequests.length +
    pendingPOs.length +
    pendingSiteReports.length;

  const todayReports = state.siteReports.filter((r) => r.report_date === today);
  const collectedRatio =
    totalCollected + totalOutstanding > 0
      ? Math.round((totalCollected / (totalCollected + totalOutstanding)) * 100)
      : 0;

  // SUPERVISOR VIEW: Simple, mobile-first, zero financial clutter
  if (role === 'supervisor') {
    const myTodayAttendance = state.labourAttendance.filter((a) => a.attendance_date === today);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#102A43]">{t(language, 'sup_title')}</h1>
            <p className="text-sm text-slate-600 mt-0.5">{t(language, 'sup_subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('site_operations')}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white font-semibold text-base shadow-sm"
          >
            <ClipboardCheck className="w-5 h-5" />
            {t(language, 'qa_dailyReport')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <div className="text-sm font-medium text-slate-500">Assigned Active Sites</div>
            <div className="text-3xl font-bold text-[#102A43] mt-1">{runningProjects.length}</div>
          </Card>
          <Card>
            <div className="text-sm font-medium text-slate-500">Today&apos;s Attendance Marked</div>
            <div className="text-3xl font-bold text-[#269DA5] mt-1">
              {myTodayAttendance.filter((a) => a.status !== 'absent').length} Workers
            </div>
          </Card>
          <Card>
            <div className="text-sm font-medium text-slate-500">Daily Reports Submitted Today</div>
            <div className="text-3xl font-bold text-[#102A43] mt-1">{todayReports.length}</div>
          </Card>
        </div>

        <Card title="My Assigned Sites" subtitle="Tap a site to submit today's work, attendance & photos">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleProjects.map((proj) => {
              const submittedToday = todayReports.some((r) => r.project_id === proj.id);
              return (
                <div key={proj.id} className="p-4 rounded-xl hbt-glass-inner space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-mono font-semibold text-slate-500">{proj.project_code}</span>
                      <h4 className="text-base font-bold text-[#102A43]">{proj.name}</h4>
                      <p className="text-xs text-slate-600 mt-0.5">{proj.site_address}</p>
                    </div>
                    <StatusBadge status={proj.status} language={language} />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1">
                      <span>Progress</span>
                      <span>{proj.progress_percent}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-[#269DA5] rounded-full" style={{ width: `${proj.progress_percent}%` }} />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className={`text-xs font-semibold ${submittedToday ? 'text-[#269DA5]' : 'text-amber-700'}`}>
                      {submittedToday ? 'Today report submitted' : 'Today report pending'}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate('materials_labour', proj.id, 'attendance')}
                        className="px-3 py-2 rounded-lg border border-[#102A43]/30 bg-white text-xs font-semibold text-[#102A43] hover:bg-[#F0FAFB]"
                      >
                        Attendance
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('site_operations', proj.id)}
                        className="px-3.5 py-2 rounded-lg bg-[#269DA5] hover:bg-[#1E7F86] text-white text-xs font-semibold"
                      >
                        Update Today&apos;s Work
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    );
  }

  // Quick actions filtered by role permissions
  const quickActions = [
    {
      id: 'add_customer',
      title: t(language, 'qa_addCustomer'),
      desc: t(language, 'qa_addCustomerDesc'),
      icon: UserPlus,
      primary: true,
      show: ['management', 'office_staff', 'project_manager'].includes(role),
      onClick: () => onNavigate('customers_projects', undefined, 'new_customer'),
    },
    {
      id: 'new_estimate',
      title: t(language, 'qa_newEstimate'),
      desc: t(language, 'qa_newEstimateDesc'),
      icon: Calculator,
      primary: true,
      show: ['management', 'office_staff', 'project_manager'].includes(role),
      onClick: () => onNavigate('cost_estimator'),
    },
    {
      id: 'record_payment',
      title: t(language, 'qa_recordPayment'),
      desc: t(language, 'qa_recordPaymentDesc'),
      icon: ReceiptIndianRupee,
      primary: true,
      show: ['management', 'accountant'].includes(role),
      onClick: () => onNavigate('accounts_payments', undefined, 'record_payment'),
    },
    {
      id: 'daily_report',
      title: t(language, 'qa_dailyReport'),
      desc: t(language, 'qa_dailyReportDesc'),
      icon: ClipboardCheck,
      primary: false,
      show: ['management', 'project_manager', 'supervisor'].includes(role),
      onClick: () => onNavigate('site_operations'),
    },
  ].filter((q) => q.show);

  const showFinancials = ['management', 'accountant'].includes(role);
  const ringCircumference = 2 * Math.PI * 52;
  const ringDashOffset = ringCircumference * (1 - collectedRatio / 100);

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#102A43]">
            {t(language, 'dash_title')} — {ROLE_LABELS[role][language]}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">{t(language, 'dash_subtitle')}</p>
        </div>
        <div className="inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-xl hbt-glass-card text-[#102A43]">
          <Clock className="w-3.5 h-3.5 text-[#269DA5]" />
          {formatDate(today)}
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="hbt-glass-card rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#102A43] text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-2xl font-bold text-[#102A43]">{runningProjects.length}</div>
            <div className="text-xs font-semibold text-slate-500">{t(language, 'q_runningProjects')}</div>
          </div>
        </div>

        <div className="hbt-glass-card rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#E6F6F7] text-[#269DA5] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-2xl font-bold text-[#102A43]">{state.customers.length}</div>
            <div className="text-xs font-semibold text-slate-500">{t(language, 'm_totalCustomers')}</div>
          </div>
        </div>

        {showFinancials ? (
          <>
            <div className="hbt-glass-card rounded-xl p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#269DA5] text-white flex items-center justify-center shrink-0">
                <IndianRupee className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xl font-bold text-[#102A43] truncate">{formatINR(totalCollected)}</div>
                <div className="text-xs font-semibold text-slate-500">{t(language, 'q_collectedMoney')}</div>
              </div>
            </div>

            <div className="hbt-glass-card rounded-xl p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xl font-bold text-[#102A43] truncate">{formatINR(totalOutstanding)}</div>
                <div className="text-xs font-semibold text-slate-500">{t(language, 'q_pendingPayment')}</div>
              </div>
            </div>

            <div className="hbt-glass-card rounded-xl p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#F5F7F9] text-[#102A43] border border-slate-200 flex items-center justify-center shrink-0">
                <Briefcase className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xl font-bold text-[#102A43] truncate">{formatINR(totalExpenses)}</div>
                <div className="text-xs font-semibold text-slate-500">{t(language, 'm_projectExpenses')}</div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="hbt-glass-card rounded-xl p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-[#102A43]">{attentionSites.length}</div>
                <div className="text-xs font-semibold text-slate-500">{t(language, 'q_attentionSites')}</div>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#E6F6F7] text-[#269DA5] flex items-center justify-center shrink-0">
                <CheckSquare className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-[#102A43]">{totalPendingApprovals}</div>
                <div className="text-xs font-semibold text-slate-500">{t(language, 'q_todayApprovals')}</div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 4 Prominent Quick Action Buttons */}
      {quickActions.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.id}
                type="button"
                onClick={qa.onClick}
                className={`flex items-center gap-3 p-4 rounded-xl text-left transition-all ${
                  qa.primary
                    ? 'bg-[#269DA5]/95 backdrop-blur-md hover:bg-[#1E7F86] text-white shadow-md border border-white/20'
                    : 'hbt-glass-card hover:bg-white/85 text-[#102A43] border border-[#102A43]/25'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    qa.primary ? 'bg-white/15 text-white' : 'bg-[#F5F7F9] text-[#102A43]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-bold">{qa.title}</div>
                  <div className={`text-xs mt-0.5 ${qa.primary ? 'text-white/85' : 'text-slate-500'}`}>
                    {qa.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Project Overview Table + Payments & Collections Ring */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className={showFinancials ? 'lg:col-span-8' : 'lg:col-span-12'}>
          <div className="hbt-glass-card rounded-xl overflow-hidden">
            <div className="bg-[#102A43]/95 backdrop-blur-md text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Building2 className="w-4 h-4 text-[#269DA5]" />
                Project Overview
              </div>
              <button
                type="button"
                onClick={() => onNavigate('customers_projects')}
                className="text-xs font-semibold text-[#80DCCC] hover:text-white inline-flex items-center gap-1"
              >
                View All <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F5F7F9] text-[#102A43] font-semibold border-b border-slate-200 text-xs">
                  <tr>
                    <th className="px-4 py-3">Project Name</th>
                    <th className="px-4 py-3">Site Location</th>
                    <th className="px-4 py-3 w-40">Progress</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleProjects.map((proj) => (
                    <tr key={proj.id} className="hover:bg-[#F5F7F9]/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#102A43]">{proj.name}</div>
                        <div className="text-xs font-mono text-slate-500">{proj.project_code}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{proj.site_address}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                proj.status === 'Overdue' ? 'bg-amber-500' : 'bg-[#269DA5]'
                              }`}
                              style={{ width: `${proj.progress_percent}%` }}
                            />
                          </div>
                          <span className="text-xs font-bold text-[#102A43] w-9 text-right">
                            {proj.progress_percent}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={proj.status} language={language} />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => onNavigate('customers_projects', proj.customer_id)}
                          className="p-1.5 rounded-lg border border-slate-200 text-[#102A43] hover:bg-[#F0FAFB] hover:border-[#269DA5]"
                          title="Open Customer & Project Profile"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {showFinancials && (
          <div className="lg:col-span-4">
            <div className="hbt-glass-card rounded-xl overflow-hidden h-full flex flex-col">
              <div className="bg-[#102A43]/95 backdrop-blur-md text-white px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <IndianRupee className="w-4 h-4 text-[#269DA5]" />
                  Payments &amp; Collections
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('accounts_payments')}
                  className="text-xs font-semibold text-[#80DCCC] hover:text-white inline-flex items-center gap-1"
                >
                  View Report <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-5 flex-1 flex flex-col justify-center">
                <div className="flex items-center gap-5">
                  <div className="relative w-32 h-32 shrink-0">
                    <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90">
                      <circle cx="64" cy="64" r="52" fill="none" stroke="#E2E8F0" strokeWidth="14" />
                      <circle
                        cx="64"
                        cy="64"
                        r="52"
                        fill="none"
                        stroke="#102A43"
                        strokeWidth="14"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringDashOffset}
                        strokeLinecap="round"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xl font-bold text-[#102A43]">{collectedRatio}%</span>
                      <span className="text-[11px] font-semibold text-slate-500">Collected</span>
                    </div>
                  </div>
                  <div className="space-y-2.5 text-xs flex-1 min-w-0">
                    <div>
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#102A43]" />
                        Collected
                      </div>
                      <div className="text-sm font-bold text-[#102A43] mt-0.5">{formatINR(totalCollected)}</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                        Pending
                      </div>
                      <div className="text-sm font-bold text-[#102A43] mt-0.5">{formatINR(totalOutstanding)}</div>
                    </div>
                    <div className="pt-1 border-t border-slate-100">
                      <div className="text-slate-500">Total Contract</div>
                      <div className="text-sm font-bold text-[#269DA5]">{formatINR(totalProjectValue)}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom 3-Column Section: Today's Site Activities, Pending Approvals, Quick Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today's Site Activities */}
        <div className="hbt-glass-card rounded-xl overflow-hidden">
          <div className="bg-[#102A43]/95 backdrop-blur-md text-white px-5 py-3 flex items-center justify-between">
            <span className="font-bold text-sm">Today&apos;s Site Activities</span>
            <button
              type="button"
              onClick={() => onNavigate('site_operations')}
              className="text-xs font-semibold text-[#80DCCC] hover:text-white"
            >
              View All →
            </button>
          </div>
          <div className="p-4 space-y-3">
            {state.siteReports.slice(0, 4).map((rep) => {
              const proj = state.projects.find((p) => p.id === rep.project_id);
              return (
                <div key={rep.id} className="flex items-start justify-between gap-2 text-xs pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0">
                  <div>
                    <div className="font-bold text-[#102A43]">
                      {proj?.name} — {rep.work_stage}
                    </div>
                    <div className="text-slate-500 mt-0.5">{rep.labour_present_count} workers • {rep.submitted_by}</div>
                  </div>
                  <span className="text-slate-400 shrink-0">{formatDate(rep.report_date)}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pending Approvals */}
        <div className="hbt-glass-card rounded-xl overflow-hidden">
          <div className="bg-[#102A43]/95 backdrop-blur-md text-white px-5 py-3 flex items-center justify-between">
            <span className="font-bold text-sm">Pending Approvals ({totalPendingApprovals})</span>
            <span className="text-xs text-[#80DCCC]">Actionable</span>
          </div>
          <div className="p-4 space-y-2.5">
            {totalPendingApprovals === 0 ? (
              <div className="flex items-center gap-2 text-sm text-[#269DA5] font-semibold py-2">
                <CheckCircle2 className="w-4 h-4" />
                No pending approvals right now.
              </div>
            ) : (
              <>
                {['management', 'office_staff', 'project_manager'].includes(role) &&
                  pendingQuotations.map((q) => (
                    <div key={q.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg hbt-glass-inner text-xs">
                      <div>
                        <div className="font-bold text-[#102A43]">Estimate {q.quotation_code}</div>
                        <div className="text-slate-500">{formatINR(q.total_amount)}</div>
                      </div>
                      {role === 'management' ? (
                        <button
                          type="button"
                          onClick={() => approveQuotation(q.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#269DA5] hover:bg-[#1E7F86] text-white font-semibold"
                        >
                          Approve
                        </button>
                      ) : (
                        <StatusBadge status="Pending" language={language} />
                      )}
                    </div>
                  ))}
                {['management', 'accountant'].includes(role) &&
                  pendingExpenses.map((e) => (
                    <div key={e.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg hbt-glass-inner text-xs">
                      <div>
                        <div className="font-bold text-[#102A43]">Expense {e.expense_code}</div>
                        <div className="text-slate-500">{e.vendor_name} • {formatINR(e.amount)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => approveExpense(e.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#269DA5] hover:bg-[#1E7F86] text-white font-semibold"
                      >
                        Approve
                      </button>
                    </div>
                  ))}
                {['management', 'store_manager', 'project_manager'].includes(role) &&
                  pendingMatRequests.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg hbt-glass-inner text-xs">
                      <div>
                        <div className="font-bold text-[#102A43]">Material Req {r.request_code}</div>
                        <div className="text-slate-500">Qty: {r.quantity} ({r.urgency})</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateMaterialRequestStatus(r.id, 'Approved')}
                        className="px-2.5 py-1 rounded-lg bg-[#269DA5] hover:bg-[#1E7F86] text-white font-semibold"
                      >
                        Approve
                      </button>
                    </div>
                  ))}
                {['management', 'store_manager'].includes(role) &&
                  pendingPOs.map((po) => (
                    <div key={po.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg hbt-glass-inner text-xs">
                      <div>
                        <div className="font-bold text-[#102A43]">PO {po.po_code}</div>
                        <div className="text-slate-500">{po.vendor_name} • {formatINR(po.total_amount)}</div>
                      </div>
                      {role === 'management' ? (
                        <button
                          type="button"
                          onClick={() => approvePurchaseOrder(po.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#269DA5] hover:bg-[#1E7F86] text-white font-semibold"
                        >
                          Approve
                        </button>
                      ) : (
                        <StatusBadge status="Pending" language={language} />
                      )}
                    </div>
                  ))}
                {['management', 'project_manager'].includes(role) &&
                  pendingSiteReports.map((rep) => (
                    <div key={rep.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg hbt-glass-inner text-xs">
                      <div>
                        <div className="font-bold text-[#102A43]">Site Report {rep.report_code}</div>
                        <div className="text-slate-500">{rep.work_stage}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => approveSiteReport(rep.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#269DA5] hover:bg-[#1E7F86] text-white font-semibold"
                      >
                        Approve
                      </button>
                    </div>
                  ))}
              </>
            )}
          </div>
        </div>

        {/* Quick Insights */}
        <div className="hbt-glass-teal rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#A7E1E5] flex items-center gap-2 font-bold text-sm text-[#102A43]">
            <TrendingUp className="w-4 h-4 text-[#269DA5]" />
            Quick Insights
          </div>
          <div className="p-4 space-y-3 text-xs text-[#102A43]">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#269DA5] shrink-0 mt-0.5" />
              <span>
                <strong>{collectedRatio}%</strong> of active contract value has been verified &amp; collected.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#269DA5] shrink-0 mt-0.5" />
              <span>
                <strong>{attentionSites.length}</strong> site(s) currently require attention for delays or overdue milestones.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#269DA5] shrink-0 mt-0.5" />
              <span>
                <strong>{lowStockMaterials.length}</strong> material shortage alert(s) below reorder threshold.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Gold Payment Analytics Graph (for Management & Accountant) */}
      {showFinancials && (
        <div className="pt-2">
          <GoldPaymentAnalytics />
        </div>
      )}
    </div>
  );
};
