import React, { useMemo, useState } from 'react';
import {
  ReceiptIndianRupee,
  FileDown,
  MessageCircle,
  RotateCcw,
  CalendarClock,
  Wallet,
  FileSpreadsheet,
  CheckCircle2,
  ShieldCheck,
  Upload,
  TrendingUp,
} from 'lucide-react';
import { GoldPaymentAnalytics } from '../analytics/GoldPaymentAnalytics';
import { useCRM } from '../../context/CRMContext';
import { Payment, PaymentMethod } from '../../types/hbt';
import { t } from '../../i18n/translations';
import {
  buildWhatsAppUrl,
  currentTimeHHMM,
  dayNameFromDate,
  formatDate,
  formatINR,
  todayISO,
  useAutoSaveDraft,
} from '../../lib/format';
import { generatePaymentReceiptPDF } from '../../lib/pdf';
import { generatePaymentReceiptWord } from '../../lib/word';
import { uploadToStorage } from '../../lib/supabase';
import { Card, ConfirmModal, StatusBadge } from '../ui/CommonUI';
import { SignaturePad } from '../ui/SignaturePad';
import { ExcelImportWizard } from './ExcelImportWizard';

type AccountsTab = 'record_payment' | 'analytics' | 'ledger' | 'schedules' | 'expenses' | 'import';

