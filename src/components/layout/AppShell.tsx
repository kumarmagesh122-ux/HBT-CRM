import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  Calculator,
  Wallet,
  HardHat,
  Package,
  FileBarChart2,
  Settings,
  Search,
  Bell,
  Menu,
  X,
  Languages,
  ChevronRight,
  Database,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { NavSection, UserRole } from '../../types/hbt';
import { ROLE_LABELS, t } from '../../i18n/translations';
import { formatINR } from '../../lib/format';

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection, contextId?: string, subTab?: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  group: 'core' | 'operations' | 'admin';
  labelKey:
    | 'nav_dashboard'
    | 'nav_work_followup'
    | 'nav_customers_projects'
    | 'nav_cost_estimator'
    | 'nav_accounts_payments'
    | 'nav_site_operations'
    | 'nav_materials_labour'
    | 'nav_reports_documents'
    | 'nav_settings';
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', group: 'core', labelKey: 'nav_dashboard', icon: LayoutDashboard },
  { id: 'work_followup', group: 'core', labelKey: 'nav_work_followup', icon: ClipboardList },
  { id: 'customers_projects', group: 'core', labelKey: 'nav_customers_projects', icon: Users },
  { id: 'cost_estimator', group: 'core', labelKey: 'nav_cost_estimator', icon: Calculator },
  { id: 'accounts_payments', group: 'operations', labelKey: 'nav_accounts_payments', icon: Wallet },
  { id: 'site_operations', group: 'operations', labelKey: 'nav_site_operations', icon: HardHat },
  { id: 'materials_labour', group: 'operations', labelKey: 'nav_materials_labour', icon: Package },
  { id: 'reports_documents', group: 'admin', labelKey: 'nav_reports_documents', icon: FileBarChart2 },
  { id: 'settings', group: 'admin', labelKey: 'nav_settings', icon: Settings },
];

const GROUP_LABELS: Record<'core' | 'operations' | 'admin', { en: string; ta: string }> = {
  core: { en: 'Workspace', ta: 'முதன்மை' },
  operations: { en: 'Finance & Site', ta: 'நிதி & தளம்' },
  admin: { en: 'System', ta: 'அமைப்பு' },
};

