import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  MessageCircle,
  Minus,
  Plus,
  AlertTriangle,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { t } from '../../i18n/translations';
import { buildWhatsAppUrl, formatDate, todayISO, useAutoSaveDraft } from '../../lib/format';
import { uploadToStorage } from '../../lib/supabase';
import { Card, StatusBadge } from '../ui/CommonUI';

const WORK_STAGES = [
  'Excavation & Footing',
  'Plinth & Basement',
  'Column & Beam Shuttering',
  'Roof Slab Casting',
  'Brickwork & Plastering',
  'Electrical & Plumbing',
  'Flooring & Painting',
  'Final Handover Finishing',
];

const QUICK_WORK_PRESETS = [
  'Concrete curing completed',
  'Brickwork & masonry in progress',
  'Steel bar bending & tying',
  'Shuttering & centering erected',
  'Plumbing & electrical wall chasing',
  'Plastering & wall putty work',
];

export const SiteOperationsView: React.FC<{ initialProjectId?: string }> = ({ initialProjectId }) => {
  const {
    state,
    currentUser,
    language,
    visibleProjects,
    submitSiteReport,
    approveSiteReport,
    addProjectPhoto,
    addMaterialRequest,
  } = useCRM();

  const defaultProjId = initialProjectId || visibleProjects[0]?.id || '';
  const { value: form, setValue: setForm, lastSavedAt, clearDraft } = useAutoSaveDraft('site_daily_report', {
    projectId: defaultProjId,
    reportDate: todayISO(),
    workStage: WORK_STAGES[4],
    workCompleted: '',
    pendingWork: '',
    labourPresentCount: 12,
    materialId: '',
    materialQty: 0,
    weather: 'Clear',
    isDelayed: false,
    delayReason: '',
  });

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);

  const selectedProject = visibleProjects.find((p) => p.id === form.projectId) || visibleProjects[0];

  const handleTogglePreset = (preset: string) => {
    setForm((prev) => {
      const current = prev.workCompleted.trim();
      if (current.includes(preset)) return prev;
      return { ...prev, workCompleted: current ? `${current}; ${preset}` : preset };
    });
  };

  const handlePhotoCapture = async (file: File) => {
    if (!selectedProject) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadToStorage('photos', file);
      await addProjectPhoto({
        project_id: selectedProject.id,
        photo_url: url,
        caption: `${form.workStage} — ${form.reportDate}`,
        stage: form.workStage,
        taken_at: new Date().toISOString(),
        uploaded_by: currentUser.full_name,
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    const mat = state.materials.find((m) => m.id === form.materialId);
    const matText = mat && form.materialQty > 0 ? `${form.materialQty} ${mat.unit} ${mat.name}` : 'None';

    const report = await submitSiteReport({
      project_id: selectedProject.id,
      report_date: form.reportDate,
      work_stage: form.workStage,
      work_completed: form.workCompleted || 'Routine site progress completed.',
      pending_work: form.pendingWork || 'Continue next scheduled phase.',
      labour_present_count: form.labourPresentCount,
      material_needed: matText,
      weather: form.weather,
      is_delayed: form.isDelayed,
      delay_reason: form.isDelayed ? form.delayReason : '',
      status: 'Pending',
      submitted_by: currentUser.full_name,
    });

    if (mat && form.materialQty > 0) {
      await addMaterialRequest({
        project_id: selectedProject.id,
        material_id: mat.id,
        quantity: Number(form.materialQty),
        urgency: 'Normal',
        needed_by: todayISO(),
        status: 'Pending',
        requested_by: currentUser.full_name,
        notes: `Requested via Daily Report ${report.report_code}`,
      });
    }

    setSubmittedCode(report.report_code);
    clearDraft();
  };

  const projectReports = state.siteReports.filter((r) =>
    visibleProjects.some((vp) => vp.id === r.project_id)
  );
  const projectPhotos = state.projectPhotos.filter((ph) =>
    visibleProjects.some((vp) => vp.id === ph.project_id)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#102A43]">Site Operations</h1>
          <p className="text-sm text-slate-600">
            Mobile-friendly daily work updates, quick taps, camera photo upload & closing reports
          </p>
        </div>
        {lastSavedAt && <span className="text-xs text-slate-500">Draft saved {lastSavedAt}</span>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Closing Report Form (Minimal Typing) */}
        <div className="lg:col-span-7">
          <Card title="Daily Site Closing Report" subtitle="Tap quick presets or adjust counters — takes under 30 seconds">
            <form onSubmit={handleSubmitReport} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-[#102A43] mb-1">Assigned Site *</label>
                  <select
                    value={selectedProject?.id || ''}
                    onChange={(e) => setForm((p) => ({ ...p, projectId: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm font-semibold"
                  >
                    {visibleProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project_code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#102A43] mb-1">Work Stage</label>
                  <select
                    value={form.workStage}
                    onChange={(e) => setForm((p) => ({ ...p, workStage: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm font-semibold"
                  >
                    {WORK_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quick Tap Presets */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                  Quick-Tap Today&apos;s Completed Work
                </label>
                <div className="flex flex-wrap gap-2 mb-2.5">
                  {QUICK_WORK_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleTogglePreset(preset)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F5F7F9] hover:bg-[#F0FAFB] hover:border-[#269DA5] text-xs font-semibold text-[#102A43]"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={form.workCompleted}
                  onChange={(e) => setForm((p) => ({ ...p, workCompleted: e.target.value }))}
                  placeholder="Work completed today..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-[#102A43] mb-1">Pending Work / Tomorrow Plan</label>
                  <input
                    type="text"
                    value={form.pendingWork}
                    onChange={(e) => setForm((p) => ({ ...p, pendingWork: e.target.value }))}
                    placeholder="Optional note..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#102A43] mb-1">Workers Present Today</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, labourPresentCount: Math.max(0, p.labourPresentCount - 1) }))}
                      className="p-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <div className="flex-1 text-center py-2.5 rounded-xl border border-slate-300 bg-[#F5F7F9] text-lg font-bold">
                      {form.labourPresentCount}
                    </div>
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, labourPresentCount: p.labourPresentCount + 1 }))}
                      className="p-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Material Request */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl hbt-glass-inner border border-slate-200">
                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1">Material Needed (Optional)</label>
                  <select
                    value={form.materialId}
                    onChange={(e) => setForm((p) => ({ ...p, materialId: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="">No material request needed</option>
                    {state.materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1">Quantity Needed</label>
                  <input
                    type="number"
                    min={0}
                    value={form.materialQty}
                    onChange={(e) => setForm((p) => ({ ...p, materialQty: Number(e.target.value) }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              {/* Weather & Delay Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1">Site Weather</label>
                  <select
                    value={form.weather}
                    onChange={(e) => setForm((p) => ({ ...p, weather: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="Clear">Clear / Sunny</option>
                    <option value="Cloudy">Cloudy</option>
                    <option value="Rainy (Work Paused)">Rainy (Work Paused)</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="w-full flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-300 bg-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isDelayed}
                      onChange={(e) => setForm((p) => ({ ...p, isDelayed: e.target.checked }))}
                      className="w-4 h-4 accent-red-600"
                    />
                    <span className="text-sm font-semibold text-[#102A43]">Flag Site Delay / Issue</span>
                  </label>
                </div>
              </div>

              {form.isDelayed && (
                <div>
                  <label className="block text-xs font-bold text-red-700 mb-1">Delay Reason</label>
                  <select
                    value={form.delayReason}
                    onChange={(e) => setForm((p) => ({ ...p, delayReason: e.target.value }))}
                    className="w-full rounded-xl border border-red-300 bg-red-50/40 px-3 py-2.5 text-sm"
                  >
                    <option value="Material delivery delayed">Material delivery delayed</option>
                    <option value="Heavy rain / Weather">Heavy rain / Weather</option>
                    <option value="Labour shortage">Labour shortage</option>
                    <option value="Drawing / Client approval pending">Drawing / Client approval pending</option>
                  </select>
                </div>
              )}

              {/* Camera Photo Upload + Submit */}
              <div className="flex flex-wrap gap-3 pt-2">
                <label className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-[#269DA5] bg-[#F0FAFB] text-[#269DA5] font-bold text-sm cursor-pointer">
                  <Camera className="w-5 h-5" />
                  {uploadingPhoto ? 'Uploading...' : t(language, 'sup_takePhoto')}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePhotoCapture(f);
                    }}
                  />
                </label>

                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white font-bold text-base shadow-sm"
                >
                  <ClipboardCheck className="w-5 h-5" />
                  {t(language, 'sup_submitReport')}
                </button>
              </div>

              {submittedCode && (
                <div className="p-3.5 rounded-xl hbt-glass-teal flex items-center justify-between gap-2 text-sm">
                  <span className="inline-flex items-center gap-2 font-bold text-[#269DA5]">
                    <CheckCircle2 className="w-5 h-5" />
                    Report {submittedCode} Submitted!
                  </span>
                  <a
                    href={buildWhatsAppUrl(
                      '',
                      `HBT ONE Daily Site Report (${submittedCode})\nSite: ${selectedProject?.name}\nStage: ${form.workStage}\nLabour: ${form.labourPresentCount}\nWork: ${form.workCompleted}`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold"
                  >
                    <MessageCircle className="w-4 h-4 text-[#269DA5]" />
                    Share WhatsApp
                  </a>
                </div>
              )}
            </form>
          </Card>
        </div>

        {/* Recent Reports & Site Photos */}
        <div className="lg:col-span-5 space-y-6">
          <Card title="Recent Daily Site Reports">
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {projectReports.map((rep) => {
                const proj = state.projects.find((p) => p.id === rep.project_id);
                return (
                  <div key={rep.id} className="p-3.5 rounded-xl hbt-glass-inner space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-slate-500">
                        {rep.report_code} • {formatDate(rep.report_date)}
                      </span>
                      <StatusBadge status={rep.status} language={language} />
                    </div>
                    <div className="font-bold text-sm text-[#102A43]">
                      {proj?.name} — {rep.work_stage}
                    </div>
                    <p className="text-xs text-slate-600">{rep.work_completed}</p>
                    {rep.is_delayed && (
                      <div className="text-xs text-red-700 font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Delay: {rep.delay_reason}
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
                      <span>Workers: {rep.labour_present_count} • By {rep.submitted_by}</span>
                      {rep.status === 'Pending' && ['management', 'project_manager'].includes(currentUser.role) && (
                        <button
                          type="button"
                          onClick={() => approveSiteReport(rep.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#269DA5] text-white font-semibold"
                        >
                          Approve
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card title="Site Photo Log" subtitle={`${projectPhotos.length} uploaded photographs`}>
            {projectPhotos.length === 0 ? (
              <p className="text-sm text-slate-500">Use &quot;Take / Upload Site Photo&quot; to attach progress photos.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {projectPhotos.map((ph) => (
                  <div key={ph.id} className="rounded-xl border border-slate-200 overflow-hidden">
                    <img src={ph.photo_url} alt={ph.caption} className="w-full h-28 object-cover" />
                    <div className="p-2 text-[11px]">
                      <div className="font-semibold truncate">{ph.stage}</div>
                      <div className="text-slate-500">{formatDate(ph.taken_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
