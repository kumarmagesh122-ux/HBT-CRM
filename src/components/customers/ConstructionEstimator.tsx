import React, { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  FileDown,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Save,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { EstimateLineItem, Quotation } from '../../types/hbt';
import { formatINR, useAutoSaveDraft } from '../../lib/format';
import { generateQuotationPDF } from '../../lib/pdf';
import { generateQuotationWord } from '../../lib/word';
import { Card, ConfirmModal, StatusBadge } from '../ui/CommonUI';
import { EstimatorCalculator } from './EstimatorCalculator';

const PACKAGE_RATES: Record<string, { structural: number; matLab: number }> = {
  'Economy Basic': { structural: 950, matLab: 800 },
  Standard: { structural: 1150, matLab: 950 },
  'Premium Turnkey': { structural: 1350, matLab: 1150 },
  Commercial: { structural: 1250, matLab: 1050 },
  'Industrial Standard': { structural: 750, matLab: 650 },
};

interface EstimatorDraft {
  customerId: string;
  projectId: string;
  builtUpSqft: number;
  floors: number;
  packageType: string;
  gstPercent: number;
  notes: string;
  structuralItems: EstimateLineItem[];
  materialLabourItems: EstimateLineItem[];
  additionalItems: EstimateLineItem[];
}

function makeDefaultItems(sqft: number, pkg: string) {
  const rates = PACKAGE_RATES[pkg] || PACKAGE_RATES.Standard;
  return {
    structural: [
      {
        id: 'st-1',
        name: 'Excavation, PCC & Foundation RCC',
        unit: 'sq.ft',
        quantity: sqft,
        rate: Math.round(rates.structural * 0.42),
        amount: sqft * Math.round(rates.structural * 0.42),
      },
      {
        id: 'st-2',
        name: 'Columns, Beams, Roof Slab & Brickwork',
        unit: 'sq.ft',
        quantity: sqft,
        rate: Math.round(rates.structural * 0.58),
        amount: sqft * Math.round(rates.structural * 0.58),
      },
    ],
    matLab: [
      {
        id: 'ml-1',
        name: 'Cement, Steel, M-Sand & Aggregates',
        unit: 'sq.ft',
        quantity: sqft,
        rate: Math.round(rates.matLab * 0.55),
        amount: sqft * Math.round(rates.matLab * 0.55),
      },
      {
        id: 'ml-2',
        name: 'Masonry, Plastering, Electrical & Plumbing Labour',
        unit: 'sq.ft',
        quantity: sqft,
        rate: Math.round(rates.matLab * 0.45),
        amount: sqft * Math.round(rates.matLab * 0.45),
      },
    ],
    additional: [
      {
        id: 'ad-1',
        name: 'Underground Sump, Septic Tank & Compound Wall',
        unit: 'Lump',
        quantity: 1,
        rate: 280000,
        amount: 280000,
      },
    ],
  };
}

const STEPS = [
  '1. Customer & Project',
  '2. Area & Floors',
  '3. Structural Costs',
  '4. Materials & Labour',
  '5. Additional Work',
  '6. Final Quotation',
];

export const ConstructionEstimator: React.FC<{
  initialCustomerId?: string;
  initialProjectId?: string;
  onSaved?: () => void;
}> = ({ initialCustomerId, initialProjectId, onSaved }) => {
  const { state, currentUser, saveQuotation, approveQuotation } = useCRM();
  const [step, setStep] = useState(0);
  const [showCalculator, setShowCalculator] = useState(true);
  const [savedQuotation, setSavedQuotation] = useState<Quotation | null>(null);
  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);

  const defaultCustomer = initialCustomerId || state.customers[0]?.id || '';
  const defaultProject =
    initialProjectId ||
    state.projects.find((p) => p.customer_id === defaultCustomer)?.id ||
    state.projects[0]?.id ||
    '';

  const initialDefaults = makeDefaultItems(1800, 'Standard');
  const { value: draft, setValue: setDraft, lastSavedAt, clearDraft } = useAutoSaveDraft<EstimatorDraft>(
    'construction_estimator',
    {
      customerId: defaultCustomer,
      projectId: defaultProject,
      builtUpSqft: 1800,
      floors: 2,
      packageType: 'Standard',
      gstPercent: 0,
      notes: 'Includes standard architectural & structural supervision by HARISHH BUILD TECH.',
      structuralItems: initialDefaults.structural,
      materialLabourItems: initialDefaults.matLab,
      additionalItems: initialDefaults.additional,
    }
  );

  const customerProjects = state.projects.filter((p) => p.customer_id === draft.customerId);
  const selectedCustomer = state.customers.find((c) => c.id === draft.customerId);
  const selectedProject = state.projects.find((p) => p.id === draft.projectId);

  const existingVersions = state.quotations.filter((q) => q.project_id === draft.projectId);
  const nextVersion = existingVersions.length > 0 ? Math.max(...existingVersions.map((q) => q.version)) + 1 : 1;

  const subtotal = useMemo(() => {
    const sum = (items: EstimateLineItem[]) => items.reduce((a, b) => a + Number(b.amount || 0), 0);
    return sum(draft.structuralItems) + sum(draft.materialLabourItems) + sum(draft.additionalItems);
  }, [draft]);

  const gstAmount = Math.round((subtotal * Number(draft.gstPercent || 0)) / 100);
  const grandTotal = subtotal + gstAmount;
  const perSqftRate = draft.builtUpSqft > 0 ? Math.round(grandTotal / draft.builtUpSqft) : 0;

  const applyAreaOrPackage = (sqft: number, pkg: string) => {
    const items = makeDefaultItems(sqft, pkg);
    setDraft((prev) => ({
      ...prev,
      builtUpSqft: sqft,
      packageType: pkg,
      structuralItems: items.structural,
      materialLabourItems: items.matLab,
    }));
  };

  const updateLine = (
    listKey: 'structuralItems' | 'materialLabourItems' | 'additionalItems',
    id: string,
    patch: Partial<EstimateLineItem>
  ) => {
    setDraft((prev) => ({
      ...prev,
      [listKey]: prev[listKey].map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, ...patch };
        updated.amount = Number(updated.quantity || 0) * Number(updated.rate || 0);
        return updated;
      }),
    }));
  };

  const addLine = (listKey: 'structuralItems' | 'materialLabourItems' | 'additionalItems') => {
    setDraft((prev) => ({
      ...prev,
      [listKey]: [
        ...prev[listKey],
        {
          id: `${listKey}-${Date.now()}`,
          name: 'New Cost Item',
          unit: 'sq.ft',
          quantity: prev.builtUpSqft,
          rate: 100,
          amount: prev.builtUpSqft * 100,
        },
      ],
    }));
  };

  const removeLine = (listKey: 'structuralItems' | 'materialLabourItems' | 'additionalItems', id: string) => {
    setDraft((prev) => ({
      ...prev,
      [listKey]: prev[listKey].filter((item) => item.id !== id),
    }));
  };

  const handleSaveEstimate = async () => {
    if (!draft.customerId || !draft.projectId) return;
    const saved = await saveQuotation({
      customer_id: draft.customerId,
      project_id: draft.projectId,
      version: nextVersion,
      built_up_sqft: draft.builtUpSqft,
      floors: draft.floors,
      package_type: draft.packageType,
      structural_items: draft.structuralItems,
      material_labour_items: draft.materialLabourItems,
      additional_items: draft.additionalItems,
      subtotal,
      gst_percent: draft.gstPercent,
      gst_amount: gstAmount,
      total_amount: grandTotal,
      status: 'Pending',
      notes: draft.notes,
    });
    setSavedQuotation(saved);
    clearDraft();
    onSaved?.();
  };

  const addCalculatedLine = (
    listKey: 'structuralItems' | 'materialLabourItems' | 'additionalItems',
    name: string,
    amount: number
  ) => {
    setDraft((prev) => ({
      ...prev,
      [listKey]: [
        ...prev[listKey],
        {
          id: `${listKey}-${Date.now()}`,
          name,
          unit: 'Lump',
          quantity: 1,
          rate: amount,
          amount,
        },
      ],
    }));
  };

  const renderItemTable = (
    listKey: 'structuralItems' | 'materialLabourItems' | 'additionalItems',
    items: EstimateLineItem[]
  ) => (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F5F7F9] text-slate-600 font-semibold border-b border-slate-200">
            <tr>
              <th className="px-3 py-2.5">Work / Item Description</th>
              <th className="px-3 py-2.5 w-24">Unit</th>
              <th className="px-3 py-2.5 w-28">Qty</th>
              <th className="px-3 py-2.5 w-32">Rate (₹)</th>
              <th className="px-3 py-2.5 w-36 text-right">Amount</th>
              <th className="px-3 py-2.5 w-12" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="p-2">
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) => updateLine(listKey, item.id, { name: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
                  />
                </td>
                <td className="p-2">
                  <select
                    value={item.unit}
                    onChange={(e) => updateLine(listKey, item.id, { unit: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-2 py-2 text-sm bg-white"
                  >
                    <option value="sq.ft">sq.ft</option>
                    <option value="Lump">Lump</option>
                    <option value="Nos">Nos</option>
                    <option value="Bags">Bags</option>
                    <option value="Tons">Tons</option>
                  </select>
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    min={0}
                    value={item.quantity}
                    onChange={(e) => updateLine(listKey, item.id, { quantity: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
                  />
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    min={0}
                    value={item.rate}
                    onChange={(e) => updateLine(listKey, item.id, { rate: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
                  />
                </td>
                <td className="p-2 text-right font-semibold text-[#102A43]">{formatINR(item.amount)}</td>
                <td className="p-2 text-center">
                  <button
                    type="button"
                    onClick={() => removeLine(listKey, item.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                    aria-label="Remove row"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={() => addLine(listKey)}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#102A43]"
      >
        <Plus className="w-4 h-4 text-[#269DA5]" />
        Add Row
      </button>
    </div>
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className={showCalculator ? 'xl:col-span-8' : 'xl:col-span-12'}>
        <Card
          title="Construction Cost Estimator (6-Step Wizard)"
          subtitle="Step-by-step cost calculation with revisions, PDF/Word quotation & customer approval"
          action={
            <div className="flex flex-wrap items-center gap-2.5">
              {lastSavedAt && <span className="text-xs text-slate-500">Draft saved at {lastSavedAt}</span>}
              <button
                type="button"
                onClick={() => setShowCalculator((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#269DA5]/40 bg-[#E6F6F7] text-[#102A43] text-xs font-bold hover:bg-[#D2EFF1]"
              >
                <Calculator className="w-3.5 h-3.5 text-[#269DA5]" />
                {showCalculator ? 'Hide Calculator' : 'Open Calculator'}
              </button>
              <span className="px-3 py-1 rounded-lg bg-[#F0FAFB] text-[#269DA5] text-sm font-bold border border-[#A7E1E5]">
                Total: {formatINR(grandTotal)}
              </span>
            </div>
          }
        >
      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-6">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`px-3 py-2.5 rounded-xl text-xs font-semibold text-left border transition-colors ${
              step === idx
                ? 'bg-[#269DA5] text-white border-[#269DA5]'
                : idx < step
                ? 'bg-[#F0FAFB] text-[#269DA5] border-[#A7E1E5]'
                : 'bg-[#F5F7F9] text-slate-600 border-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Step Panels */}
      {step === 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-semibold text-[#102A43] mb-1.5">Select Customer</label>
            <select
              value={draft.customerId}
              onChange={(e) => {
                const cid = e.target.value;
                const firstProj = state.projects.find((p) => p.customer_id === cid)?.id || '';
                setDraft((prev) => ({ ...prev, customerId: cid, projectId: firstProj }));
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm font-medium"
            >
              {state.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customer_code} — {c.name} ({c.city})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#102A43] mb-1.5">Select Project</label>
            <select
              value={draft.projectId}
              onChange={(e) => setDraft((prev) => ({ ...prev, projectId: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm font-medium"
            >
              {customerProjects.length === 0 ? (
                <option value="">No project found for this customer</option>
              ) : (
                customerProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_code} — {p.name}
                  </option>
                ))
              )}
            </select>
          </div>
          {selectedProject && (
            <div className="md:col-span-2 p-4 rounded-xl hbt-glass-inner flex flex-wrap justify-between gap-3 text-sm">
              <div>
                <span className="text-slate-500">Site Address:</span>{' '}
                <strong className="text-[#102A43]">{selectedProject.site_address}</strong>
              </div>
              <div>
                <span className="text-slate-500">Estimate Revision:</span>{' '}
                <strong className="text-[#269DA5]">v{nextVersion}</strong>
              </div>
            </div>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label className="block text-sm font-semibold text-[#102A43] mb-1.5">Built-up Area (sq.ft)</label>
            <input
              type="number"
              min={100}
              value={draft.builtUpSqft}
              onChange={(e) => applyAreaOrPackage(Number(e.target.value), draft.packageType)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base font-semibold"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#102A43] mb-1.5">Number of Floors</label>
            <select
              value={draft.floors}
              onChange={(e) => setDraft((prev) => ({ ...prev, floors: Number(e.target.value) }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base font-semibold"
            >
              <option value={1}>Ground Floor (G)</option>
              <option value={2}>Ground + 1 (G+1)</option>
              <option value={3}>Ground + 2 (G+2)</option>
              <option value={4}>Ground + 3 (G+3)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#102A43] mb-1.5">Construction Package</label>
            <select
              value={draft.packageType}
              onChange={(e) => applyAreaOrPackage(draft.builtUpSqft, e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base font-semibold"
            >
              {Object.keys(PACKAGE_RATES).map((pkg) => (
                <option key={pkg} value={pkg}>
                  {pkg}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {step === 2 && renderItemTable('structuralItems', draft.structuralItems)}
      {step === 3 && renderItemTable('materialLabourItems', draft.materialLabourItems)}

      {step === 4 && (
        <div className="space-y-5">
          {renderItemTable('additionalItems', draft.additionalItems)}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-sm font-semibold text-[#102A43] mb-1.5">GST / Tax (%)</label>
              <select
                value={draft.gstPercent}
                onChange={(e) => setDraft((prev) => ({ ...prev, gstPercent: Number(e.target.value) }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium"
              >
                <option value={0}>0% (Turnkey / Direct Labour)</option>
                <option value={5}>5% GST</option>
                <option value={12}>12% GST</option>
                <option value={18}>18% GST (Commercial)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#102A43] mb-1.5">Quotation Notes</label>
              <input
                type="text"
                value={draft.notes}
                onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl hbt-glass-inner">
              <div className="text-xs text-slate-500">Subtotal</div>
              <div className="text-lg font-bold text-[#102A43] mt-1">{formatINR(subtotal)}</div>
            </div>
            <div className="p-4 rounded-xl hbt-glass-inner">
              <div className="text-xs text-slate-500">GST ({draft.gstPercent}%)</div>
              <div className="text-lg font-bold text-[#102A43] mt-1">{formatINR(gstAmount)}</div>
            </div>
            <div className="p-4 rounded-xl hbt-glass-teal">
              <div className="text-xs text-[#269DA5] font-semibold">Final Estimate Total</div>
              <div className="text-2xl font-bold text-[#269DA5] mt-1">{formatINR(grandTotal)}</div>
            </div>
            <div className="p-4 rounded-xl hbt-glass-inner">
              <div className="text-xs text-slate-500">Effective Rate / Sq.Ft</div>
              <div className="text-lg font-bold text-[#102A43] mt-1">{formatINR(perSqftRate)} / sq.ft</div>
            </div>
          </div>

          {savedQuotation && (
            <div className="p-4 rounded-xl hbt-glass-teal flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#269DA5]" />
                <div>
                  <div className="text-sm font-bold text-[#102A43]">
                    Saved {savedQuotation.quotation_code} (v{savedQuotation.version})
                  </div>
                  <div className="text-xs text-slate-600">
                    Status: <StatusBadge status={savedQuotation.status} />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedCustomer && selectedProject && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        generateQuotationPDF({
                          quotation: savedQuotation,
                          customer: selectedCustomer,
                          project: selectedProject,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-[#102A43] hover:bg-slate-50"
                    >
                      <FileDown className="w-4 h-4 text-[#269DA5]" />
                      Download PDF Quotation
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        generateQuotationWord({
                          quotation: savedQuotation,
                          customer: selectedCustomer,
                          project: selectedProject,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#102A43]/30 bg-white text-sm font-semibold text-[#102A43] hover:bg-[#F0FAFB]"
                    >
                      <FileDown className="w-4 h-4 text-[#102A43]" />
                      Word Printout (.docx)
                    </button>
                  </>
                )}
                {savedQuotation.status === 'Pending' && currentUser.role === 'management' && (
                  <button
                    type="button"
                    onClick={() => setConfirmApproveOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#269DA5] hover:bg-[#1E7F86] text-white text-sm font-semibold"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve & Lock Contract Value
                  </button>
                )}
              </div>
            </div>
          )}

          {!savedQuotation && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSaveEstimate}
                disabled={!draft.projectId}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] disabled:opacity-50 text-white font-semibold text-sm"
              >
                <Save className="w-4 h-4" />
                Save Quotation (v{nextVersion})
              </button>
              {selectedCustomer && selectedProject && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      generateQuotationPDF({
                        quotation: {
                          id: 'preview',
                          quotation_code: `PREVIEW-v${nextVersion}`,
                          customer_id: draft.customerId,
                          project_id: draft.projectId,
                          version: nextVersion,
                          built_up_sqft: draft.builtUpSqft,
                          floors: draft.floors,
                          package_type: draft.packageType,
                          structural_items: draft.structuralItems,
                          material_labour_items: draft.materialLabourItems,
                          additional_items: draft.additionalItems,
                          subtotal,
                          gst_percent: draft.gstPercent,
                          gst_amount: gstAmount,
                          total_amount: grandTotal,
                          status: 'Pending',
                          created_at: new Date().toISOString(),
                        },
                        customer: selectedCustomer,
                        project: selectedProject,
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#102A43]"
                  >
                    <FileDown className="w-4 h-4 text-[#269DA5]" />
                    Preview PDF
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      generateQuotationWord({
                        quotation: {
                          id: 'preview',
                          quotation_code: `PREVIEW-v${nextVersion}`,
                          customer_id: draft.customerId,
                          project_id: draft.projectId,
                          version: nextVersion,
                          built_up_sqft: draft.builtUpSqft,
                          floors: draft.floors,
                          package_type: draft.packageType,
                          structural_items: draft.structuralItems,
                          material_labour_items: draft.materialLabourItems,
                          additional_items: draft.additionalItems,
                          subtotal,
                          gst_percent: draft.gstPercent,
                          gst_amount: gstAmount,
                          total_amount: grandTotal,
                          status: 'Pending',
                          created_at: new Date().toISOString(),
                        },
                        customer: selectedCustomer,
                        project: selectedProject,
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-[#102A43]/30 bg-white hover:bg-[#F0FAFB] text-sm font-semibold text-[#102A43]"
                  >
                    <FileDown className="w-4 h-4 text-[#102A43]" />
                    Word Printout (.docx)
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between pt-6 mt-6 border-t border-slate-100">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-[#102A43] disabled:opacity-40"
        >
          <ArrowLeft className="w-4 h-4" />
          Previous Step
        </button>
        {step < STEPS.length - 1 && (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#269DA5] hover:bg-[#1E7F86] text-white text-sm font-semibold"
          >
            Next Step
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <ConfirmModal
        open={confirmApproveOpen}
        title="Approve Quotation & Update Contract?"
        message="Approving this quotation sets the official project contract value for customer ledger and balance calculations."
        details={[
          { label: 'Quotation', value: savedQuotation?.quotation_code || '' },
          { label: 'Project', value: selectedProject?.name || '' },
          { label: 'Approved Value', value: formatINR(grandTotal) },
        ]}
        confirmLabel="Approve Quotation"
        onConfirm={async () => {
          if (savedQuotation) {
            await approveQuotation(savedQuotation.id);
            setSavedQuotation({ ...savedQuotation, status: 'Approved' });
          }
          setConfirmApproveOpen(false);
        }}
        onCancel={() => setConfirmApproveOpen(false)}
      />
    </Card>
      </div>

      {showCalculator && (
        <div className="xl:col-span-4">
          <EstimatorCalculator
            currentSqft={draft.builtUpSqft}
            currentFloors={draft.floors}
            onApplySqft={(sqft, floors) => {
              applyAreaOrPackage(sqft, draft.packageType);
              if (floors) setDraft((prev) => ({ ...prev, floors }));
            }}
            onAddCostItem={(section, name, amount) => addCalculatedLine(section, name, amount)}
          />
        </div>
      )}
    </div>
  );
};
