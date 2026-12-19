import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Copy,
  FileDown,
  History,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { PaymentMethod } from '../../types/hbt';
import { dayNameFromDate, formatDate, formatINR, todayISO } from '../../lib/format';
import { Card, ConfirmModal } from '../ui/CommonUI';

interface RawRow {
  rowIndex: number;
  data: Record<string, string | number>;
}

interface ValidatedRow {
  rowIndex: number;
  customerId: string;
  customerLabel: string;
  projectId: string;
  projectLabel: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  transactionRef: string;
  payerName: string;
  notes: string;
  status: 'valid' | 'duplicate' | 'error';
  reason?: string;
}

const TARGET_FIELDS = [
  { key: 'customer', label: 'Customer Name or ID *' },
  { key: 'project', label: 'Project Name or ID *' },
  { key: 'amount', label: 'Amount (₹) *' },
  { key: 'payment_date', label: 'Payment Date (YYYY-MM-DD) *' },
  { key: 'payment_method', label: 'Method (Cash/UPI/Bank Transfer/Cheque)' },
  { key: 'transaction_ref', label: 'Transaction Ref' },
  { key: 'payer_name', label: 'Payer Name' },
  { key: 'notes', label: 'Notes' },
] as const;

export const ExcelImportWizard: React.FC = () => {
  const { state, currentUser, recordImportBatch } = useCRM();

  const [step, setStep] = useState<number>(1);
  const [fileName, setFileName] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<RawRow[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);
  const [importDoneSummary, setImportDoneSummary] = useState<{
    imported: number;
    duplicates: number;
    errors: number;
  } | null>(null);

  const downloadSampleTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      {
        Customer: state.customers[0]?.customer_code || 'HBT-CUST-0001',
        Project: state.projects[0]?.project_code || 'HBT-PROJ-0001',
        Amount: 250000,
        Date: todayISO(),
        Method: 'UPI',
        Reference: `UPI-SAMPLE-${Date.now().toString().slice(-5)}`,
        Payer: state.customers[0]?.name || 'Customer Name',
        Notes: 'Stage milestone payment',
      },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'AccountsImport');
    XLSX.writeFile(wb, 'HBT-ONE-Accounts-Import-Template.xlsx');
  };

  const handleFileUpload = async (file: File) => {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const json = XLSX.utils.sheet_to_json<Record<string, string | number>>(sheet, { defval: '' });

    const cols = json.length > 0 ? Object.keys(json[0]) : [];
    const autoMap: Record<string, string> = {};
    cols.forEach((col) => {
      const lc = col.toLowerCase();
      if (lc.includes('cust') || lc.includes('client')) autoMap.customer = col;
      else if (lc.includes('proj') || lc.includes('site')) autoMap.project = col;
      else if (lc.includes('amount') || lc.includes('paid') || lc.includes('rs')) autoMap.amount = col;
      else if (lc.includes('date')) autoMap.payment_date = col;
      else if (lc.includes('method') || lc.includes('mode')) autoMap.payment_method = col;
      else if (lc.includes('ref') || lc.includes('utr') || lc.includes('cheque')) autoMap.transaction_ref = col;
      else if (lc.includes('payer') || lc.includes('from')) autoMap.payer_name = col;
      else if (lc.includes('note') || lc.includes('remark')) autoMap.notes = col;
    });

    setFileName(file.name);
    setHeaders(cols);
    setRawRows(json.map((data, idx) => ({ rowIndex: idx + 2, data })));
    setMapping(autoMap);
    setImportDoneSummary(null);
    setStep(2);
  };

  // Validate + Duplicate Detect
  const validatedRows: ValidatedRow[] = useMemo(() => {
    const seenKeys = new Set<string>();
    const existingRefs = new Set(
      state.payments
        .map((p) => p.transaction_ref?.trim().toLowerCase())
        .filter((x): x is string => Boolean(x))
    );
    const existingComboKeys = new Set(
      state.payments.map((p) => `${p.project_id}|${p.payment_date}|${p.amount}`)
    );

    return rawRows.map((row) => {
      const getVal = (field: string) => String(row.data[mapping[field]] ?? '').trim();
      const custInput = getVal('customer');
      const projInput = getVal('project');
      const amountRaw = Number(String(getVal('amount')).replace(/[^0-9.-]/g, ''));
      const rawDate = getVal('payment_date');
      const methodRaw = getVal('payment_method') || 'Bank Transfer';
      const ref = getVal('transaction_ref');
      const payer = getVal('payer_name');
      const notes = getVal('notes');

      const matchedCustomer = state.customers.find(
        (c) =>
          c.customer_code.toLowerCase() === custInput.toLowerCase() ||
          c.name.toLowerCase() === custInput.toLowerCase()
      );
      const matchedProject = state.projects.find(
        (p) =>
          p.project_code.toLowerCase() === projInput.toLowerCase() ||
          p.name.toLowerCase() === projInput.toLowerCase()
      );

      if (!matchedCustomer) {
        return {
          rowIndex: row.rowIndex,
          customerId: '',
          customerLabel: custInput || '(Missing)',
          projectId: '',
          projectLabel: projInput,
          amount: amountRaw || 0,
          paymentDate: rawDate,
          paymentMethod: 'Bank Transfer',
          transactionRef: ref,
          payerName: payer,
          notes,
          status: 'error',
          reason: `Customer "${custInput}" not found`,
        };
      }

      const project =
        matchedProject || state.projects.find((p) => p.customer_id === matchedCustomer.id);
      if (!project) {
        return {
          rowIndex: row.rowIndex,
          customerId: matchedCustomer.id,
          customerLabel: matchedCustomer.name,
          projectId: '',
          projectLabel: projInput || '(Missing)',
          amount: amountRaw || 0,
          paymentDate: rawDate,
          paymentMethod: 'Bank Transfer',
          transactionRef: ref,
          payerName: payer,
          notes,
          status: 'error',
          reason: `Project "${projInput}" not found for customer`,
        };
      }

      if (!Number.isFinite(amountRaw) || amountRaw <= 0) {
        return {
          rowIndex: row.rowIndex,
          customerId: matchedCustomer.id,
          customerLabel: matchedCustomer.name,
          projectId: project.id,
          projectLabel: project.name,
          amount: 0,
          paymentDate: rawDate,
          paymentMethod: 'Bank Transfer',
          transactionRef: ref,
          payerName: payer,
          notes,
          status: 'error',
          reason: 'Invalid or non-positive amount',
        };
      }

      const normalizedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayISO();
      const allowedMethods: PaymentMethod[] = ['Cash', 'UPI', 'Bank Transfer', 'Cheque'];
      const matchedMethod =
        allowedMethods.find((m) => m.toLowerCase() === methodRaw.toLowerCase()) || 'Bank Transfer';

      const comboKey = `${project.id}|${normalizedDate}|${amountRaw}`;
      const refKey = ref.toLowerCase();

      if ((refKey && existingRefs.has(refKey)) || existingComboKeys.has(comboKey) || seenKeys.has(comboKey)) {
        return {
          rowIndex: row.rowIndex,
          customerId: matchedCustomer.id,
          customerLabel: matchedCustomer.name,
          projectId: project.id,
          projectLabel: project.name,
          amount: amountRaw,
          paymentDate: normalizedDate,
          paymentMethod: matchedMethod,
          transactionRef: ref,
          payerName: payer || matchedCustomer.name,
          notes,
          status: 'duplicate',
          reason: refKey && existingRefs.has(refKey) ? `Duplicate Ref (${ref})` : 'Duplicate date + amount for project',
        };
      }

      seenKeys.add(comboKey);
      if (refKey) existingRefs.add(refKey);

      return {
        rowIndex: row.rowIndex,
        customerId: matchedCustomer.id,
        customerLabel: matchedCustomer.name,
        projectId: project.id,
        projectLabel: project.name,
        amount: amountRaw,
        paymentDate: normalizedDate,
        paymentMethod: matchedMethod,
        transactionRef: ref,
        payerName: payer || matchedCustomer.name,
        notes,
        status: 'valid',
      };
    });
  }, [rawRows, mapping, state.customers, state.projects, state.payments]);

  const validRows = validatedRows.filter((r) => r.status === 'valid');
  const duplicateRows = validatedRows.filter((r) => r.status === 'duplicate');
  const errorRows = validatedRows.filter((r) => r.status === 'error');

  const handleConfirmImport = async () => {
    await recordImportBatch({
      batch: {
        file_name: fileName,
        total_rows: validatedRows.length,
        imported_rows: validRows.length,
        duplicate_rows: duplicateRows.length,
        error_rows: errorRows.length,
        column_mapping: mapping,
        error_summary: errorRows.map((e) => `Row ${e.rowIndex}: ${e.reason}`),
      },
      paymentsToInsert: validRows.map((r) => ({
        customer_id: r.customerId,
        project_id: r.projectId,
        amount: r.amount,
        entry_type: 'payment',
        payment_date: r.paymentDate,
        payment_day: dayNameFromDate(r.paymentDate),
        payment_time: '12:00',
        payment_method: r.paymentMethod,
        transaction_ref: r.transactionRef,
        payer_name: r.payerName,
        receiver_name: currentUser.full_name,
        receiver_confirmed: true,
        status: 'Approved',
        notes: r.notes || `Imported from ${fileName}`,
      })),
    });

    setImportDoneSummary({
      imported: validRows.length,
      duplicates: duplicateRows.length,
      errors: errorRows.length,
    });
    setConfirmImportOpen(false);
    setStep(8);
  };

  return (
    <div className="space-y-6">
      <Card
        title="Import Accounts (XLSX / CSV)"
        subtitle="8-Step audited spreadsheet import with column mapping, validation & duplicate protection"
        action={
          <button
            type="button"
            onClick={downloadSampleTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#102A43]"
          >
            <FileDown className="w-4 h-4 text-[#269DA5]" />
            Sample XLSX Template
          </button>
        }
      >
        {/* 8-Step Progress Bar */}
        <div className="grid grid-cols-4 lg:grid-cols-8 gap-1.5 mb-6 text-[11px] font-semibold">
          {[
            '1. Upload',
            '2. Preview',
            '3. Map Columns',
            '4. Validate',
            '5. Duplicates',
            '6. Errors',
            '7. Confirm',
            '8. Summary',
          ].map((label, i) => {
            const num = i + 1;
            return (
              <div
                key={label}
                className={`px-2 py-2 rounded-lg text-center border ${
                  step === num
                    ? 'bg-[#269DA5] text-white border-[#269DA5]'
                    : step > num
                    ? 'bg-[#F0FAFB] text-[#269DA5] border-[#A7E1E5]'
                    : 'bg-[#F5F7F9] text-slate-500 border-slate-200'
                }`}
              >
                {label}
              </div>
            );
          })}
        </div>

        {/* Step 1: Upload */}
        {step === 1 && (
          <div className="border-2 border-dashed border-slate-300 rounded-xl p-10 text-center bg-[#F5F7F9]/60">
            <FileSpreadsheet className="w-12 h-12 text-[#269DA5] mx-auto mb-3" />
            <h4 className="text-base font-bold text-[#102A43]">Upload Excel (.xlsx / .xls) or CSV File</h4>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              Existing financial records are always preserved. Duplicate references are automatically flagged.
            </p>
            <label className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white font-semibold text-sm cursor-pointer">
              <Upload className="w-4 h-4" />
              Choose Spreadsheet File
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileUpload(f);
                }}
              />
            </label>
          </div>
        )}

        {/* Step 2: Preview Raw Records */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="text-sm font-semibold text-[#102A43]">
              File: {fileName} — {rawRows.length} rows detected
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-72">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7F9] border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    {headers.map((h) => (
                      <th key={h} className="px-3 py-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rawRows.slice(0, 10).map((r) => (
                    <tr key={r.rowIndex}>
                      <td className="px-3 py-2 font-mono text-slate-500">{r.rowIndex}</td>
                      {headers.map((h) => (
                        <td key={h} className="px-3 py-2">
                          {String(r.data[h] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              >
                Upload Another File
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-5 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold"
              >
                Next: Map Columns
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Map Columns */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {TARGET_FIELDS.map((tf) => (
                <div key={tf.key}>
                  <label className="block text-sm font-semibold text-[#102A43] mb-1">{tf.label}</label>
                  <select
                    value={mapping[tf.key] || ''}
                    onChange={(e) => setMapping((prev) => ({ ...prev, [tf.key]: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="">-- Not Mapped --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="flex justify-between pt-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(6)}
                className="px-5 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold"
              >
                Validate, Check Duplicates & Review
              </button>
            </div>
          </div>
        )}

        {/* Steps 4-7: Validation, Duplicates, Errors, Confirm */}
        {step >= 4 && step <= 7 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl hbt-glass-teal flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#269DA5]" />
                <div>
                  <div className="text-xs text-[#269DA5] font-semibold">Valid Ready to Import</div>
                  <div className="text-xl font-bold text-[#102A43]">{validRows.length}</div>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-3">
                <Copy className="w-5 h-5 text-amber-700" />
                <div>
                  <div className="text-xs text-amber-800 font-semibold">Duplicates Skipped</div>
                  <div className="text-xl font-bold text-amber-900">{duplicateRows.length}</div>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                <div>
                  <div className="text-xs text-red-700 font-semibold">Validation Errors</div>
                  <div className="text-xl font-bold text-red-900">{errorRows.length}</div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-80">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7F9] border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Customer</th>
                    <th className="px-3 py-2">Project</th>
                    <th className="px-3 py-2">Amount</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Status / Issue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {validatedRows.map((r) => (
                    <tr key={r.rowIndex} className={r.status === 'error' ? 'bg-red-50/50' : r.status === 'duplicate' ? 'bg-amber-50/40' : ''}>
                      <td className="px-3 py-2 font-mono">{r.rowIndex}</td>
                      <td className="px-3 py-2 font-semibold">{r.customerLabel}</td>
                      <td className="px-3 py-2">{r.projectLabel}</td>
                      <td className="px-3 py-2 font-semibold">{formatINR(r.amount)}</td>
                      <td className="px-3 py-2">{r.paymentDate}</td>
                      <td className="px-3 py-2">
                        {r.status === 'valid' && <span className="text-[#269DA5] font-semibold">Ready</span>}
                        {r.status !== 'valid' && <span className="text-red-700 font-semibold">{r.reason}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              >
                Back to Mapping
              </button>
              <button
                type="button"
                disabled={validRows.length === 0}
                onClick={() => setConfirmImportOpen(true)}
                className="px-5 py-2.5 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] disabled:opacity-40 text-white text-sm font-semibold"
              >
                Confirm Import ({validRows.length} Records)
              </button>
            </div>
          </div>
        )}

        {/* Step 8: Summary */}
        {step === 8 && importDoneSummary && (
          <div className="p-6 rounded-xl hbt-glass-teal space-y-3">
            <div className="flex items-center gap-2 text-lg font-bold text-[#269DA5]">
              <CheckCircle2 className="w-6 h-6" />
              Import Completed & Audited
            </div>
            <p className="text-sm text-[#102A43]">
              <strong>{importDoneSummary.imported}</strong> verified payment entries added to project ledgers.{' '}
              <strong>{importDoneSummary.duplicates}</strong> duplicates skipped,{' '}
              <strong>{importDoneSummary.errors}</strong> rows had errors.
            </p>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 rounded-xl bg-[#269DA5] text-white text-sm font-semibold"
            >
              Import Another File
            </button>
          </div>
        )}
      </Card>

      {/* Import Audit History */}
      <Card title="Import Audit History" subtitle="Complete log of all spreadsheet imports">
        {state.importBatches.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <History className="w-4 h-4" />
            No spreadsheet imports recorded yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {state.importBatches.map((b) => (
              <div key={b.id} className="p-3.5 rounded-xl hbt-glass-inner flex flex-wrap justify-between gap-2 text-sm">
                <div>
                  <div className="font-bold text-[#102A43]">{b.file_name}</div>
                  <div className="text-xs text-slate-500">
                    Imported by {b.imported_by} • {formatDate(b.created_at)}
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <span className="text-[#269DA5]">{b.imported_rows} Imported</span>
                  <span className="text-amber-700">{b.duplicate_rows} Duplicates</span>
                  <span className="text-red-700">{b.error_rows} Errors</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmModal
        open={confirmImportOpen}
        title="Confirm Audited Accounts Import?"
        message="This will append verified payment records to the project ledgers and save an audit batch entry. Existing records remain untouched."
        details={[
          { label: 'File', value: fileName },
          { label: 'Records to Import', value: String(validRows.length) },
          { label: 'Duplicates Skipped', value: String(duplicateRows.length) },
          {
            label: 'Total Import Value',
            value: formatINR(validRows.reduce((s, r) => s + r.amount, 0)),
          },
        ]}
        confirmLabel="Confirm & Post to Ledger"
        onConfirm={handleConfirmImport}
        onCancel={() => setConfirmImportOpen(false)}
      />
    </div>
  );
};
