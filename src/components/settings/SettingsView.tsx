import React from 'react';
import { Database, Languages, Shield, RotateCcw, History, Download } from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { ROLE_LABELS } from '../../i18n/translations';
import { UserRole } from '../../types/hbt';
import { formatDate } from '../../lib/format';
import { exportTempDbToSupabaseSQL } from '../../lib/supabaseExport';
import { Card } from '../ui/CommonUI';

export const SettingsView: React.FC = () => {
  const {
    state,
    currentUser,
    language,
    setLanguage,
    isLiveSupabase,
    updateStaffRole,
    resetPreviewData,
  } = useCRM();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#102A43]">Settings & Administration</h1>
        <p className="text-sm text-slate-600">
          Language preferences, Supabase backend status, role permissions & financial audit logs
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Language & Display" subtitle="Switch between English and Tamil (தமிழ்)">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`flex-1 py-3 px-4 rounded-xl border font-semibold text-sm inline-flex items-center justify-center gap-2 ${
                language === 'en'
                  ? 'bg-[#269DA5] text-white border-[#269DA5]'
                  : 'hbt-glass-inner text-[#102A43]'
              }`}
            >
              <Languages className="w-4 h-4" />
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ta')}
              className={`flex-1 py-3 px-4 rounded-xl border font-semibold text-sm inline-flex items-center justify-center gap-2 ${
                language === 'ta'
                  ? 'bg-[#269DA5] text-white border-[#269DA5]'
                  : 'hbt-glass-inner text-[#102A43]'
              }`}
            >
              <Languages className="w-4 h-4" />
              தமிழ் (Tamil)
            </button>
          </div>
        </Card>

        <Card title="Database Status & Future Supabase Migration" subtitle="Persistent Temporary Local DB (IndexedDB) ready for future Supabase cutover">
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2 font-semibold">
              <Database className="w-5 h-5 text-[#269DA5]" />
              {isLiveSupabase
                ? 'Connected to Live Supabase PostgreSQL + Row Level Security'
                : 'Active: Persistent Temporary Local Database (IndexedDB)'}
            </div>
            {!isLiveSupabase && (
              <div className="p-3.5 rounded-xl hbt-glass-inner border border-slate-200 text-xs text-slate-700 space-y-2.5">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-white/75">
                    <div className="font-bold text-[#102A43] text-sm">{state.customers.length}</div>
                    <div className="text-[11px] text-slate-500">Customers</div>
                  </div>
                  <div className="p-2 rounded-lg bg-white/75">
                    <div className="font-bold text-[#269DA5] text-sm">{state.payments.length}</div>
                    <div className="text-[11px] text-slate-500">Payments</div>
                  </div>
                  <div className="p-2 rounded-lg bg-white/75">
                    <div className="font-bold text-[#102A43] text-sm">{state.workEnquiries.length}</div>
                    <div className="text-[11px] text-slate-500">Enquiries</div>
                  </div>
                </div>
                <p>
                  All entries, signatures, photos &amp; follow-ups are saved persistently in your browser&apos;s IndexedDB
                  database right now. Whenever you are ready to switch to <strong>Supabase</strong> in the future:
                  run <code className="px-1.5 py-0.5 rounded bg-white border">supabase/SETUP_ALL.sql</code>, export
                  your current records below, and add your keys to <code className="px-1.5 py-0.5 rounded bg-white border">.env</code>.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => exportTempDbToSupabaseSQL(state)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#269DA5] hover:bg-[#1E7F86] text-white font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export SQL Seed for Future Supabase
                  </button>
                  <button
                    type="button"
                    onClick={resetPreviewData}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:text-red-600"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Temporary DB
                  </button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Role Permissions Matrix */}
      <Card title="Team Staff & Role Permissions" subtitle="Enforced in Supabase RLS and navigation visibility">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F5F7F9] border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-3 py-3">Staff Member</th>
                <th className="px-3 py-3">Email / Phone</th>
                <th className="px-3 py-3">Assigned Role</th>
                <th className="px-3 py-3">Responsibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.profiles.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-3 font-semibold text-[#102A43]">{p.full_name}</td>
                  <td className="px-3 py-3 text-xs text-slate-600">
                    {p.email}
                    <div>{p.phone}</div>
                  </td>
                  <td className="px-3 py-3">
                    {currentUser.role === 'management' ? (
                      <select
                        value={p.role}
                        onChange={(e) => updateStaffRole(p.id, e.target.value as UserRole, p.is_active)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                      >
                        {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r][language]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold">
                        <Shield className="w-3.5 h-3.5 text-[#269DA5]" />
                        {ROLE_LABELS[p.role][language]}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-600">
                    {language === 'ta' ? ROLE_LABELS[p.role].descTa : ROLE_LABELS[p.role].descEn}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Audit Log Viewer */}
      {['management', 'accountant'].includes(currentUser.role) && (
        <Card title="Immutable Financial & Operational Audit Trail" subtitle="Latest verified actions">
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {state.auditLogs.map((log) => (
              <div key={log.id} className="p-3 rounded-xl hbt-glass-inner text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-[#269DA5]">{log.action}</span>{' '}
                  <span className="font-semibold text-[#102A43]">({log.record_id})</span>
                  <div className="text-slate-600 mt-0.5">{log.details}</div>
                  {log.reason && <div className="text-red-700 mt-0.5">Reason: {log.reason}</div>}
                </div>
                <div className="text-right text-slate-500">
                  <div className="font-semibold">{log.actor_name}</div>
                  <div className="inline-flex items-center gap-1">
                    <History className="w-3 h-3" />
                    {formatDate(log.created_at)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
