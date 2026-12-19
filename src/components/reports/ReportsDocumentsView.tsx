import React from 'react';
import * as XLSX from 'xlsx';
import {
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  Download,
  Building2,
  Wallet,
  Package,
  Users,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { formatDate, formatINR, todayISO } from '../../lib/format';
import { generateTabularReportPDF } from '../../lib/pdf';
import { generateTabularReportWord } from '../../lib/word';
import { Card } from '../ui/CommonUI';

export const ReportsDocumentsView: React.FC = () => {
  const { state, currentUser, getProjectFinancials } = useCRM();

  const canSeeFinancial = ['management', 'accountant'].includes(currentUser.role);

  const exportFullBackupJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HBT-ONE-Backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = (sheetName: string, filename: string, rows: Record<string, string | number>[]) => {
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, filename);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#102A43]">Reports & Documents</h1>
          <p className="text-sm text-slate-600">
            One-click PDF reports, Excel exports, document vault & full company backup
          </p>
        </div>
        {currentUser.role === 'management' && (
          <button
            type="button"
            onClick={exportFullBackupJSON}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#102A43] text-white text-sm font-semibold"
          >
            <Download className="w-4 h-4" />
            Download Full JSON Backup
          </button>
        )}
      </div>

      {/* Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {canSeeFinancial && (
          <Card title="Customer & Project Financial Report" subtitle="Contract value, verified paid, expenses & balance">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() =>
                  generateTabularReportPDF({
                    title: 'Project Financial Summary',
                    subtitle: `Generated on ${todayISO()}`,
                    columns: ['Code', 'Project', 'Contract', 'Paid', 'Balance', 'Expenses'],
                    rows: state.projects.map((p) => {
                      const f = getProjectFinancials(p.id);
                      return [
                        p.project_code,
                        p.name,
                        formatINR(f.contractValue),
                        formatINR(f.totalPaid),
                        formatINR(f.outstandingBalance),
                        formatINR(f.totalExpenses),
                      ];
                    }),
                    filename: `HBT-Financial-Report-${todayISO()}.pdf`,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold"
              >
                <FileDown className="w-4 h-4" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  generateTabularReportWord({
                    title: 'Project Financial Summary',
                    subtitle: `Generated on ${todayISO()}`,
                    columns: ['Code', 'Project', 'Contract', 'Paid', 'Balance', 'Expenses'],
                    rows: state.projects.map((p) => {
                      const f = getProjectFinancials(p.id);
                      return [
                        p.project_code,
                        p.name,
                        formatINR(f.contractValue),
                        formatINR(f.totalPaid),
                        formatINR(f.outstandingBalance),
                        formatINR(f.totalExpenses),
                      ];
                    }),
                    filename: `HBT-Financial-Report-${todayISO()}.docx`,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#102A43]/30 bg-white hover:bg-[#F0FAFB] text-[#102A43] text-sm font-semibold"
              >
                <FileDown className="w-4 h-4 text-[#102A43]" />
                Word Printout (.docx)
              </button>
              <button
                type="button"
                onClick={() =>
                  exportExcel(
                    'FinancialSummary',
                    `HBT-Financial-Report-${todayISO()}.xlsx`,
                    state.projects.map((p) => {
                      const f = getProjectFinancials(p.id);
                      return {
                        ProjectCode: p.project_code,
                        ProjectName: p.name,
                        ContractValue: f.contractValue,
                        TotalPaid: f.totalPaid,
                        OutstandingBalance: f.outstandingBalance,
                        TotalExpenses: f.totalExpenses,
                      };
                    })
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#269DA5]" />
                Export Excel
              </button>
            </div>
          </Card>
        )}

        <Card title="Project & Site Progress Report" subtitle="Active sites, physical completion & status">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() =>
                generateTabularReportPDF({
                  title: 'Site Progress Report',
                  subtitle: `Generated on ${todayISO()}`,
                  columns: ['Code', 'Project', 'Type', 'Area', 'Progress', 'Status'],
                  rows: state.projects.map((p) => [
                    p.project_code,
                    p.name,
                    p.project_type,
                    `${p.built_up_sqft} sq.ft`,
                    `${p.progress_percent}%`,
                    p.status,
                  ]),
                  filename: `HBT-Site-Progress-${todayISO()}.pdf`,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold"
            >
              <Building2 className="w-4 h-4" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() =>
                generateTabularReportWord({
                  title: 'Site Progress Report',
                  subtitle: `Generated on ${todayISO()}`,
                  columns: ['Code', 'Project', 'Type', 'Area', 'Progress', 'Status'],
                  rows: state.projects.map((p) => [
                    p.project_code,
                    p.name,
                    p.project_type,
                    `${p.built_up_sqft} sq.ft`,
                    `${p.progress_percent}%`,
                    p.status,
                  ]),
                  filename: `HBT-Site-Progress-${todayISO()}.docx`,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#102A43]/30 bg-white hover:bg-[#F0FAFB] text-[#102A43] text-sm font-semibold"
            >
              <FileDown className="w-4 h-4 text-[#102A43]" />
              Word Printout (.docx)
            </button>
          </div>
        </Card>

        <Card title="Material Stock & Shortage Report" subtitle="Opening, closing stock & reorder alerts">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() =>
                generateTabularReportPDF({
                  title: 'Material Stock Report',
                  subtitle: `Generated on ${todayISO()}`,
                  columns: ['Code', 'Material', 'Opening', 'Closing', 'Reorder Level', 'Status'],
                  rows: state.materials.map((m) => [
                    m.material_code,
                    m.name,
                    `${m.opening_stock} ${m.unit}`,
                    `${m.current_stock} ${m.unit}`,
                    `${m.reorder_level} ${m.unit}`,
                    m.current_stock <= m.reorder_level ? 'LOW STOCK' : 'OK',
                  ]),
                  filename: `HBT-Materials-${todayISO()}.pdf`,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold"
            >
              <Package className="w-4 h-4" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() =>
                generateTabularReportWord({
                  title: 'Material Stock Report',
                  subtitle: `Generated on ${todayISO()}`,
                  columns: ['Code', 'Material', 'Opening', 'Closing', 'Reorder Level', 'Status'],
                  rows: state.materials.map((m) => [
                    m.material_code,
                    m.name,
                    `${m.opening_stock} ${m.unit}`,
                    `${m.current_stock} ${m.unit}`,
                    `${m.reorder_level} ${m.unit}`,
                    m.current_stock <= m.reorder_level ? 'LOW STOCK' : 'OK',
                  ]),
                  filename: `HBT-Materials-${todayISO()}.docx`,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#102A43]/30 bg-white hover:bg-[#F0FAFB] text-[#102A43] text-sm font-semibold"
            >
              <FileDown className="w-4 h-4 text-[#102A43]" />
              Word Printout (.docx)
            </button>
          </div>
        </Card>

        <Card title="Labour Wages & Attendance Summary" subtitle="Earned wages, advances & pending balances">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() =>
                generateTabularReportPDF({
                  title: 'Labour Wage Summary',
                  subtitle: `Generated on ${todayISO()}`,
                  columns: ['Code', 'Worker', 'Trade', 'Earned', 'Paid', 'Pending'],
                  rows: state.labourers.map((l) => {
                    const earned = state.labourAttendance
                      .filter((a) => a.labourer_id === l.id)
                      .reduce((s, a) => s + a.wage_earned, 0);
                    const paid = state.labourPayments
                      .filter((p) => p.labourer_id === l.id)
                      .reduce((s, p) => s + p.amount, 0);
                    return [
                      l.labour_code,
                      l.name,
                      l.trade,
                      formatINR(earned),
                      formatINR(paid),
                      formatINR(earned - paid),
                    ];
                  }),
                  filename: `HBT-Labour-Wages-${todayISO()}.pdf`,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold"
            >
              <Users className="w-4 h-4" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() =>
                generateTabularReportWord({
                  title: 'Labour Wage Summary',
                  subtitle: `Generated on ${todayISO()}`,
                  columns: ['Code', 'Worker', 'Trade', 'Earned', 'Paid', 'Pending'],
                  rows: state.labourers.map((l) => {
                    const earned = state.labourAttendance
                      .filter((a) => a.labourer_id === l.id)
                      .reduce((s, a) => s + a.wage_earned, 0);
                    const paid = state.labourPayments
                      .filter((p) => p.labourer_id === l.id)
                      .reduce((s, p) => s + p.amount, 0);
                    return [
                      l.labour_code,
                      l.name,
                      l.trade,
                      formatINR(earned),
                      formatINR(paid),
                      formatINR(earned - paid),
                    ];
                  }),
                  filename: `HBT-Labour-Wages-${todayISO()}.docx`,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#102A43]/30 bg-white hover:bg-[#F0FAFB] text-[#102A43] text-sm font-semibold"
            >
              <FileDown className="w-4 h-4 text-[#102A43]" />
              Word Printout (.docx)
            </button>
          </div>
        </Card>
      </div>

      {/* Document Vault */}
      <Card title="Company Document Vault" subtitle="Drawings, plan approvals, agreements & KYC documents">
        <div className="space-y-2.5">
          {state.projectDocuments.map((doc) => {
            const proj = state.projects.find((p) => p.id === doc.project_id);
            return (
              <div key={doc.id} className="p-3.5 rounded-xl hbt-glass-inner flex items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-3">
                  <FolderOpen className="w-5 h-5 text-[#269DA5]" />
                  <div>
                    <div className="font-semibold text-[#102A43]">{doc.title}</div>
                    <div className="text-xs text-slate-500">
                      {doc.doc_type} • {proj?.name || 'General'} • {formatDate(doc.created_at)}
                    </div>
                  </div>
                </div>
                {doc.file_url !== '#' && (
                  <a
                    href={doc.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
                  >
                    Open
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
};