export const AccountsPaymentsView: React.FC<{ initialSubTab?: string }> = ({ initialSubTab }) => {
  const {
    state,
    currentUser,
    language,
    getProjectFinancials,
    recordPayment,
    createPaymentAdjustment,
    addPaymentSchedule,
    addExpense,
    approveExpense,
  } = useCRM();

  const [tab, setTab] = useState<AccountsTab>(
    initialSubTab === 'schedules'
      ? 'schedules'
      : initialSubTab === 'import'
      ? 'import'
      : 'record_payment'
  );

  // Single-screen Payment Form state with auto-saved draft
  const [customerSearch, setCustomerSearch] = useState('');
  const { value: form, setValue: setForm, lastSavedAt, clearDraft } = useAutoSaveDraft('record_payment_form', {
    customerId: state.customers[0]?.id || '',
    projectId: state.projects[0]?.id || '',
    amount: '',
    paymentDate: todayISO(),
    paymentTime: currentTimeHHMM(),
    paymentMethod: 'UPI' as PaymentMethod,
    transactionRef: '',
    payerName: state.customers[0]?.name || '',
    payerPhone: state.customers[0]?.phone || '',
    receiverName: currentUser.full_name,
    receiverConfirmed: true,
    signatureData: '',
    supportingDocUrl: '',
    notes: '',
  });

  const [confirmPayOpen, setConfirmPayOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<Payment | null>(null);

  // Audited Reversal / Adjustment modal state
  const [adjustTarget, setAdjustTarget] = useState<Payment | null>(null);
  const [adjustType, setAdjustType] = useState<'reversal' | 'adjustment'>('reversal');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  // Expense form state
  const [expProjId, setExpProjId] = useState(state.projects[0]?.id || '');
  const [expCat, setExpCat] = useState('Cement & Concrete');
  const [expDesc, setExpDesc] = useState('');
  const [expVendor, setExpVendor] = useState('');
  const [expAmt, setExpAmt] = useState('');

  // Schedule form state
  const [schProjId, setSchProjId] = useState(state.projects[0]?.id || '');
  const [schMilestone, setSchMilestone] = useState('');
  const [schDueDate, setSchDueDate] = useState(todayISO());
  const [schDueAmount, setSchDueAmount] = useState('');

  // Filter customers for single-screen search
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return state.customers;
    return state.customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.customer_code.toLowerCase().includes(q) ||
        c.phone.includes(q)
    );
  }, [customerSearch, state.customers]);

  const selectedCustomer = state.customers.find((c) => c.id === form.customerId);
  const customerProjects = state.projects.filter((p) => p.customer_id === form.customerId);
  const selectedProject = state.projects.find((p) => p.id === form.projectId) || customerProjects[0];

  const projFin = selectedProject
    ? getProjectFinancials(selectedProject.id)
    : { contractValue: 0, totalPaid: 0, outstandingBalance: 0, totalExpenses: 0 };

  const numericAmount = Math.max(0, Number(form.amount || 0));
  const projectedNewBalance = Math.max(0, projFin.outstandingBalance - numericAmount);
  const projectedTotalPaid = projFin.totalPaid + numericAmount;
  const computedDay = dayNameFromDate(form.paymentDate, language);

  const handleSelectCustomer = (custId: string) => {
    const cust = state.customers.find((c) => c.id === custId);
    const firstProj = state.projects.find((p) => p.customer_id === custId);
    setForm((prev) => ({
      ...prev,
      customerId: custId,
      projectId: firstProj?.id || '',
      payerName: cust?.name || prev.payerName,
      payerPhone: cust?.phone || '',
    }));
  };

  const handleConfirmPayment = async () => {
    if (!selectedCustomer || !selectedProject || numericAmount <= 0) return;
    const created = await recordPayment({
      customer_id: selectedCustomer.id,
      project_id: selectedProject.id,
      amount: numericAmount,
      entry_type: 'payment',
      payment_date: form.paymentDate,
      payment_day: dayNameFromDate(form.paymentDate, 'en'),
      payment_time: form.paymentTime,
      payment_method: form.paymentMethod,
      transaction_ref: form.transactionRef,
      payer_name: form.payerName || selectedCustomer.name,
      payer_phone: form.payerPhone || selectedCustomer.phone,
      receiver_name: form.receiverName || currentUser.full_name,
      payer_signature_data: form.signatureData,
      receiver_confirmed: form.receiverConfirmed,
      supporting_doc_url: form.supportingDocUrl,
      status: 'Approved',
      notes: form.notes,
    });
    setLastReceipt(created);
    setConfirmPayOpen(false);
    clearDraft();
    setForm((prev) => ({ ...prev, amount: '', transactionRef: '', signatureData: '', notes: '' }));
  };

  const today = todayISO();
  const todayCollectionTotal = state.payments
    .filter((p) => p.payment_date === today && p.status !== 'Reversed')
    .reduce((s, p) => s + p.amount, 0);

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#102A43]">Accounts & Payments</h1>
          <p className="text-sm text-slate-600">{t(language, 'pay_subtitle')}</p>
        </div>
        <div className="px-4 py-2 rounded-xl hbt-glass-teal text-sm">
          <span className="text-slate-600">Today&apos;s Collection: </span>
          <strong className="text-[#269DA5]">{formatINR(todayCollectionTotal)}</strong>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'record_payment', label: 'Record Payment', icon: ReceiptIndianRupee },
          { id: 'analytics', label: 'Gold Analytics & Forecast', icon: TrendingUp },
          { id: 'ledger', label: 'Project Ledger & Audit', icon: ShieldCheck },
          { id: 'schedules', label: 'Payment Schedules & Reminders', icon: CalendarClock },
          { id: 'expenses', label: 'Expenses', icon: Wallet },
          { id: 'import', label: 'Import Accounts (Excel)', icon: FileSpreadsheet },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as AccountsTab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border ${
                active
                  ? 'bg-[#269DA5] text-white border-[#269DA5]'
                  : 'hbt-glass-inner text-[#102A43] hover:bg-white/85'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SINGLE-SCREEN PAYMENT ENTRY */}
      {tab === 'record_payment' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-8">
            <Card
              title={t(language, 'pay_title')}
              subtitle="All steps in one clear screen — zero page switching"
              action={lastSavedAt ? <span className="text-xs text-slate-500">Draft saved {lastSavedAt}</span> : undefined}
            >
              <div className="space-y-6">
                {/* Step 1 & 2: Customer + Project */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-[#102A43] mb-1.5">
                      {t(language, 'pay_selectCustomer')}
                    </label>
                    <input
                      type="search"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Quick search name or HBT-CUST ID..."
                      className="w-full rounded-xl border border-slate-200 bg-[#F5F7F9] px-3 py-2 text-xs mb-2"
                    />
                    <select
                      value={form.customerId}
                      onChange={(e) => handleSelectCustomer(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm font-semibold"
                    >
                      {filteredCustomers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.customer_code} — {c.name} ({c.phone})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-[#102A43] mb-1.5 mt-0 md:mt-[38px]">
                      {t(language, 'pay_selectProject')}
                    </label>
                    <select
                      value={selectedProject?.id || ''}
                      onChange={(e) => setForm((p) => ({ ...p, projectId: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm font-semibold"
                    >
                      {customerProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.project_code} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Step 3: Amount + Auto-Calculations */}
                <div className="p-4 rounded-xl hbt-glass-inner space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className="block text-sm font-bold text-[#102A43] mb-1.5">
                        {t(language, 'pay_enterAmount')} (₹) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={form.amount}
                        onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                        placeholder="Enter amount e.g. 250000"
                        className="w-full rounded-xl border-2 border-[#269DA5] bg-white px-4 py-3 text-xl font-bold text-[#102A43]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-lg hbt-glass-inner">
                        <span className="text-slate-500">{t(language, 'pay_contractValue')}</span>
                        <div className="font-bold text-sm text-[#102A43]">{formatINR(projFin.contractValue)}</div>
                      </div>
                      <div className="p-2.5 rounded-lg hbt-glass-inner">
                        <span className="text-slate-500">{t(language, 'pay_previousBalance')}</span>
                        <div className="font-bold text-sm text-amber-800">{formatINR(projFin.outstandingBalance)}</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Step 4: Method, Date, Day, Time, Ref */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1">Payment Method *</label>
                    <select
                      value={form.paymentMethod}
                      onChange={(e) => setForm((p) => ({ ...p, paymentMethod: e.target.value as PaymentMethod }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
                    >
                      <option value="Cash">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1">Date ({computedDay})</label>
                    <input
                      type="date"
                      value={form.paymentDate}
                      onChange={(e) => setForm((p) => ({ ...p, paymentDate: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1">Time</label>
                    <input
                      type="time"
                      value={form.paymentTime}
                      onChange={(e) => setForm((p) => ({ ...p, paymentTime: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1">Transaction / Cheque Ref</label>
                    <input
                      type="text"
                      value={form.transactionRef}
                      onChange={(e) => setForm((p) => ({ ...p, transactionRef: e.target.value }))}
                      placeholder="UTR / Cheque No"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {/* Step 5: Payer, Receiver, Signature, Document */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1">Payer Name</label>
                    <input
                      type="text"
                      value={form.payerName}
                      onChange={(e) => setForm((p) => ({ ...p, payerName: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1">Receiver Name</label>
                    <input
                      type="text"
                      value={form.receiverName}
                      onChange={(e) => setForm((p) => ({ ...p, receiverName: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <SignaturePad
                  value={form.signatureData}
                  onChange={(dataUrl) => setForm((p) => ({ ...p, signatureData: dataUrl }))}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1">Notes</label>
                    <input
                      type="text"
                      value={form.notes}
                      onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                      placeholder="Stage or milestone remark..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#102A43] mb-1">Supporting Proof (Optional)</label>
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold cursor-pointer w-full justify-center">
                      <Upload className="w-4 h-4 text-[#269DA5]" />
                      {form.supportingDocUrl ? 'Supporting File Attached' : 'Upload Cheque / UPI Screenshot'}
                      <input
                        type="file"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const url = await uploadToStorage('receipts', f);
                          setForm((p) => ({ ...p, supportingDocUrl: url }));
                        }}
                      />
                    </label>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#102A43]">
                  <input
                    type="checkbox"
                    checked={form.receiverConfirmed}
                    onChange={(e) => setForm((p) => ({ ...p, receiverConfirmed: e.target.checked }))}
                    className="w-4 h-4 accent-[#269DA5]"
                  />
                  Receiver confirms amount received and verified
                </label>

                <div className="pt-2">
                  <button
                    type="button"
                    disabled={!selectedCustomer || !selectedProject || numericAmount <= 0 || !form.receiverConfirmed}
                    onClick={() => setConfirmPayOpen(true)}
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] disabled:opacity-40 text-white font-bold text-base shadow-sm"
                  >
                    {t(language, 'pay_confirmGenerate')}
                  </button>
                </div>
              </div>
            </Card>
          </div>

          {/* Right Live Balance Summary & Receipt Card */}
          <div className="xl:col-span-4 space-y-5">
            <Card title="Live Balance Summary" subtitle="Calculated automatically from verified ledger">
              <div className="space-y-3 text-sm">
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">{t(language, 'pay_previousBalance')}</span>
                  <span className="font-bold text-[#102A43]">{formatINR(projFin.outstandingBalance)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">{t(language, 'pay_amountReceived')}</span>
                  <span className="font-bold text-[#269DA5]">- {formatINR(numericAmount)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">{t(language, 'pay_totalPaid')}</span>
                  <span className="font-bold text-[#102A43]">{formatINR(projectedTotalPaid)}</span>
                </div>
                <div className="flex justify-between p-3.5 rounded-xl hbt-glass-teal">
                  <span className="font-bold text-[#269DA5]">{t(language, 'pay_newBalance')}</span>
                  <span className="text-lg font-bold text-[#269DA5]">{formatINR(projectedNewBalance)}</span>
                </div>
              </div>
            </Card>

            {lastReceipt && (
              <Card title="Verified Receipt Ready" subtitle={lastReceipt.receipt_code}>
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-[#269DA5] font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5" />
                    Payment Posted to Ledger!
                  </div>
                  <div className="text-xs text-slate-600 space-y-1">
                    <div>Amount: <strong>{formatINR(lastReceipt.amount)}</strong></div>
                    <div>New Balance: <strong>{formatINR(lastReceipt.new_balance)}</strong></div>
                  </div>
                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const c = state.customers.find((x) => x.id === lastReceipt.customer_id);
                        const p = state.projects.find((x) => x.id === lastReceipt.project_id);
                        if (c && p) {
                          generatePaymentReceiptPDF({
                            payment: lastReceipt,
                            customer: c,
                            project: p,
                            totalPaidToDate: getProjectFinancials(p.id).totalPaid,
                          });
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold"
                    >
                      <FileDown className="w-4 h-4" />
                      Download PDF Receipt
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const c = state.customers.find((x) => x.id === lastReceipt.customer_id);
                        const p = state.projects.find((x) => x.id === lastReceipt.project_id);
                        if (c && p) {
                          generatePaymentReceiptWord({
                            payment: lastReceipt,
                            customer: c,
                            project: p,
                            totalPaidToDate: getProjectFinancials(p.id).totalPaid,
                          });
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#102A43]/30 bg-white text-[#102A43] text-sm font-semibold hover:bg-[#F0FAFB]"
                    >
                      <FileDown className="w-4 h-4 text-[#102A43]" />
                      Word Receipt (.docx)
                    </button>
                    <a
                      href={buildWhatsAppUrl(
                        lastReceipt.payer_phone,
                        `HARISHH BUILD TECH — Payment Receipt ${lastReceipt.receipt_code}\nAmount Received: ${formatINR(
                          lastReceipt.amount
                        )}\nMethod: ${lastReceipt.payment_method}\nRemaining Balance: ${formatINR(
                          lastReceipt.new_balance
                        )}\nThank you!`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-[#102A43] text-sm font-semibold hover:bg-slate-50"
                    >
                      <MessageCircle className="w-4 h-4 text-[#269DA5]" />
                      Share Receipt on WhatsApp
                    </a>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* TAB: GOLD PAYMENT ANALYTICS & FORECASTING */}
      {tab === 'analytics' && <GoldPaymentAnalytics />}

      {/* TAB 2: PROJECT-WISE LEDGER & IMMUTABLE AUDIT */}
      {tab === 'ledger' && (
        <Card
          title="Verified Payment Ledger"
          subtitle="Approved transactions cannot be silently edited or deleted. Use Audited Reversal / Adjustment."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F5F7F9] text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3">Receipt ID</th>
                  <th className="px-3 py-3">Date & Method</th>
                  <th className="px-3 py-3">Customer / Project</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3 text-right">New Balance</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.payments.map((pay) => {
                  const cust = state.customers.find((c) => c.id === pay.customer_id);
                  const proj = state.projects.find((p) => p.id === pay.project_id);
                  return (
                    <tr key={pay.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-3 font-mono text-xs font-bold">
                        {pay.receipt_code}
                        <div className="text-[11px] font-sans font-normal text-slate-500 uppercase">
                          {pay.entry_type}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium">{formatDate(pay.payment_date)}</div>
                        <div className="text-xs text-slate-500">
                          {pay.payment_method} {pay.transaction_ref ? `• ${pay.transaction_ref}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-[#102A43]">{cust?.name}</div>
                        <div className="text-xs text-slate-500">{proj?.name}</div>
                      </td>
                      <td className={`px-3 py-3 text-right font-bold ${pay.amount < 0 ? 'text-red-600' : 'text-[#269DA5]'}`}>
                        {formatINR(pay.amount)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold">{formatINR(pay.new_balance)}</td>
                      <td className="px-3 py-3">
                        <StatusBadge status={pay.status} language={language} />
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {cust && proj && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  generatePaymentReceiptPDF({
                                    payment: pay,
                                    customer: cust,
                                    project: proj,
                                    totalPaidToDate: getProjectFinancials(proj.id).totalPaid,
                                  })
                                }
                                className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100"
                                title="Download Receipt PDF"
                              >
                                <FileDown className="w-4 h-4 text-[#269DA5]" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  generatePaymentReceiptWord({
                                    payment: pay,
                                    customer: cust,
                                    project: proj,
                                    totalPaidToDate: getProjectFinancials(proj.id).totalPaid,
                                  })
                                }
                                className="px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-[#F0FAFB] text-[11px] font-bold text-[#102A43]"
                                title="Word Printout (.docx)"
                              >
                                DOCX
                              </button>
                            </>
                          )}
                          {pay.status === 'Approved' && pay.entry_type === 'payment' && (
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustTarget(pay);
                                setAdjustType('reversal');
                                setAdjustAmount(String(pay.amount));
                                setAdjustReason('');
                              }}
                              className="p-2 rounded-lg border border-slate-200 hover:bg-amber-50 text-amber-700"
                              title="Audited Reversal / Adjustment"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 3: PAYMENT SCHEDULES & OVERDUE REMINDERS */}
      {tab === 'schedules' && (
        <div className="space-y-6">
          <Card title="Add Payment Schedule Milestone">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const proj = state.projects.find((p) => p.id === schProjId);
                if (!proj || !schMilestone || !schDueAmount) return;
                await addPaymentSchedule({
                  project_id: proj.id,
                  customer_id: proj.customer_id,
                  milestone_name: schMilestone,
                  due_date: schDueDate,
                  due_amount: Number(schDueAmount),
                  paid_amount: 0,
                  status: schDueDate < today ? 'Overdue' : 'Pending',
                });
                setSchMilestone('');
                setSchDueAmount('');
              }}
              className="grid grid-cols-1 md:grid-cols-4 gap-3"
            >
              <select
                value={schProjId}
                onChange={(e) => setSchProjId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_code} — {p.name}
                  </option>
                ))}
              </select>
              <input
                required
                type="text"
                placeholder="Milestone stage..."
                value={schMilestone}
                onChange={(e) => setSchMilestone(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
              <input
                type="date"
                value={schDueDate}
                onChange={(e) => setSchDueDate(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
              <div className="flex gap-2">
                <input
                  required
                  type="number"
                  placeholder="Amount ₹"
                  value={schDueAmount}
                  onChange={(e) => setSchDueAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold shrink-0">
                  Add
                </button>
              </div>
            </form>
          </Card>

          <Card title="Payment Schedules & Overdue Reminders">
            <div className="space-y-3">
              {state.paymentSchedules.map((s) => {
                const cust = state.customers.find((c) => c.id === s.customer_id);
                const proj = state.projects.find((p) => p.id === s.project_id);
                return (
                  <div key={s.id} className="p-4 rounded-xl hbt-glass-inner flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#102A43]">{s.milestone_name}</span>
                        <StatusBadge status={s.status} language={language} />
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {cust?.name} • {proj?.name} • Due: {formatDate(s.due_date)} • Amount:{' '}
                        <strong>{formatINR(s.due_amount)}</strong>
                      </div>
                    </div>
                    <a
                      href={buildWhatsAppUrl(
                        cust?.phone,
                        `Dear ${cust?.name}, gentle reminder from HARISHH BUILD TECH regarding ${proj?.name} (${s.milestone_name}) payment of ${formatINR(
                          s.due_amount
                        )} due on ${formatDate(s.due_date)}.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#102A43]"
                    >
                      <MessageCircle className="w-4 h-4 text-[#269DA5]" />
                      WhatsApp Reminder
                    </a>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: EXPENSES */}
      {tab === 'expenses' && (
        <div className="space-y-6">
          <Card title="Record Project Expense">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!expProjId || !expAmt || !expDesc) return;
                await addExpense({
                  project_id: expProjId,
                  category: expCat,
                  description: expDesc,
                  amount: Number(expAmt),
                  expense_date: todayISO(),
                  payment_method: 'Bank Transfer',
                  vendor_name: expVendor || 'Direct Vendor',
                  status: 'Pending',
                });
                setExpDesc('');
                setExpAmt('');
                setExpVendor('');
              }}
              className="grid grid-cols-1 md:grid-cols-5 gap-3"
            >
              <select
                value={expProjId}
                onChange={(e) => setExpProjId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={expCat}
                onChange={(e) => setExpCat(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value="Cement & Concrete">Cement & Concrete</option>
                <option value="Steel & Reinforcement">Steel & Reinforcement</option>
                <option value="Labour & Subcontract">Labour & Subcontract</option>
                <option value="Site Equipment">Site Equipment</option>
                <option value="Transport & Other">Transport & Other</option>
              </select>
              <input
                required
                type="text"
                placeholder="Vendor name"
                value={expVendor}
                onChange={(e) => setExpVendor(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
              <input
                required
                type="text"
                placeholder="Description"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
              <div className="flex gap-2">
                <input
                  required
                  type="number"
                  min={1}
                  placeholder="Amount ₹"
                  value={expAmt}
                  onChange={(e) => setExpAmt(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold">
                  Save
                </button>
              </div>
            </form>
          </Card>

          <Card title="Project Expenses">
            <div className="space-y-2.5">
              {state.expenses.map((exp) => {
                const proj = state.projects.find((p) => p.id === exp.project_id);
                return (
                  <div key={exp.id} className="p-3.5 rounded-xl hbt-glass-inner flex flex-wrap justify-between items-center gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-500">{exp.expense_code}</span>
                        <StatusBadge status={exp.status} language={language} />
                      </div>
                      <div className="font-semibold text-sm text-[#102A43] mt-0.5">
                        {exp.category} — {exp.description}
                      </div>
                      <div className="text-xs text-slate-500">
                        {proj?.name} • Vendor: {exp.vendor_name} • {formatDate(exp.expense_date)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-[#102A43]">{formatINR(exp.amount)}</span>
                      {exp.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => approveExpense(exp.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#269DA5] text-white text-xs font-semibold"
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
        </div>
      )}

      {/* TAB 5: EXCEL IMPORT */}
      {tab === 'import' && <ExcelImportWizard />}

      {/* Financial Confirmation Modal */}
      <ConfirmModal
        open={confirmPayOpen}
        title="Confirm Verified Payment Entry?"
        message="Once confirmed, this payment is locked in the audited ledger and cannot be silently edited or deleted."
        details={[
          { label: 'Customer', value: selectedCustomer?.name || '' },
          { label: 'Project', value: selectedProject?.name || '' },
          { label: 'Amount Received', value: formatINR(numericAmount) },
          { label: 'Payment Method', value: form.paymentMethod },
          { label: 'New Project Balance', value: formatINR(projectedNewBalance) },
        ]}
        confirmLabel="Confirm & Generate Receipt"
        onConfirm={handleConfirmPayment}
        onCancel={() => setConfirmPayOpen(false)}
      />

      {/* Audited Reversal / Adjustment Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/45 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="hbt-glass-inner rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-lg font-bold text-[#102A43]">
              Audited Adjustment for {adjustTarget.receipt_code}
            </h3>
            <p className="text-xs text-slate-600">
              Original entry ({formatINR(adjustTarget.amount)}) stays in the audit trail. Enter adjustment details below:
            </p>
            <div>
              <label className="block text-xs font-bold mb-1">Correction Type</label>
              <select
                value={adjustType}
                onChange={(e) => setAdjustType(e.target.value as 'reversal' | 'adjustment')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="reversal">Full Reversal (-{formatINR(adjustTarget.amount)})</option>
                <option value="adjustment">Custom Adjustment (+/- ₹)</option>
              </select>
            </div>
            {adjustType === 'adjustment' && (
              <div>
                <label className="block text-xs font-bold mb-1">Adjustment Amount (negative reduces paid)</label>
                <input
                  type="number"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold mb-1">Mandatory Audit Reason *</label>
              <input
                required
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="e.g. Cheque bounced / Bank entry correction"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!adjustReason.trim()}
                onClick={async () => {
                  await createPaymentAdjustment({
                    parentPaymentId: adjustTarget.id,
                    entryType: adjustType,
                    amount: Number(adjustAmount || 0),
                    reason: adjustReason.trim(),
                  });
                  setAdjustTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold disabled:opacity-40"
              >
                Post Audited Entry
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
