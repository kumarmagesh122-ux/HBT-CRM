import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { CRMProvider, useCRM } from './context/CRMContext';
import { NavSection } from './types/hbt';
import { AppShell } from './components/layout/AppShell';
import { DashboardView } from './components/dashboard/DashboardView';
import { WorkFollowUpView } from './components/followup/WorkFollowUpView';
import { CustomersProjectsView } from './components/customers/CustomersProjectsView';
import { ConstructionEstimator } from './components/customers/ConstructionEstimator';
import { AccountsPaymentsView } from './components/accounts/AccountsPaymentsView';
import { SiteOperationsView } from './components/site/SiteOperationsView';
import { MaterialsLabourView } from './components/materials/MaterialsLabourView';
import { ReportsDocumentsView } from './components/reports/ReportsDocumentsView';
import { SettingsView } from './components/settings/SettingsView';

const SupabaseLoginGate: React.FC = () => {
  const { signInWithSupabase, signUpWithSupabase } = useCRM();
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    if (authMode === 'signin') {
      const err = await signInWithSupabase(email, password);
      if (err) setError(err);
    } else {
      const err = await signUpWithSupabase(email, password, fullName);
      if (err) {
        setError(err);
      } else {
        setNotice('Account created! If email confirmation is enabled in Supabase, check your inbox before signing in.');
      }
    }
    setSubmitting(false);
  };

  return (
    <div
      className="relative min-h-screen bg-[#102A43] flex items-center justify-center p-4 overflow-hidden"
      style={{
        backgroundImage:
          'radial-gradient(circle at 20% 20%, rgba(38, 157, 165, 0.25), transparent 45%), radial-gradient(circle at 80% 80%, rgba(198, 154, 50, 0.14), transparent 45%)',
      }}
    >
      <img
        src="/brand/hbt-mark-watermark.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute w-[420px] h-[420px] object-contain opacity-[0.07]"
      />
      <div className="relative z-10 max-w-md w-full bg-white/85 backdrop-blur-xl border border-white/50 rounded-2xl shadow-2xl p-7 space-y-5">
        <div className="space-y-2 text-center">
          <img
            src="/brand/hbt-logo.png"
            alt="HARISHH BUILD TECH — SOUMIYA CONSTRUCTION"
            className="h-14 mx-auto object-contain"
          />
          <p className="text-xs font-semibold uppercase tracking-wider text-[#269DA5]">
            HBT ONE — Construction CRM &amp; Site Management
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-[#F5F7F9] p-1 border border-slate-200 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setAuthMode('signin');
              setError(null);
            }}
            className={`py-2 rounded-lg transition-colors ${
              authMode === 'signin' ? 'bg-[#102A43] text-white' : 'text-[#102A43]'
            }`}
          >
            Staff Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('signup');
              setError(null);
            }}
            className={`py-2 rounded-lg transition-colors ${
              authMode === 'signup' ? 'bg-[#269DA5] text-white' : 'text-[#102A43]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {authMode === 'signup' && (
            <div>
              <label className="block text-sm font-semibold text-[#102A43] mb-1">Full Name</label>
              <input
                required
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Harishh Kumar"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
          )}
          <div>
            <label className="block text-sm font-semibold text-[#102A43] mb-1">Staff Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#102A43] mb-1">Password</label>
            <input
              required
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>
          {error && <div className="text-xs font-semibold text-red-600">{error}</div>}
          {notice && (
            <div className="text-xs font-semibold text-[#146C73] bg-[#E6F6F7] border border-[#A7E1E5] rounded-lg p-2.5">
              {notice}
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Lock className="w-4 h-4" />
            {submitting
              ? 'Please wait...'
              : authMode === 'signin'
              ? 'Sign In to HBT ONE'
              : 'Create HBT ONE Account'}
          </button>
        </form>
      </div>
    </div>
  );
};

const MainRouter: React.FC = () => {
  const { isLiveSupabase, authEmail, isLoading, canAccessSection } = useCRM();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [contextId, setContextId] = useState<string | undefined>(undefined);
  const [subTab, setSubTab] = useState<string | undefined>(undefined);

  const handleNavigate = (section: NavSection, ctxId?: string, sTab?: string) => {
    const allowed = canAccessSection(section);
    setActiveSection(allowed ? section : 'dashboard');
    setContextId(ctxId);
    setSubTab(sTab);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5F7F9] flex items-center justify-center text-sm font-semibold text-[#102A43]">
        Loading HBT ONE...
      </div>
    );
  }

  if (isLiveSupabase && !authEmail) {
    return <SupabaseLoginGate />;
  }

  const effectiveSection = canAccessSection(activeSection) ? activeSection : 'dashboard';

  return (
    <AppShell activeSection={effectiveSection} onNavigate={handleNavigate}>
      {effectiveSection === 'dashboard' && <DashboardView onNavigate={handleNavigate} />}
      {effectiveSection === 'work_followup' && <WorkFollowUpView onNavigate={handleNavigate} />}
      {effectiveSection === 'customers_projects' && (
        <CustomersProjectsView key={`${contextId}-${subTab}`} initialCustomerId={contextId} initialSubTab={subTab} />
      )}
      {effectiveSection === 'cost_estimator' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-bold text-[#102A43]">Cost Estimator</h1>
            <p className="text-sm text-slate-600">
              HARISHH BUILD TECH 6-step quotation builder with revision tracking &amp; PDF export
            </p>
          </div>
          <ConstructionEstimator initialCustomerId={contextId} />
        </div>
      )}
      {effectiveSection === 'accounts_payments' && (
        <AccountsPaymentsView key={subTab} initialSubTab={subTab} />
      )}
      {effectiveSection === 'site_operations' && (
        <SiteOperationsView key={contextId} initialProjectId={contextId} />
      )}
      {effectiveSection === 'materials_labour' && (
        <MaterialsLabourView key={`${contextId}-${subTab}`} initialProjectId={contextId} initialSubTab={subTab} />
      )}
      {effectiveSection === 'reports_documents' && <ReportsDocumentsView />}
      {effectiveSection === 'settings' && <SettingsView />}
    </AppShell>
  );
};

export default function App() {
  return (
    <CRMProvider>
      <MainRouter />
    </CRMProvider>
  );
}
