import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  Plus,
  Search,
  Phone,
  MapPin,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Camera,
  Upload,
  History,
  ArrowRightCircle,
  BellRing,
  MessageCircle,
  FileDown,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { NavSection, WorkEnquiry, WorkFollowUpStatus } from '../../types/hbt';
import { buildWhatsAppUrl, formatDate, todayISO, useAutoSaveDraft } from '../../lib/format';
import { uploadToStorage } from '../../lib/supabase';
import { generateTabularReportPDF } from '../../lib/pdf';
import { generateTabularReportWord } from '../../lib/word';
import { Card, ConfirmModal, EmptyState } from '../ui/CommonUI';

const ALL_STATUSES: WorkFollowUpStatus[] = [
  'New Enquiry',
  'Site Visit Pending',
  'Site Visit Completed',
  'Measurement Pending',
  'Measurement Completed',
  'Technical Approval Pending',
  'Quotation Pending',
  'Quotation Sent',
  'Client Approval Pending',
  'Work Confirmed',
  'Work Started',
  'Enquiry Closed / Cancelled',
];

const TERMINAL_STATUSES = new Set<WorkFollowUpStatus>([
  'Work Confirmed',
  'Work Started',
  'Enquiry Closed / Cancelled',
]);

const WORK_CATEGORIES = [
  'New Residential Building',
  'Commercial Construction',
  'Renovation / Remodeling',
  'Industrial / Shed',
  'Interior & Finishing',
  'Compound / Structural Repair',
];