export const AppShell: React.FC<AppShellProps> = ({ activeSection, onNavigate, children }) => {
  const {
    state,
    currentUser,
    language,
    setLanguage,
    isLiveSupabase,
    authEmail,
    signOutSupabase,
    switchPreviewRole,
    canAccessSection,
    notifications,
  } = useCRM();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const visibleNav = NAV_ITEMS.filter((item) => canAccessSection(item.id));

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      id: string;
      badge: string;
      title: string;
      subtitle: string;
      section: NavSection;
      contextId?: string;
    }> = [];

    if (canAccessSection('customers_projects')) {
      state.customers
        .filter((c) => c.name.toLowerCase().includes(q) || c.customer_code.toLowerCase().includes(q) || c.phone.includes(q))
        .slice(0, 4)
        .forEach((c) =>
          results.push({
            id: `c-${c.id}`,
            badge: c.customer_code,
            title: c.name,
            subtitle: `${c.phone} • ${c.city}`,
            section: 'customers_projects',
            contextId: c.id,
          })
        );

      state.projects
        .filter((p) => p.name.toLowerCase().includes(q) || p.project_code.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((p) =>
          results.push({
            id: `p-${p.id}`,
            badge: p.project_code,
            title: p.name,
            subtitle: p.site_address,
            section: 'customers_projects',
            contextId: p.customer_id,
          })
        );
    }

    if (canAccessSection('accounts_payments')) {
      state.payments
        .filter((pay) => pay.receipt_code.toLowerCase().includes(q) || pay.payer_name.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((pay) =>
          results.push({
            id: `pay-${pay.id}`,
            badge: pay.receipt_code,
            title: `${pay.payer_name} — ${formatINR(pay.amount)}`,
            subtitle: `${pay.payment_method} • ${pay.payment_date}`,
            section: 'accounts_payments',
          })
        );
    }

    if (canAccessSection('work_followup')) {
      state.workEnquiries
        .filter(
          (w) =>
            w.work_code.toLowerCase().includes(q) ||
            w.client_name.toLowerCase().includes(q) ||
            w.contact_number.includes(q) ||
            w.site_location.toLowerCase().includes(q)
        )
        .slice(0, 4)
        .forEach((w) =>
          results.push({
            id: `wrk-${w.id}`,
            badge: w.work_code,
            title: `${w.client_name} (${w.current_status})`,
            subtitle: `${w.site_location} • Pending with ${w.pending_with}`,
            section: 'work_followup',
          })
        );
    }

    return results;
  }, [searchQuery, state.customers, state.projects, state.payments, state.workEnquiries, currentUser.role]);

  return (
    <div className="min-h-screen flex hbt-ambient-bg text-[#102A43]">
      {/* Desktop Deep Navy Frosted Sidebar */}
      <aside
        className={`relative hidden lg:flex lg:flex-col hbt-glass-navy text-white sticky top-0 h-screen z-20 overflow-hidden transition-[width] duration-200 ${
          sidebarCollapsed ? 'lg:w-20' : 'lg:w-72'
        }`}
      >
        {/* Subtle internal glass light glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 8%, rgba(38, 157, 165, 0.24), transparent 42%), radial-gradient(circle at 85% 92%, rgba(198, 154, 50, 0.12), transparent 40%)',
          }}
        />

        {/* Original HBT Logo Header on seamless frosted white card */}
        <div className="relative z-10 p-3.5 border-b border-white/10">
          <div className="bg-white/95 backdrop-blur-md border border-white/80 rounded-2xl px-3 py-2.5 flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.22)]">
            {sidebarCollapsed ? (
              <img
                src="/brand/hbt-mark-watermark.png"
                alt="HARISHH BUILD TECH"
                className="h-9 w-9 object-contain"
              />
            ) : (
              <img
                src="/brand/hbt-watermark.png"
                alt="HARISHH BUILD TECH — SOUMIYA CONSTRUCTION"
                className="h-11 w-full object-contain"
              />
            )}
          </div>
          <div className={`flex items-center mt-3 ${sidebarCollapsed ? 'justify-center' : 'justify-between px-1'}`}>
            {!sidebarCollapsed && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#80DCCC]">
                <span className="w-2 h-2 rounded-full bg-[#45BFA8] shadow-[0_0_8px_#45BFA8]" />
                HBT ONE • {ROLE_LABELS[currentUser.role][language]}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="p-1.5 rounded-xl bg-white/10 border border-white/15 text-slate-200 hover:text-white hover:bg-white/20 transition-colors"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Grouped Navigation Items */}
        <nav className="relative z-10 flex-1 overflow-y-auto px-3 py-4 space-y-4" aria-label="Main Navigation">
          {(['core', 'operations', 'admin'] as const).map((grp) => {
            const items = visibleNav.filter((i) => i.group === grp);
            if (items.length === 0) return null;
            return (
              <div key={grp} className="space-y-1">
                {!sidebarCollapsed && (
                  <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400/90">
                    {GROUP_LABELS[grp][language]}
                  </div>
                )}
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  const label = t(language, item.labelKey);
                  const openFollowUps = state.workEnquiries.filter(
                    (w) =>
                      !['Work Confirmed', 'Work Started', 'Enquiry Closed / Cancelled'].includes(
                        w.current_status
                      )
                  ).length;
                  const badgeCount =
                    item.id === 'dashboard' && notifications.length > 0
                      ? notifications.length
                      : item.id === 'work_followup' && openFollowUps > 0
                      ? openFollowUps
                      : null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={sidebarCollapsed ? label : undefined}
                      onClick={() => onNavigate(item.id)}
                      className={`group relative w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left text-[13.5px] font-semibold transition-all ${
                        sidebarCollapsed ? 'justify-center' : ''
                      } ${
                        active
                          ? 'bg-gradient-to-r from-[#269DA5]/32 via-[#269DA5]/18 to-white/5 backdrop-blur-md text-white border border-[#269DA5]/45 shadow-[0_6px_20px_rgba(0,0,0,0.2)]'
                          : 'text-slate-200/90 hover:bg-white/10 hover:text-white border border-transparent'
                      }`}
                    >
                      {active && !sidebarCollapsed && (
                        <span className="w-1 h-5 rounded-full bg-[#45BFA8] shadow-[0_0_10px_#45BFA8] shrink-0" />
                      )}
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          active
                            ? 'bg-gradient-to-br from-[#269DA5] to-[#1B7A82] text-white shadow-[0_4px_12px_rgba(38,157,165,0.45)]'
                            : 'bg-white/10 text-slate-200 group-hover:bg-white/15 group-hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      {!sidebarCollapsed && <span className="truncate flex-1">{label}</span>}
                      {!sidebarCollapsed && badgeCount !== null && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#269DA5]/30 text-[#80DCCC] border border-[#269DA5]/40">
                          {badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Frosted Role & Connection Footer Card */}
        <div className="relative z-10 p-3 border-t border-white/10 bg-[#0B1F33]/50 backdrop-blur-md space-y-2.5">
          {!sidebarCollapsed && (
            <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-3 space-y-2.5 shadow-inner">
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold px-2 py-0.5 rounded-full bg-[#269DA5]/20 text-[#80DCCC] border border-[#269DA5]/30">
                  <Database className="w-3 h-3" />
                  {isLiveSupabase ? t(language, 'onlineSupabase') : t(language, 'sandboxMode')}
                </span>
                {authEmail && (
                  <button
                    type="button"
                    onClick={signOutSupabase}
                    className="text-slate-300 hover:text-white inline-flex items-center gap-1"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                )}
              </div>

              {!isLiveSupabase && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300/80 mb-1">
                    Active Team Interface
                  </label>
                  <select
                    value={currentUser.role}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      switchPreviewRole(nextRole);
                      onNavigate('dashboard');
                    }}
                    className="w-full rounded-xl border border-white/20 bg-[#102A43]/75 backdrop-blur-md px-2.5 py-2 text-xs font-semibold text-white [&>option]:text-[#102A43]"
                  >
                    {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role][language]}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#269DA5] to-[#128084] text-white font-bold text-xs flex items-center justify-center shrink-0 ring-2 ring-[#269DA5]/60">
                  {currentUser.full_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{currentUser.full_name}</div>
                  <div className="text-[11px] text-slate-300 truncate">{ROLE_LABELS[currentUser.role][language]}</div>
                </div>
              </div>
            </div>
          )}

          {sidebarCollapsed && (
            <div className="flex justify-center">
              <div
                title={`${currentUser.full_name} (${ROLE_LABELS[currentUser.role][language]})`}
                className="w-9 h-9 rounded-full bg-gradient-to-br from-[#269DA5] to-[#128084] text-white font-bold text-xs flex items-center justify-center ring-2 ring-[#269DA5]/60"
              >
                {currentUser.full_name.slice(0, 2).toUpperCase()}
              </div>
            </div>
          )}

          {!sidebarCollapsed && (
            <div className="px-1 text-[11px] text-[#80DCCC] font-medium flex items-center justify-between">
              <span>Build Better. Manage Smarter.</span>
              <span className="text-[10px] text-slate-400">v1.0</span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer (Deep Navy Frosted Glass) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#102A43]/55 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] hbt-glass-navy text-white h-full flex flex-col z-10 shadow-2xl">
            <div className="p-3.5 border-b border-white/15 flex items-center justify-between gap-2">
              <div className="bg-white/95 backdrop-blur-md rounded-xl p-2 flex-1 shadow">
                <img
                  src="/brand/hbt-watermark.png"
                  alt="HARISHH BUILD TECH"
                  className="h-9 w-full object-contain"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-300 hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-left text-base font-semibold ${
                      active
                        ? 'bg-[#269DA5]/20 text-white border-l-4 border-[#269DA5]'
                        : 'text-slate-200 hover:bg-white/10 border-l-4 border-transparent'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${active ? 'text-[#269DA5]' : 'text-slate-300'}`} />
                    <span>{t(language, item.labelKey)}</span>
                  </button>
                );
              })}
            </nav>
            {!isLiveSupabase && (
              <div className="p-4 border-t border-white/10 bg-[#0B1F33]">
                <label className="block text-xs font-semibold text-slate-300 mb-1">Switch Role View</label>
                <select
                  value={currentUser.role}
                  onChange={(e) => {
                    switchPreviewRole(e.target.value as UserRole);
                    onNavigate('dashboard');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full rounded-lg border border-white/20 bg-[#102A43] text-white px-3 py-2 text-sm font-medium"
                >
                  {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role][language]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="relative flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Background Official HBT Logo Watermark Layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none fixed inset-0 lg:left-72 z-0 flex items-center justify-center overflow-hidden print:hidden"
        >
          <img
            src="/brand/hbt-watermark.png"
            alt=""
            className="w-[74%] max-w-3xl object-contain opacity-[0.085] -rotate-6"
          />
          <img
            src="/brand/hbt-mark-watermark.png"
            alt=""
            className="hidden md:block absolute right-8 bottom-8 w-52 h-52 object-contain opacity-[0.06]"
          />
        </div>

        {/* Top Frosted Glass Header */}
        <header className="sticky top-0 z-30 hbt-glass-header px-4 lg:px-7 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2.5 rounded-lg border border-slate-200 text-[#102A43] hover:bg-slate-50"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Mobile Compact Brand */}
              <img
                src="/brand/hbt-mark.png"
                alt="HBT"
                className="lg:hidden h-8 w-8 object-contain shrink-0"
              />

              {/* Global Search */}
              <div className="relative flex-1 max-w-xl">
                <span
                  aria-hidden="true"
                  className="pointer-events-none z-10 absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-[#E6F6F7] border border-[#269DA5]/40 flex items-center justify-center shadow-sm"
                >
                  <Search className="w-4 h-4 text-[#102A43]" strokeWidth={2.3} />
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(language, 'searchPlaceholder')}
                  className="w-full pl-12 pr-4 py-2.5 rounded-xl border border-[#102A43]/15 bg-white/85 backdrop-blur-md text-sm font-medium text-[#102A43] placeholder:text-slate-500 shadow-sm focus:bg-white focus:border-[#269DA5] focus:outline-none"
                />
                {searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 bg-white/95 backdrop-blur-md border border-slate-200/80 rounded-xl shadow-xl z-40 divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {searchResults.map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => {
                          onNavigate(res.section, res.contextId);
                          setSearchQuery('');
                        }}
                        className="w-full px-4 py-3 text-left hover:bg-[#F0FAFB] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-[#E6F6F7] text-[#102A43]">
                              {res.badge}
                            </span>
                            <span className="text-sm font-semibold text-[#102A43] truncate">{res.title}</span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">{res.subtitle}</div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Controls: Language Switch + Notifications */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'ta' : 'en')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hbt-glass-inner hover:bg-white/85 text-sm font-semibold text-[#102A43] transition-colors"
                title="Switch English / தமிழ்"
              >
                <Languages className="w-4 h-4 text-[#269DA5]" />
                <span>{language === 'en' ? 'தமிழ்' : 'English'}</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="relative p-2.5 rounded-xl hbt-glass-inner hover:bg-white/85 text-[#102A43]"
                  aria-label={t(language, 'notifications')}
                >
                  <Bell className="w-5 h-5" />
                  {notifications.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center">
                      {notifications.length}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white/95 backdrop-blur-md border border-slate-200/80 rounded-xl shadow-xl z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                      <span className="font-bold text-sm text-[#102A43]">
                        {t(language, 'notifications')} ({notifications.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-slate-500 hover:text-[#102A43]"
                      >
                        Close
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-4 text-sm text-slate-500 text-center">
                          {t(language, 'noNotifications')}
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              onNavigate(n.targetSection, undefined, n.targetSubTab);
                              setNotifOpen(false);
                            }}
                            className="w-full px-4 py-3 text-left hover:bg-[#F0FAFB] flex items-start gap-3"
                          >
                            <span
                              className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${
                                n.severity === 'high' ? 'bg-red-500' : 'bg-amber-500'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#102A43]">
                                {language === 'ta' ? n.title_ta : n.title}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {language === 'ta' ? n.description_ta : n.description}
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="relative z-10 flex-1 p-4 lg:p-7 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Frosted Navy Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 hbt-glass-navy border-t border-white/15 flex items-center justify-around px-1 py-1.5">
        {visibleNav.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center px-2 py-1.5 rounded-lg text-[11px] font-semibold min-w-[60px] ${
                active ? 'text-white bg-[#269DA5]/25' : 'text-slate-300'
              }`}
            >
              <Icon className={`w-5 h-5 mb-0.5 ${active ? 'text-[#269DA5]' : ''}`} />
              <span className="truncate max-w-[68px]">{t(language, item.labelKey).split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
