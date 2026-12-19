import React, { useState } from 'react';
import {
  UserPlus,
  Search,
  Phone,
  MapPin,
  Building2,
  FileText,
  FileCheck2,
  ReceiptIndianRupee,
  Wallet,
  FolderOpen,
  Camera,
  Calculator,
  FileDown,
  CheckCircle2,
  Plus,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { formatDate, formatINR, todayISO, useAutoSaveDraft } from '../../lib/format';
import { generatePaymentReceiptPDF, generateQuotationPDF } from '../../lib/pdf';
import { generatePaymentReceiptWord, generateQuotationWord } from '../../lib/word';
import { uploadToStorage } from '../../lib/supabase';
import { Card, EmptyState, StatusBadge } from '../ui/CommonUI';
import { ConstructionEstimator } from './ConstructionEstimator';

type ProfileTab =
  | 'contact'
  | 'site'
  | 'project'
  | 'quotations'
  | 'agreements'
  | 'payments'
  | 'balance'
  | 'documents'
  | 'photos';

export const CustomersProjectsView: React.FC<{
  initialCustomerId?: string;
  initialSubTab?: string;
}> = ({ initialCustomerId, initialSubTab }) => {
  const {
    state,
    currentUser,
    language,
    getCustomerFinancials,
    getProjectFinancials,
    addCustomer,
    addProject,
    updateProjectProgress,
    approveQuotation,
    addAgreement,
    addProjectDocument,
    addProjectPhoto,
  } = useCRM();

  const [mode, setMode] = useState<'directory' | 'new_customer' | 'estimator'>(
    initialSubTab === 'new_customer'
      ? 'new_customer'
      : initialSubTab === 'estimator'
      ? 'estimator'
      : 'directory'
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    initialCustomerId || state.customers[0]?.id || ''
  );
  const [profileTab, setProfileTab] = useState<ProfileTab>('contact');
  const [search, setSearch] = useState('');

  // Auto-saved new customer + initial project draft
  const { value: newCust, setValue: setNewCust, lastSavedAt, clearDraft } = useAutoSaveDraft('new_customer_form', {
    name: '',
    phone: '',
    alt_phone: '',
    email: '',
    address: '',
    city: 'Coimbatore',
    enquiry_source: 'Walk-in',
    notes: '',
    createProject: true,
    projectName: '',
    siteAddress: '',
    projectType: 'Residential Villa',
    builtUpSqft: 1800,
    floors: 2,
    contractValue: 0,
  });

  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState('Structural Drawing');
  const [agrTitle, setAgrTitle] = useState('');
  const [agrAmount, setAgrAmount] = useState('');

  const filteredCustomers = state.customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.customer_code.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      c.city.toLowerCase().includes(q)
    );
  });

  const selectedCustomer = state.customers.find((c) => c.id === selectedCustomerId) || filteredCustomers[0];
  const custProjects = selectedCustomer ? state.projects.filter((p) => p.customer_id === selectedCustomer.id) : [];
  const custQuotations = selectedCustomer ? state.quotations.filter((q) => q.customer_id === selectedCustomer.id) : [];
  const custAgreements = selectedCustomer ? state.agreements.filter((a) => a.customer_id === selectedCustomer.id) : [];
  const custPayments = selectedCustomer ? state.payments.filter((p) => p.customer_id === selectedCustomer.id) : [];
  const custDocs = selectedCustomer ? state.projectDocuments.filter((d) => d.customer_id === selectedCustomer.id) : [];
  const custPhotos = selectedCustomer
    ? state.projectPhotos.filter((ph) => custProjects.some((p) => p.id === ph.project_id))
    : [];
  const custFin = selectedCustomer
    ? getCustomerFinancials(selectedCustomer.id)
    : { contractValue: 0, totalPaid: 0, outstandingBalance: 0, totalExpenses: 0 };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCust.name.trim() || !newCust.phone.trim()) return;
    const createdCust = await addCustomer({
      name: newCust.name.trim(),
      phone: newCust.phone.trim(),
      alt_phone: newCust.alt_phone,
      email: newCust.email,
      address: newCust.address,
      city: newCust.city,
      enquiry_source: newCust.enquiry_source,
      notes: newCust.notes,
      status: 'Pending',
    });

    if (newCust.createProject && newCust.projectName.trim()) {
      await addProject({
        customer_id: createdCust.id,
        name: newCust.projectName.trim(),
        site_address: newCust.siteAddress || newCust.address || newCust.city,
        project_type: newCust.projectType,
        built_up_sqft: Number(newCust.builtUpSqft || 0),
        floors: Number(newCust.floors || 1),
        contract_value: Number(newCust.contractValue || 0),
        start_date: todayISO(),
        progress_percent: 0,
        status: 'Pending',
      });
    }
    clearDraft();
    setSelectedCustomerId(createdCust.id);
    setMode('directory');
  };

  const TABS: Array<{ id: ProfileTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'contact', label: 'Contact Details', icon: Phone },
    { id: 'site', label: 'Site Address', icon: MapPin },
    { id: 'project', label: 'Project Details', icon: Building2 },
    { id: 'quotations', label: 'Quotations', icon: FileText },
    { id: 'agreements', label: 'Agreements', icon: FileCheck2 },
    { id: 'payments', label: 'Payment History', icon: ReceiptIndianRupee },
    { id: 'balance', label: 'Remaining Balance', icon: Wallet },
    { id: 'documents', label: 'Documents', icon: FolderOpen },
    { id: 'photos', label: 'Project Photos', icon: Camera },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#102A43]">Customers & Projects</h1>
          <p className="text-sm text-slate-600">
            Automatic IDs, 9-tab customer profiles & step-by-step Construction Cost Estimator
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setMode('directory')}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold border ${
              mode === 'directory'
                ? 'bg-[#269DA5] text-white border-[#269DA5]'
                : 'hbt-glass-inner text-[#102A43]'
            }`}
          >
            Customer Directory
          </button>
          <button
            type="button"
            onClick={() => setMode('new_customer')}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold border ${
              mode === 'new_customer'
                ? 'bg-[#269DA5] text-white border-[#269DA5]'
                : 'hbt-glass-inner text-[#102A43]'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            Add Customer
          </button>
          <button
            type="button"
            onClick={() => setMode('estimator')}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold border ${
              mode === 'estimator'
                ? 'bg-[#269DA5] text-white border-[#269DA5]'
                : 'hbt-glass-inner text-[#102A43]'
            }`}
          >
            <Calculator className="w-4 h-4" />
            Cost Estimator
          </button>
        </div>
      </div>

      {/* Mode 1: New Customer Form */}
      {mode === 'new_customer' && (
        <Card
          title="New Customer & Project Registration"
          subtitle="Customer ID (HBT-CUST-XXXX) and Project ID (HBT-PROJ-XXXX) are generated automatically"
          action={lastSavedAt ? <span className="text-xs text-slate-500">Draft saved {lastSavedAt}</span> : undefined}
        >
          <form onSubmit={handleCreateCustomer} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-[#102A43] mb-1">Customer Full Name *</label>
                <input
                  required
                  type="text"
                  value={newCust.name}
                  onChange={(e) => setNewCust((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Rajeshwaran K"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#102A43] mb-1">Mobile Number *</label>
                <input
                  required
                  type="tel"
                  value={newCust.phone}
                  onChange={(e) => setNewCust((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="10-digit mobile"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#102A43] mb-1">City / District</label>
                <select
                  value={newCust.city}
                  onChange={(e) => setNewCust((p) => ({ ...p, city: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="Coimbatore">Coimbatore</option>
                  <option value="Tiruppur">Tiruppur</option>
                  <option value="Erode">Erode</option>
                  <option value="Salem">Salem</option>
                  <option value="Madurai">Madurai</option>
                  <option value="Chennai">Chennai</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#102A43] mb-1">Enquiry Source</label>
                <select
                  value={newCust.enquiry_source}
                  onChange={(e) => setNewCust((p) => ({ ...p, enquiry_source: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="Walk-in">Walk-in</option>
                  <option value="Referral">Referral</option>
                  <option value="Website">Website</option>
                  <option value="Phone Enquiry">Phone Enquiry</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#102A43] mb-1">Email (Optional)</label>
                <input
                  type="email"
                  value={newCust.email}
                  onChange={(e) => setNewCust((p) => ({ ...p, email: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#102A43] mb-1">Customer Address</label>
                <input
                  type="text"
                  value={newCust.address}
                  onChange={(e) => setNewCust((p) => ({ ...p, address: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl hbt-glass-inner space-y-4">
              <label className="inline-flex items-center gap-2 text-sm font-bold text-[#102A43]">
                <input
                  type="checkbox"
                  checked={newCust.createProject}
                  onChange={(e) => setNewCust((p) => ({ ...p, createProject: e.target.checked }))}
                  className="w-4 h-4 accent-[#269DA5]"
                />
                Also create first Project for this customer
              </label>

              {newCust.createProject && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-[#102A43] mb-1">Project Name *</label>
                    <input
                      required
                      type="text"
                      value={newCust.projectName}
                      onChange={(e) => setNewCust((p) => ({ ...p, projectName: e.target.value }))}
                      placeholder="e.g. Rajeshwaran Residence G+1"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#102A43] mb-1">Project Type</label>
                    <select
                      value={newCust.projectType}
                      onChange={(e) => setNewCust((p) => ({ ...p, projectType: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                    >
                      <option value="Residential Villa">Residential Villa</option>
                      <option value="Commercial Building">Commercial Building</option>
                      <option value="Industrial / Warehouse">Industrial / Warehouse</option>
                      <option value="Renovation">Renovation</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#102A43] mb-1">Built-up Area (sq.ft)</label>
                    <input
                      type="number"
                      value={newCust.builtUpSqft}
                      onChange={(e) => setNewCust((p) => ({ ...p, builtUpSqft: Number(e.target.value) }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-semibold text-[#102A43] mb-1">Construction Site Address</label>
                    <input
                      type="text"
                      value={newCust.siteAddress}
                      onChange={(e) => setNewCust((p) => ({ ...p, siteAddress: e.target.value }))}
                      placeholder="Plot / Street / Landmark"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#102A43] mb-1">Initial Contract Value (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={newCust.contractValue}
                      onChange={(e) => setNewCust((p) => ({ ...p, contractValue: Number(e.target.value) }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setMode('directory')}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white text-sm font-semibold"
              >
                Save Customer & Generate ID
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* Mode 2: Construction Cost Estimator */}
      {mode === 'estimator' && (
        <ConstructionEstimator
          initialCustomerId={selectedCustomer?.id}
          initialProjectId={custProjects[0]?.id}
        />
      )}

      {/* Mode 3: Customer Directory & 9-Tab Profile */}
      {mode === 'directory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Customer List */}
          <div className="lg:col-span-4 space-y-3">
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
                placeholder="Filter by name, HBT-CUST ID or phone..."
                className="w-full pl-12 pr-3 py-2.5 rounded-xl border border-[#102A43]/15 bg-white/85 backdrop-blur-md text-sm font-medium text-[#102A43] placeholder:text-slate-500 focus:bg-white focus:border-[#269DA5] focus:outline-none"
              />
            </div>
            <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
              {filteredCustomers.map((cust) => {
                const fin = getCustomerFinancials(cust.id);
                const active = selectedCustomer?.id === cust.id;
                return (
                  <button
                    key={cust.id}
                    type="button"
                    onClick={() => setSelectedCustomerId(cust.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors ${
                      active
                        ? 'bg-[#F0FAFB] border-[#269DA5] shadow-sm'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-slate-500">{cust.customer_code}</span>
                      <StatusBadge status={cust.status} language={language} />
                    </div>
                    <div className="text-base font-bold text-[#102A43] mt-1">{cust.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {cust.phone} • {cust.city}
                    </div>
                    {['management', 'accountant'].includes(currentUser.role) && (
                      <div className="flex justify-between text-xs mt-2.5 pt-2 border-t border-slate-100">
                        <span className="text-slate-500">Balance:</span>
                        <span className="font-bold text-[#102A43]">{formatINR(fin.outstandingBalance)}</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right 9-Tab Customer Profile */}
          <div className="lg:col-span-8">
            {!selectedCustomer ? (
              <EmptyState
                icon={<Building2 className="w-6 h-6" />}
                title="No customer selected"
                description="Select a customer from the left or click Add Customer to register a new enquiry."
              />
            ) : (
              <Card
                title={`${selectedCustomer.name} (${selectedCustomer.customer_code})`}
                subtitle={`${selectedCustomer.phone} • ${selectedCustomer.city} • Joined ${formatDate(
                  selectedCustomer.created_at
                )}`}
                action={<StatusBadge status={selectedCustomer.status} language={language} />}
              >
                {/* 9 Profile Tabs */}
                <div className="flex flex-wrap gap-1.5 pb-4 mb-5 border-b border-slate-200">
                  {TABS.map((tb) => {
                    const Icon = tb.icon;
                    const active = profileTab === tb.id;
                    return (
                      <button
                        key={tb.id}
                        type="button"
                        onClick={() => setProfileTab(tb.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border ${
                          active
                            ? 'bg-[#269DA5] text-white border-[#269DA5]'
                            : 'bg-[#F5F7F9] text-slate-700 border-slate-200 hover:bg-slate-200/70'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {tb.label}
                      </button>
                    );
                  })}
                </div>

                {/* Tab 1: Contact Details */}
                {profileTab === 'contact' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div className="p-3.5 rounded-xl hbt-glass-inner">
                      <div className="text-xs text-slate-500">Customer ID</div>
                      <div className="font-bold text-[#102A43] mt-0.5">{selectedCustomer.customer_code}</div>
                    </div>
                    <div className="p-3.5 rounded-xl hbt-glass-inner">
                      <div className="text-xs text-slate-500">Primary Phone</div>
                      <div className="font-bold text-[#102A43] mt-0.5">{selectedCustomer.phone}</div>
                    </div>
                    <div className="p-3.5 rounded-xl hbt-glass-inner">
                      <div className="text-xs text-slate-500">Email</div>
                      <div className="font-bold text-[#102A43] mt-0.5">{selectedCustomer.email || '—'}</div>
                    </div>
                    <div className="p-3.5 rounded-xl hbt-glass-inner">
                      <div className="text-xs text-slate-500">Enquiry Source</div>
                      <div className="font-bold text-[#102A43] mt-0.5">{selectedCustomer.enquiry_source}</div>
                    </div>
                    <div className="sm:col-span-2 p-3.5 rounded-xl hbt-glass-inner">
                      <div className="text-xs text-slate-500">Permanent / Billing Address</div>
                      <div className="font-semibold text-[#102A43] mt-0.5">
                        {selectedCustomer.address}, {selectedCustomer.city}
                      </div>
                    </div>
                    {selectedCustomer.notes && (
                      <div className="sm:col-span-2 p-3.5 rounded-xl hbt-glass-inner">
                        <div className="text-xs text-slate-500">Notes</div>
                        <div className="text-[#102A43] mt-0.5">{selectedCustomer.notes}</div>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 2: Site Address */}
                {profileTab === 'site' && (
                  <div className="space-y-3">
                    {custProjects.map((p) => (
                      <div key={p.id} className="p-4 rounded-xl hbt-glass-inner">
                        <div className="text-xs font-mono text-slate-500">{p.project_code}</div>
                        <div className="font-bold text-[#102A43] mt-0.5">{p.name}</div>
                        <div className="text-sm text-slate-700 mt-1 flex items-start gap-1.5">
                          <MapPin className="w-4 h-4 text-[#269DA5] shrink-0 mt-0.5" />
                          {p.site_address}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tab 3: Project Details */}
                {profileTab === 'project' && (
                  <div className="space-y-4">
                    {custProjects.map((p) => {
                      const pFin = getProjectFinancials(p.id);
                      return (
                        <div key={p.id} className="p-4 rounded-xl hbt-glass-inner space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-xs font-mono text-slate-500">{p.project_code}</span>
                              <h4 className="text-base font-bold text-[#102A43]">{p.name}</h4>
                              <p className="text-xs text-slate-500">
                                {p.project_type} • {p.built_up_sqft} sq.ft • {p.floors} Floors
                              </p>
                            </div>
                            <StatusBadge status={p.status} language={language} />
                          </div>
                          <div className="grid grid-cols-3 gap-3 text-xs bg-[#F5F7F9] p-3 rounded-lg">
                            <div>
                              <span className="text-slate-500">Contract</span>
                              <div className="font-bold text-[#102A43]">{formatINR(pFin.contractValue)}</div>
                            </div>
                            <div>
                              <span className="text-slate-500">Paid</span>
                              <div className="font-bold text-[#269DA5]">{formatINR(pFin.totalPaid)}</div>
                            </div>
                            <div>
                              <span className="text-slate-500">Balance</span>
                              <div className="font-bold text-[#102A43]">{formatINR(pFin.outstandingBalance)}</div>
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between text-xs font-semibold mb-1">
                              <span>Completion Progress</span>
                              <span>{p.progress_percent}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={p.progress_percent}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                updateProjectProgress(p.id, val, val === 100 ? 'Completed' : p.status);
                              }}
                              className="w-full accent-[#269DA5]"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Tab 4: Quotations */}
                {profileTab === 'quotations' && (
                  <div className="space-y-3">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setMode('estimator')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#269DA5] text-white text-xs font-semibold"
                      >
                        <Plus className="w-4 h-4" />
                        New Estimate / Revision
                      </button>
                    </div>
                    {custQuotations.length === 0 ? (
                      <p className="text-sm text-slate-500">No quotations created yet.</p>
                    ) : (
                      custQuotations.map((q) => {
                        const proj = state.projects.find((p) => p.id === q.project_id);
                        return (
                          <div
                            key={q.id}
                            className="p-4 rounded-xl hbt-glass-inner flex flex-wrap items-center justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#102A43]">
                                  {q.quotation_code} (v{q.version})
                                </span>
                                <StatusBadge status={q.status} language={language} />
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {q.package_type} • {q.built_up_sqft} sq.ft • Total: <strong>{formatINR(q.total_amount)}</strong>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              {proj && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => generateQuotationPDF({ quotation: q, customer: selectedCustomer, project: proj })}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
                                  >
                                    <FileDown className="w-3.5 h-3.5 text-[#269DA5]" />
                                    PDF
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => generateQuotationWord({ quotation: q, customer: selectedCustomer, project: proj })}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#102A43]/30 text-xs font-semibold text-[#102A43] hover:bg-[#F0FAFB]"
                                  >
                                    <FileDown className="w-3.5 h-3.5 text-[#102A43]" />
                                    Word
                                  </button>
                                </>
                              )}
                              {q.status === 'Pending' && currentUser.role === 'management' && (
                                <button
                                  type="button"
                                  onClick={() => approveQuotation(q.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#269DA5] text-white text-xs font-semibold"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Approve
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* Tab 5: Agreements */}
                {profileTab === 'agreements' && (
                  <div className="space-y-4">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!agrTitle || !custProjects[0]) return;
                        await addAgreement({
                          customer_id: selectedCustomer.id,
                          project_id: custProjects[0].id,
                          title: agrTitle,
                          agreement_date: todayISO(),
                          contract_amount: Number(agrAmount || custFin.contractValue),
                          status: 'Approved',
                        });
                        setAgrTitle('');
                        setAgrAmount('');
                      }}
                      className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl hbt-glass-inner"
                    >
                      <input
                        type="text"
                        placeholder="Agreement title..."
                        value={agrTitle}
                        onChange={(e) => setAgrTitle(e.target.value)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                      />
                      <input
                        type="number"
                        placeholder="Contract amount (₹)"
                        value={agrAmount}
                        onChange={(e) => setAgrAmount(e.target.value)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-[#269DA5] text-white text-sm font-semibold"
                      >
                        Add Agreement
                      </button>
                    </form>
                    {custAgreements.map((a) => (
                      <div key={a.id} className="p-3.5 rounded-xl hbt-glass-inner flex justify-between items-center">
                        <div>
                          <div className="font-semibold text-sm text-[#102A43]">{a.title}</div>
                          <div className="text-xs text-slate-500">
                            Date: {formatDate(a.agreement_date)} • Value: {formatINR(a.contract_amount)}
                          </div>
                        </div>
                        <StatusBadge status={a.status} language={language} />
                      </div>
                    ))}
                  </div>
                )}

                {/* Tab 6: Payment History */}
                {profileTab === 'payments' && (
                  <div className="space-y-3">
                    {custPayments.length === 0 ? (
                      <p className="text-sm text-slate-500">No payments recorded yet.</p>
                    ) : (
                      custPayments.map((pay) => {
                        const proj = state.projects.find((p) => p.id === pay.project_id);
                        return (
                          <div
                            key={pay.id}
                            className="p-3.5 rounded-xl hbt-glass-inner flex flex-wrap items-center justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-slate-600">{pay.receipt_code}</span>
                                <StatusBadge status={pay.status} language={language} />
                              </div>
                              <div className="text-sm font-bold text-[#102A43] mt-0.5">
                                {formatINR(pay.amount)} via {pay.payment_method}
                              </div>
                              <div className="text-xs text-slate-500">
                                {formatDate(pay.payment_date)} • Ref: {pay.transaction_ref || 'N/A'}
                              </div>
                            </div>
                            {proj && (
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    generatePaymentReceiptPDF({
                                      payment: pay,
                                      customer: selectedCustomer,
                                      project: proj,
                                      totalPaidToDate: getProjectFinancials(proj.id).totalPaid,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
                                >
                                  <FileDown className="w-3.5 h-3.5 text-[#269DA5]" />
                                  Receipt PDF
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    generatePaymentReceiptWord({
                                      payment: pay,
                                      customer: selectedCustomer,
                                      project: proj,
                                      totalPaidToDate: getProjectFinancials(proj.id).totalPaid,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#102A43]/30 text-xs font-semibold text-[#102A43] hover:bg-[#F0FAFB]"
                                >
                                  <FileDown className="w-3.5 h-3.5 text-[#102A43]" />
                                  Word (.docx)
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* Tab 7: Remaining Balance */}
                {profileTab === 'balance' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-xl hbt-glass-inner">
                      <div className="text-xs text-slate-500">Approved Contract Value</div>
                      <div className="text-xl font-bold text-[#102A43] mt-1">{formatINR(custFin.contractValue)}</div>
                    </div>
                    <div className="p-4 rounded-xl hbt-glass-teal">
                      <div className="text-xs text-[#269DA5] font-semibold">Verified Total Paid</div>
                      <div className="text-xl font-bold text-[#269DA5] mt-1">{formatINR(custFin.totalPaid)}</div>
                    </div>
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
                      <div className="text-xs text-amber-800 font-semibold">Remaining Balance</div>
                      <div className="text-xl font-bold text-amber-900 mt-1">{formatINR(custFin.outstandingBalance)}</div>
                    </div>
                  </div>
                )}

                {/* Tab 8: Documents */}
                {profileTab === 'documents' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl hbt-glass-inner">
                      <input
                        type="text"
                        placeholder="Document title..."
                        value={docTitle}
                        onChange={(e) => setDocTitle(e.target.value)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                      />
                      <select
                        value={docType}
                        onChange={(e) => setDocType(e.target.value)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                      >
                        <option value="Structural Drawing">Structural Drawing</option>
                        <option value="Plan Approval">Plan Approval</option>
                        <option value="Soil Test Report">Soil Test Report</option>
                        <option value="ID / KYC">ID / KYC</option>
                      </select>
                      <label className="cursor-pointer inline-flex items-center justify-center px-3 py-2 rounded-lg bg-[#269DA5] text-white text-sm font-semibold">
                        Upload File
                        <input
                          type="file"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const url = await uploadToStorage('documents', file);
                            await addProjectDocument({
                              customer_id: selectedCustomer.id,
                              project_id: custProjects[0]?.id,
                              title: docTitle || file.name,
                              doc_type: docType,
                              file_url: url,
                              uploaded_by: currentUser.full_name,
                            });
                            setDocTitle('');
                          }}
                        />
                      </label>
                    </div>
                    {custDocs.map((d) => (
                      <div key={d.id} className="p-3 rounded-xl hbt-glass-inner flex justify-between items-center text-sm">
                        <div>
                          <div className="font-semibold text-[#102A43]">{d.title}</div>
                          <div className="text-xs text-slate-500">
                            {d.doc_type} • Uploaded by {d.uploaded_by}
                          </div>
                        </div>
                        {d.file_url !== '#' && (
                          <a href={d.file_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-[#269DA5] hover:underline">
                            Open
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Tab 9: Project Photographs */}
                {profileTab === 'photos' && (
                  <div className="space-y-4">
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold cursor-pointer">
                      <Camera className="w-4 h-4" />
                      Upload Project Photo
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file || !custProjects[0]) return;
                          const url = await uploadToStorage('photos', file);
                          await addProjectPhoto({
                            project_id: custProjects[0].id,
                            photo_url: url,
                            caption: file.name,
                            stage: 'Site Progress',
                            taken_at: new Date().toISOString(),
                            uploaded_by: currentUser.full_name,
                          });
                        }}
                      />
                    </label>
                    {custPhotos.length === 0 ? (
                      <p className="text-sm text-slate-500">No project photos uploaded yet.</p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {custPhotos.map((ph) => (
                          <div key={ph.id} className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                            <img src={ph.photo_url} alt={ph.caption} className="w-full h-36 object-cover" />
                            <div className="p-2 text-xs">
                              <div className="font-semibold text-[#102A43] truncate">{ph.caption}</div>
                              <div className="text-slate-500">{formatDate(ph.taken_at)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