function getStatusBadgeClasses(status: WorkFollowUpStatus): string {
  switch (status) {
    case 'New Enquiry':
      return 'bg-slate-100 text-[#102A43] border-slate-300';
    case 'Site Visit Pending':
    case 'Measurement Pending':
    case 'Technical Approval Pending':
    case 'Quotation Pending':
    case 'Client Approval Pending':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Site Visit Completed':
    case 'Measurement Completed':
    case 'Quotation Sent':
      return 'bg-[#E6F6F7] text-[#146C73] border-[#A7E1E5]';
    case 'Work Confirmed':
    case 'Work Started':
      return 'bg-[#269DA5] text-white border-[#269DA5]';
    case 'Enquiry Closed / Cancelled':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(fromIso);
  const b = new Date(toIso);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.max(0, Math.floor((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24)));
}

type DashboardBucketFilter =
  | 'all'
  | 'site_visit_pending'
  | 'measurement_pending'
  | 'quotation_pending'
  | 'client_approval_pending'
  | 'today_followups'
  | 'overdue_followups'
  | 'confirmed_works';

export const WorkFollowUpView: React.FC<{
  onNavigate: (section: NavSection, contextId?: string, subTab?: string) => void;
}> = ({ onNavigate }) => {
  const { state, currentUser, addWorkEnquiry, updateWorkEnquiry, confirmAndTransferWorkEnquiry } =
    useCRM();

  const today = todayISO();
  const [showNewForm, setShowNewForm] = useState(false);
  const [showDailySummary, setShowDailySummary] = useState(false);
  const [bucketFilter, setBucketFilter] = useState<DashboardBucketFilter>('all');
  const [staffFilter, setStaffFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(state.workEnquiries[0]?.id || '');
  const [detailTab, setDetailTab] = useState<'followup' | 'inspection' | 'timeline'>('followup');

  // Auto-saved new enquiry draft
  const { value: newEnq, setValue: setNewEnq, lastSavedAt, clearDraft } = useAutoSaveDraft(
    'new_work_enquiry',
    {
      enquiry_date: today,
      client_name: '',
      contact_number: '',
      site_location: '',
      work_category: WORK_CATEGORIES[0],
      work_description: '',
      assigned_staff_id: state.profiles[0]?.id || '',
      current_status: 'Site Visit Pending' as WorkFollowUpStatus,
      next_followup_date: today,
      next_action_required: 'Schedule initial site visit',
    }
  );

  // Follow-up update form state
  const [updStatus, setUpdStatus] = useState<WorkFollowUpStatus>('Site Visit Completed');
  const [updReason, setUpdReason] = useState('');
  const [updPendingWith, setUpdPendingWith] = useState('');
  const [updNextDate, setUpdNextDate] = useState(today);
  const [updNextAction, setUpdNextAction] = useState('');
  const [updNotes, setUpdNotes] = useState('');

  // Inspection & documents update state
  const [inspDate, setInspDate] = useState(today);
  const [inspNotes, setInspNotes] = useState('');
  const [measSummary, setMeasSummary] = useState('');
  const [addlInstr, setAddlInstr] = useState('');

  // Confirm Work & Transfer modal
  const [transferTarget, setTransferTarget] = useState<WorkEnquiry | null>(null);
  const [transferBudget, setTransferBudget] = useState('0');
  const [transferSqft, setTransferSqft] = useState('1800');

  const isOverdue = (w: WorkEnquiry) =>
    !TERMINAL_STATUSES.has(w.current_status) && Boolean(w.next_followup_date) && w.next_followup_date < today;

  // Dashboard Metrics
  const counts = useMemo(() => {
    const all = state.workEnquiries;
    return {
      total: all.length,
      siteVisitPending: all.filter((w) => w.current_status === 'Site Visit Pending').length,
      measurementPending: all.filter((w) => w.current_status === 'Measurement Pending').length,
      quotationPending: all.filter(
        (w) =>
          w.current_status === 'Quotation Pending' ||
          w.current_status === 'Technical Approval Pending'
      ).length,
      clientApprovalPending: all.filter((w) => w.current_status === 'Client Approval Pending').length,
      todayFollowUps: all.filter(
        (w) => !TERMINAL_STATUSES.has(w.current_status) && w.next_followup_date === today
      ).length,
      overdueFollowUps: all.filter(isOverdue).length,
      confirmedWorks: all.filter(
        (w) => w.current_status === 'Work Confirmed' || w.current_status === 'Work Started'
      ).length,
    };
  }, [state.workEnquiries, today]);

  // Staff-wise pending counts
  const staffPendingSummary = useMemo(() => {
    const map = new Map<string, { name: string; count: number }>();
    state.workEnquiries
      .filter((w) => !TERMINAL_STATUSES.has(w.current_status))
      .forEach((w) => {
        const key = w.pending_with || w.assigned_staff_name || 'Unassigned';
        const cur = map.get(key) || { name: key, count: 0 };
        cur.count += 1;
        map.set(key, cur);
      });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [state.workEnquiries]);

  // Filtered Work List
  const filteredEnquiries = useMemo(() => {
    return state.workEnquiries.filter((w) => {
      if (bucketFilter === 'site_visit_pending' && w.current_status !== 'Site Visit Pending') return false;
      if (bucketFilter === 'measurement_pending' && w.current_status !== 'Measurement Pending') return false;
      if (
        bucketFilter === 'quotation_pending' &&
        w.current_status !== 'Quotation Pending' &&
        w.current_status !== 'Technical Approval Pending'
      )
        return false;
      if (bucketFilter === 'client_approval_pending' && w.current_status !== 'Client Approval Pending')
        return false;
      if (
        bucketFilter === 'today_followups' &&
        (TERMINAL_STATUSES.has(w.current_status) || w.next_followup_date !== today)
      )
        return false;
      if (bucketFilter === 'overdue_followups' && !isOverdue(w)) return false;
      if (
        bucketFilter === 'confirmed_works' &&
        w.current_status !== 'Work Confirmed' &&
        w.current_status !== 'Work Started'
      )
        return false;

      if (staffFilter !== 'all' && w.pending_with !== staffFilter && w.assigned_staff_name !== staffFilter)
        return false;
      if (statusFilter !== 'all' && w.current_status !== statusFilter) return false;

      const q = search.trim().toLowerCase();
      if (q) {
        const hit =
          w.work_code.toLowerCase().includes(q) ||
          w.client_name.toLowerCase().includes(q) ||
          w.contact_number.includes(q) ||
          w.site_location.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [state.workEnquiries, bucketFilter, staffFilter, statusFilter, search, today]);

  const selected =
    state.workEnquiries.find((w) => w.id === selectedId) || filteredEnquiries[0] || null;

  const selectedTimeline = useMemo(() => {
    if (!selected) return [];
    return state.workActivities
      .filter((a) => a.work_enquiry_id === selected.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [state.workActivities, selected]);

  const handleSelectWork = (w: WorkEnquiry) => {
    setSelectedId(w.id);
    setUpdStatus(w.current_status);
    setUpdReason(w.pending_reason || '');
    setUpdPendingWith(w.pending_with || w.assigned_staff_name);
    setUpdNextDate(w.next_followup_date || today);
    setUpdNextAction(w.next_action_required || '');
    setInspDate(w.site_visit_date || today);
    setInspNotes(w.site_inspection_notes || '');
    setMeasSummary(w.measurement_summary || '');
    setAddlInstr(w.additional_instructions || '');
  };

  const handleCreateEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEnq.client_name.trim() || !newEnq.contact_number.trim() || !newEnq.site_location.trim()) return;
    const staff = state.profiles.find((p) => p.id === newEnq.assigned_staff_id) || state.profiles[0];
    const created = await addWorkEnquiry({
      enquiry_date: newEnq.enquiry_date,
      client_name: newEnq.client_name.trim(),
      contact_number: newEnq.contact_number.trim(),
      site_location: newEnq.site_location.trim(),
      work_category: newEnq.work_category,
      work_description: newEnq.work_description.trim(),
      assigned_staff_id: staff?.id || '',
      assigned_staff_name: staff?.full_name || currentUser.full_name,
      current_status: newEnq.current_status,
      pending_reason: newEnq.next_action_required,
      pending_with: staff?.full_name || currentUser.full_name,
      next_followup_date: newEnq.next_followup_date,
      next_action_required: newEnq.next_action_required,
      site_photos: [],
    });
    clearDraft();
    setShowNewForm(false);
    handleSelectWork(created);
  };

  const canRegister = ['management', 'office_staff', 'project_manager'].includes(currentUser.role);
  const canTechApprove = ['management', 'project_manager'].includes(currentUser.role);
  const canConfirmWork = ['management', 'office_staff'].includes(currentUser.role);

  const pendingEnquiriesForDigest = state.workEnquiries.filter(
    (w) => !TERMINAL_STATUSES.has(w.current_status)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#102A43]">Work Follow-Up Management</h1>
          <p className="text-sm text-slate-600">
            Track every enquiry from initial site visit through quotation &amp; work confirmation without missing follow-ups
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setShowDailySummary((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl hbt-glass-inner hover:bg-white text-sm font-semibold text-[#102A43]"
          >
            <BellRing className="w-4 h-4 text-[#269DA5]" />
            6 PM Daily Summary ({pendingEnquiriesForDigest.length})
          </button>
          {canRegister && (
            <button
              type="button"
              onClick={() => setShowNewForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white text-sm font-bold shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Enquiry
            </button>
          )}
        </div>
      </div>

      {/* Automatic Alerts Banner */}
      {(counts.overdueFollowUps > 0 || counts.todayFollowUps > 0 || counts.quotationPending > 0) && (
        <div className="hbt-glass-teal rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#102A43]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
              <AlertTriangle className="w-3.5 h-3.5" />
              {counts.overdueFollowUps} Overdue Follow-Ups
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              <Clock className="w-3.5 h-3.5" />
              {counts.todayFollowUps} Due Today
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 text-[#102A43] border border-[#269DA5]/35">
              <ClipboardList className="w-3.5 h-3.5 text-[#269DA5]" />
              {counts.quotationPending} Pending Tech / Quotation
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBucketFilter('overdue_followups')}
            className="text-xs font-bold text-[#102A43] hover:text-[#269DA5] underline"
          >
            Focus Overdue Works →
          </button>
        </div>
      )}

      {/* 6 PM Daily Pending Work Summary Drawer */}
      {showDailySummary && (
        <Card
          title="6 PM Daily Pending Work Summary"
          subtitle={`Generated for ${formatDate(today)} • ${pendingEnquiriesForDigest.length} open follow-ups`}
          action={
            <div className="flex flex-wrap gap-2">
              <a
                href={buildWhatsAppUrl(
                  '',
                  `HARISHH BUILD TECH — 6 PM Pending Work Summary (${today})\n` +
                    pendingEnquiriesForDigest
                      .map(
                        (w) =>
                          `• ${w.work_code} | ${w.client_name} (${w.site_location}) -> ${w.current_status} | Pending with: ${w.pending_with} | Next: ${w.next_followup_date}`
                      )
                      .join('\n')
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#269DA5] text-white text-xs font-semibold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Send WhatsApp 6 PM Digest
              </a>
              <button
                type="button"
                onClick={() =>
                  generateTabularReportPDF({
                    title: '6 PM Daily Pending Work Summary',
                    subtitle: `Date: ${today} | Open Enquiries: ${pendingEnquiriesForDigest.length}`,
                    columns: ['Work ID', 'Client', 'Status', 'Pending With', 'Next Follow-Up', 'Pending Days'],
                    rows: pendingEnquiriesForDigest.map((w) => [
                      w.work_code,
                      w.client_name,
                      w.current_status,
                      w.pending_with,
                      w.next_followup_date,
                      daysBetween(w.last_updated_date, today),
                    ]),
                    filename: `HBT-6PM-Pending-Summary-${today}.pdf`,
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
              >
                <FileDown className="w-3.5 h-3.5 text-[#269DA5]" />
                PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  generateTabularReportWord({
                    title: '6 PM Daily Pending Work Summary',
                    subtitle: `Date: ${today} | Open Enquiries: ${pendingEnquiriesForDigest.length}`,
                    columns: ['Work ID', 'Client', 'Status', 'Pending With', 'Next Follow-Up', 'Pending Days'],
                    rows: pendingEnquiriesForDigest.map((w) => [
                      w.work_code,
                      w.client_name,
                      w.current_status,
                      w.pending_with,
                      w.next_followup_date,
                      daysBetween(w.last_updated_date, today),
                    ]),
                    filename: `HBT-6PM-Pending-Summary-${today}.docx`,
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#102A43]/30 bg-white text-xs font-semibold text-[#102A43]"
              >
                <FileDown className="w-3.5 h-3.5" />
                Word
              </button>
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingEnquiriesForDigest.map((w) => (
              <div key={w.id} className="p-3 rounded-xl hbt-glass-inner text-xs space-y-1">
                <div className="flex justify-between font-bold text-[#102A43]">
                  <span>{w.work_code}</span>
                  <span>{daysBetween(w.last_updated_date, today)}d pending</span>
                </div>
                <div className="font-semibold">{w.client_name} — {w.site_location}</div>
                <div className="text-slate-600">Status: {w.current_status}</div>
                <div className="text-slate-600">With: <strong>{w.pending_with}</strong> • Next: {w.next_followup_date}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* New Enquiry Registration Form */}
      {showNewForm && (
        <Card
          title="Register New Work Enquiry"
          subtitle="Automatic Work ID (HBT-WRK-XXXX) & timeline are created automatically"
          action={lastSavedAt ? <span className="text-xs text-slate-500">Draft saved {lastSavedAt}</span> : undefined}
        >
          <form onSubmit={handleCreateEnquiry} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">Enquiry Date</label>
                <input
                  type="date"
                  value={newEnq.enquiry_date}
                  onChange={(e) => setNewEnq((p) => ({ ...p, enquiry_date: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">Client Name *</label>
                <input
                  required
                  type="text"
                  value={newEnq.client_name}
                  onChange={(e) => setNewEnq((p) => ({ ...p, client_name: e.target.value }))}
                  placeholder="Client full name"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">Contact Number *</label>
                <input
                  required
                  type="tel"
                  value={newEnq.contact_number}
                  onChange={(e) => setNewEnq((p) => ({ ...p, contact_number: e.target.value }))}
                  placeholder="10-digit mobile"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">Site Location *</label>
                <input
                  required
                  type="text"
                  value={newEnq.site_location}
                  onChange={(e) => setNewEnq((p) => ({ ...p, site_location: e.target.value }))}
                  placeholder="Area / City"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">Work Category</label>
                <select
                  value={newEnq.work_category}
                  onChange={(e) => setNewEnq((p) => ({ ...p, work_category: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {WORK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">Assigned Staff</label>
                <select
                  value={newEnq.assigned_staff_id}
                  onChange={(e) => setNewEnq((p) => ({ ...p, assigned_staff_id: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {state.profiles.map((prof) => (
                    <option key={prof.id} value={prof.id}>
                      {prof.full_name} ({prof.role.replace('_', ' ')})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">Initial Status</label>
                <select
                  value={newEnq.current_status}
                  onChange={(e) =>
                    setNewEnq((p) => ({ ...p, current_status: e.target.value as WorkFollowUpStatus }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {ALL_STATUSES.slice(0, 4).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">Next Follow-Up Date</label>
                <input
                  type="date"
                  value={newEnq.next_followup_date}
                  onChange={(e) => setNewEnq((p) => ({ ...p, next_followup_date: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">Next Action Required</label>
                <input
                  type="text"
                  value={newEnq.next_action_required}
                  onChange={(e) => setNewEnq((p) => ({ ...p, next_action_required: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-[#102A43] mb-1">Work Description</label>
                <textarea
                  rows={2}
                  value={newEnq.work_description}
                  onChange={(e) => setNewEnq((p) => ({ ...p, work_description: e.target.value }))}
                  placeholder="Scope, floors, estimated sq.ft, client notes..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white text-sm font-bold"
              >
                Save Enquiry &amp; Generate Work ID
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* Clickable 8-Card Follow-Up Dashboard */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
        {[
          { id: 'all', label: 'Total Enquiries', count: counts.total, accent: 'border-l-[#102A43]' },
          { id: 'site_visit_pending', label: 'Site Visit Pending', count: counts.siteVisitPending, accent: 'border-l-amber-500' },
          { id: 'measurement_pending', label: 'Measurement Pending', count: counts.measurementPending, accent: 'border-l-amber-500' },
          { id: 'quotation_pending', label: 'Quotation / Tech', count: counts.quotationPending, accent: 'border-l-[#269DA5]' },
          { id: 'client_approval_pending', label: 'Client Approval', count: counts.clientApprovalPending, accent: 'border-l-amber-600' },
          { id: 'today_followups', label: "Today's Follow-Ups", count: counts.todayFollowUps, accent: 'border-l-[#269DA5]' },
          { id: 'overdue_followups', label: 'Overdue Follow-Ups', count: counts.overdueFollowUps, accent: 'border-l-red-500' },
          { id: 'confirmed_works', label: 'Confirmed Works', count: counts.confirmedWorks, accent: 'border-l-[#269DA5]' },
        ].map((kpi) => {
          const active = bucketFilter === kpi.id;
          return (
            <button
              key={kpi.id}
              type="button"
              onClick={() => setBucketFilter(kpi.id as DashboardBucketFilter)}
              className={`text-left p-3.5 rounded-xl border-l-4 transition-all ${kpi.accent} ${
                active
                  ? 'hbt-glass-teal ring-2 ring-[#269DA5]'
                  : 'hbt-glass-card hover:bg-white/85'
              }`}
            >
              <div className="text-[11px] font-bold text-slate-600 leading-tight">{kpi.label}</div>
              <div className="text-2xl font-bold text-[#102A43] mt-1">{kpi.count}</div>
            </button>
          );
        })}
      </div>

      {/* Staff-Wise Pending Work Pills */}
      {staffPendingSummary.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1 mr-1">
            <UserCheck className="w-3.5 h-3.5 text-[#269DA5]" />
            Staff Pending:
          </span>
          <button
            type="button"
            onClick={() => setStaffFilter('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
              staffFilter === 'all'
                ? 'bg-[#102A43] text-white border-[#102A43]'
                : 'hbt-glass-inner text-[#102A43]'
            }`}
          >
            All Staff
          </button>
          {staffPendingSummary.map((st) => (
            <button
              key={st.name}
              type="button"
              onClick={() => setStaffFilter(st.name === staffFilter ? 'all' : st.name)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                staffFilter === st.name
                  ? 'bg-[#269DA5] text-white border-[#269DA5]'
                  : 'hbt-glass-inner text-[#102A43] hover:bg-white'
              }`}
            >
              {st.name} ({st.count})
            </button>
          ))}
        </div>
      )}

      {/* Search & Filters + Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none z-10 absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-[#E6F6F7] border border-[#269DA5]/40 flex items-center justify-center"
              >
                <Search className="w-4 h-4 text-[#102A43]" strokeWidth={2.3} />
              </span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Work ID, Client, Phone, Site..."
                className="w-full pl-12 pr-3 py-2.5 rounded-xl border border-[#102A43]/15 bg-white/85 backdrop-blur-md text-xs font-medium text-[#102A43]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#102A43]/15 bg-white/85 backdrop-blur-md px-3 py-2.5 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All 12 Work Statuses</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
            {filteredEnquiries.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="w-6 h-6" />}
                title="No matching enquiries"
                description="Try clearing the status or staff filter, or register a new work enquiry."
              />
            ) : (
              filteredEnquiries.map((w) => {
                const active = selected?.id === w.id;
                const overdue = isOverdue(w);
                const pendingDays = daysBetween(w.last_updated_date, today);
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => handleSelectWork(w)}
                    className={`w-full text-left p-4 rounded-xl transition-all ${
                      active
                        ? 'hbt-glass-teal ring-2 ring-[#269DA5]'
                        : 'hbt-glass-card hover:bg-white/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-[#102A43]">{w.work_code}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusBadgeClasses(
                          w.current_status
                        )}`}
                      >
                        {w.current_status}
                      </span>
                    </div>
                    <div className="text-base font-bold text-[#102A43] mt-1">{w.client_name}</div>
                    <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 text-[#269DA5]" />
                        {w.contact_number}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#269DA5]" />
                        {w.site_location}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 pt-2 border-t border-slate-200/70 text-[11px]">
                      <span className="text-slate-600">
                        With: <strong className="text-[#102A43]">{w.pending_with}</strong>
                      </span>
                      <span className={`font-bold ${overdue ? 'text-red-700' : 'text-slate-600'}`}>
                        {overdue ? 'OVERDUE • ' : ''}
                        {pendingDays}d pending • Next: {formatDate(w.next_followup_date)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Selected Work Detail + Tabs */}
        <div className="lg:col-span-7">
          {!selected ? (
            <EmptyState
              icon={<ClipboardList className="w-6 h-6" />}
              title="Select a Work Enquiry"
              description="Click any Work ID on the left to update follow-ups, site inspection, uploads, or confirm work."
            />
          ) : (
            <Card
              title={`${selected.work_code} — ${selected.client_name}`}
              subtitle={`${selected.work_category} • ${selected.site_location} • Enquiry: ${formatDate(
                selected.enquiry_date
              )}`}
              action={
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${getStatusBadgeClasses(
                    selected.current_status
                  )}`}
                >
                  {selected.current_status}
                </span>
              }
            >
              {/* Quick Work Confirmation / Active Project Link Banner */}
              <div className="mb-4 p-3.5 rounded-xl hbt-glass-teal flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#102A43]">
                  <div>
                    Pending Days: <strong>{daysBetween(selected.last_updated_date, today)} day(s)</strong> •
                    Last Updated: <strong>{formatDate(selected.last_updated_date)}</strong>
                  </div>
                  <div className="text-slate-600 mt-0.5">{selected.work_description}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selected.converted_project_id ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('customers_projects', selected.converted_customer_id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#102A43] text-white text-xs font-bold"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#80DCCC]" />
                      Open Active Project
                    </button>
                  ) : (
                    <>
                      {canTechApprove && selected.current_status === 'Technical Approval Pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateWorkEnquiry({
                              id: selected.id,
                              statusTo: 'Quotation Pending',
                              actionSummary: 'Engineer Technical Review Approved',
                              notes: 'Cleared for Cost Estimation & Quotation.',
                              patch: {
                                pending_reason: 'Ready for Cost Estimator quotation',
                                next_action_required: 'Prepare and send quotation to client',
                              },
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#102A43] text-white text-xs font-bold"
                        >
                          <ShieldCheck className="w-4 h-4 text-[#80DCCC]" />
                          Approve Technical Review
                        </button>
                      )}
                      {canConfirmWork && !TERMINAL_STATUSES.has(selected.current_status) && (
                        <button
                          type="button"
                          onClick={() => setTransferTarget(selected)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white text-xs font-bold"
                        >
                          <ArrowRightCircle className="w-4 h-4" />
                          Confirm Work &amp; Transfer to Project
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Detail Tabs */}
              <div className="flex flex-wrap gap-2 pb-4 mb-4 border-b border-slate-200/70">
                {[
                  { id: 'followup', label: 'Follow-Up & Status', icon: Clock },
                  { id: 'inspection', label: 'Site Inspection & Uploads', icon: Camera },
                  { id: 'timeline', label: `Activity Timeline (${selectedTimeline.length})`, icon: History },
                ].map((tb) => {
                  const Icon = tb.icon;
                  const active = detailTab === tb.id;
                  return (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() => setDetailTab(tb.id as 'followup' | 'inspection' | 'timeline')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                        active
                          ? 'bg-[#269DA5] text-white border-[#269DA5]'
                          : 'hbt-glass-inner text-[#102A43] hover:bg-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tb.label}
                    </button>
                  );
                })}
              </div>

              {/* Tab 1: Follow-Up & Status Update */}
              {detailTab === 'followup' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await updateWorkEnquiry({
                      id: selected.id,
                      statusTo: updStatus,
                      actionSummary: `Updated Follow-Up (${updStatus})`,
                      notes: updNotes || updReason,
                      patch: {
                        pending_reason: updReason,
                        pending_with: updPendingWith,
                        next_followup_date: updNextDate,
                        next_action_required: updNextAction,
                      },
                    });
                    setUpdNotes('');
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-[#102A43] mb-1">Update Work Status</label>
                      <select
                        value={updStatus}
                        onChange={(e) => setUpdStatus(e.target.value as WorkFollowUpStatus)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
                      >
                        {ALL_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#102A43] mb-1">
                        Pending With (Responsible Staff)
                      </label>
                      <select
                        value={updPendingWith}
                        onChange={(e) => setUpdPendingWith(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
                      >
                        {state.profiles.map((prof) => (
                          <option key={prof.id} value={prof.full_name}>
                            {prof.full_name} ({prof.role.replace('_', ' ')})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#102A43] mb-1">Next Follow-Up Date</label>
                      <input
                        type="date"
                        value={updNextDate}
                        onChange={(e) => setUpdNextDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#102A43] mb-1">Next Action Required</label>
                      <input
                        type="text"
                        value={updNextAction}
                        onChange={(e) => setUpdNextAction(e.target.value)}
                        placeholder="e.g. Send revised quotation"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#102A43] mb-1">Pending Reason</label>
                      <input
                        type="text"
                        value={updReason}
                        onChange={(e) => setUpdReason(e.target.value)}
                        placeholder="Why is it pending right now?"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#102A43] mb-1">
                        Update Note (Logged in Timeline under {selected.work_code})
                      </label>
                      <textarea
                        rows={2}
                        value={updNotes}
                        onChange={(e) => setUpdNotes(e.target.value)}
                        placeholder="Call summary, client feedback, or site remark..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white text-sm font-bold"
                    >
                      Save Follow-Up Update
                    </button>
                  </div>
                </form>
              )}

              {/* Tab 2: Site Inspection & Documents */}
              {detailTab === 'inspection' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-[#102A43] mb-1">Site Visit Date</label>
                      <input
                        type="date"
                        value={inspDate}
                        onChange={(e) => setInspDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#102A43] mb-1">Measurement Summary</label>
                      <input
                        type="text"
                        value={measSummary}
                        onChange={(e) => setMeasSummary(e.target.value)}
                        placeholder="e.g. 40ft x 60ft plot, 2,200 sq.ft built-up"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#102A43] mb-1">Site Inspection Notes</label>
                      <textarea
                        rows={2}
                        value={inspNotes}
                        onChange={(e) => setInspNotes(e.target.value)}
                        placeholder="Soil condition, road access, water/EB availability..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#102A43] mb-1">
                        Additional Work Instructions
                      </label>
                      <input
                        type="text"
                        value={addlInstr}
                        onChange={(e) => setAddlInstr(e.target.value)}
                        placeholder="Special client requirements, elevation or compound instructions..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateWorkEnquiry({
                          id: selected.id,
                          actionSummary: 'Saved Site Inspection & Measurement Notes',
                          notes: inspNotes || measSummary,
                          patch: {
                            site_visit_date: inspDate,
                            site_inspection_notes: inspNotes,
                            measurement_summary: measSummary,
                            additional_instructions: addlInstr,
                          },
                        })
                      }
                      className="px-4 py-2.5 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white text-xs font-bold"
                    >
                      Save Inspection Notes
                    </button>

                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl hbt-glass-inner hover:bg-white text-xs font-bold text-[#102A43] cursor-pointer">
                      <Camera className="w-4 h-4 text-[#269DA5]" />
                      Upload Site Photo
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const url = await uploadToStorage('photos', f);
                          await updateWorkEnquiry({
                            id: selected.id,
                            actionSummary: `Uploaded Site Photo (${f.name})`,
                            patch: { site_photos: [...(selected.site_photos || []), url] },
                          });
                        }}
                      />
                    </label>

                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl hbt-glass-inner hover:bg-white text-xs font-bold text-[#102A43] cursor-pointer">
                      <Upload className="w-4 h-4 text-[#269DA5]" />
                      Upload Measurement Sheet
                      <input
                        type="file"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const url = await uploadToStorage('documents', f);
                          await updateWorkEnquiry({
                            id: selected.id,
                            statusTo: 'Measurement Completed',
                            actionSummary: `Uploaded Measurement Sheet (${f.name})`,
                            patch: { measurement_doc_url: url },
                          });
                        }}
                      />
                    </label>

                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl hbt-glass-inner hover:bg-white text-xs font-bold text-[#102A43] cursor-pointer">
                      <Upload className="w-4 h-4 text-[#102A43]" />
                      Upload Quotation PDF
                      <input
                        type="file"
                        accept=".pdf"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const url = await uploadToStorage('documents', f);
                          await updateWorkEnquiry({
                            id: selected.id,
                            statusTo: 'Quotation Sent',
                            actionSummary: `Uploaded & Sent Quotation PDF (${f.name})`,
                            patch: { quotation_pdf_url: url },
                          });
                        }}
                      />
                    </label>
                  </div>

                  {/* Attached Documents & Photos Preview */}
                  {(selected.measurement_doc_url || selected.quotation_pdf_url) && (
                    <div className="flex flex-wrap gap-3 text-xs pt-1">
                      {selected.measurement_doc_url && (
                        <a
                          href={selected.measurement_doc_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-lg hbt-glass-teal font-semibold text-[#102A43]"
                        >
                          View Measurement Sheet
                        </a>
                      )}
                      {selected.quotation_pdf_url && (
                        <a
                          href={selected.quotation_pdf_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-lg hbt-glass-teal font-semibold text-[#102A43]"
                        >
                          View Uploaded Quotation PDF
                        </a>
                      )}
                    </div>
                  )}

                  {selected.site_photos && selected.site_photos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                      {selected.site_photos.map((url, idx) => (
                        <img
                          key={`${selected.id}-ph-${idx}`}
                          src={url}
                          alt={`Site ${idx + 1}`}
                          className="w-full h-24 object-cover rounded-xl border border-slate-200"
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: Activity Timeline */}
              {detailTab === 'timeline' && (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {selectedTimeline.length === 0 ? (
                    <p className="text-sm text-slate-500">No timeline updates logged yet.</p>
                  ) : (
                    selectedTimeline.map((act) => (
                      <div key={act.id} className="p-3.5 rounded-xl hbt-glass-inner space-y-1 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#102A43]">{act.action_summary}</span>
                          <span className="text-slate-500">
                            {new Date(act.created_at).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <div className="text-slate-600">
                          Updated by <strong>{act.actor_name}</strong> ({act.actor_role.replace('_', ' ')})
                          {act.status_from ? ` • ${act.status_from} → ${act.status_to}` : ` • Status: ${act.status_to}`}
                        </div>
                        {act.notes && <div className="text-[#102A43] pt-0.5">{act.notes}</div>}
                      </div>
                    ))
                  )}
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      {/* Confirm Work & Transfer Modal */}
      <ConfirmModal
        open={Boolean(transferTarget)}
        title="Confirm Work & Transfer to Active Project?"
        message="This will automatically register the customer (or reuse matching phone) and create an Active Project in HBT ONE without re-entering any client or site details."
        details={
          transferTarget
            ? [
                { label: 'Work ID', value: transferTarget.work_code },
                { label: 'Client Name', value: transferTarget.client_name },
                { label: 'Site Location', value: transferTarget.site_location },
                { label: 'Work Category', value: transferTarget.work_category },
              ]
            : []
        }
        confirmLabel="Confirm & Create Active Project"
        onConfirm={async () => {
          if (transferTarget) {
            await confirmAndTransferWorkEnquiry({
              workEnquiryId: transferTarget.id,
              contractValue: Number(transferBudget || 0),
              builtUpSqft: Number(transferSqft || 0),
            });
          }
          setTransferTarget(null);
        }}
        onCancel={() => setTransferTarget(null)}
      />

      {transferTarget && (
        <div className="fixed bottom-4 right-4 z-[60] max-w-xs w-full bg-white/95 backdrop-blur-xl border border-[#269DA5]/40 rounded-xl shadow-xl p-4 space-y-2">
          <div className="text-xs font-bold text-[#102A43]">Optional Initial Project Estimates</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500">Contract Value (₹)</label>
              <input
                type="number"
                value={transferBudget}
                onChange={(e) => setTransferBudget(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500">Built-up (sq.ft)</label>
              <input
                type="number"
                value={transferSqft}
                onChange={(e) => setTransferSqft(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
