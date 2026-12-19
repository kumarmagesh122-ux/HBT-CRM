import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Customer, Payment, Project, Quotation } from '../types/hbt';

const COMPANY_NAME = import.meta.env.VITE_COMPANY_NAME || 'HARISHH BUILD TECH';
const COMPANY_PHONE = import.meta.env.VITE_COMPANY_PHONE || '+91 98765 43210';
const COMPANY_ADDRESS = import.meta.env.VITE_COMPANY_ADDRESS || 'Coimbatore, Tamil Nadu';

const NAVY: [number, number, number] = [16, 42, 67]; // #102A43
const TEAL: [number, number, number] = [38, 157, 165]; // #269DA5
const SOFT_BG: [number, number, number] = [245, 247, 249]; // #F5F7F9

function inrPlain(n: number): string {
  return `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n || 0)}`;
}

let cachedLogoDataUrl: string | null = null;

async function getBrandLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  try {
    const resp = await fetch('/brand/hbt-logo.png');
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        cachedLogoDataUrl = String(reader.result);
        resolve(cachedLogoDataUrl);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function drawBrandedHeader(doc: jsPDF, subtitle: string) {
  // Pure white top header area with official HBT logo + Deep Navy/Teal rule
  const logo = await getBrandLogoDataUrl();
  if (logo) {
    // Original aspect ratio 869x179 (~4.85:1) -> 68mm x 14mm without distortion
    doc.addImage(logo, 'PNG', 14, 8, 68, 14);
  } else {
    doc.setTextColor(...NAVY);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(COMPANY_NAME, 14, 18);
  }

  doc.setTextColor(...NAVY);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('HBT ONE — OFFICIAL RECORD', 196, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`${COMPANY_ADDRESS} | ${COMPANY_PHONE}`, 196, 18.5, { align: 'right' });
  doc.text(subtitle, 196, 23.5, { align: 'right' });

  // Navy + Teal accent divider line
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.9);
  doc.line(14, 27, 150, 27);
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(1.4);
  doc.line(150, 27, 196, 27);
}

export async function generatePaymentReceiptPDF(params: {
  payment: Payment;
  customer: Customer;
  project: Project;
  totalPaidToDate: number;
}) {
  const { payment, customer, project, totalPaidToDate } = params;
  const doc = new jsPDF();

  await drawBrandedHeader(doc, 'Verified Customer Payment Receipt');

  // Title & Receipt Code
  doc.setTextColor(...NAVY);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('PAYMENT RECEIPT', 14, 39);
  doc.setFontSize(11);
  doc.setTextColor(...TEAL);
  doc.text(`Receipt No: ${payment.receipt_code}`, 196, 39, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Status: ${payment.status.toUpperCase()} (${payment.entry_type.toUpperCase()})`, 196, 45, {
    align: 'right',
  });

  // Customer & Project Details
  autoTable(doc, {
    startY: 50,
    theme: 'grid',
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    head: [['Customer & Project Details', 'Payment Information']],
    body: [
      [
        `Customer: ${customer.name} (${customer.customer_code})\nPhone: ${customer.phone}\nProject: ${project.name} (${project.project_code})\nSite: ${project.site_address}`,
        `Date: ${payment.payment_date} (${payment.payment_day})\nTime: ${payment.payment_time}\nMethod: ${payment.payment_method}\nReference: ${payment.transaction_ref || 'N/A'}\nPayer: ${payment.payer_name}`,
      ],
    ],
  });

  const yAfterInfo = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // Financial Breakdown
  autoTable(doc, {
    startY: yAfterInfo,
    theme: 'striped',
    alternateRowStyles: { fillColor: SOFT_BG },
    headStyles: { fillColor: TEAL, textColor: [255, 255, 255], fontStyle: 'bold' },
    head: [['Financial Summary', 'Amount']],
    body: [
      ['Approved Contract Value', inrPlain(project.contract_value)],
      ['Previous Outstanding Balance', inrPlain(payment.previous_balance)],
      ['Amount Received (This Entry)', inrPlain(payment.amount)],
      ['Total Paid to Date', inrPlain(totalPaidToDate)],
      ['Updated Outstanding Balance', inrPlain(payment.new_balance)],
    ],
  });

  const yAfterFin = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;

  // Signatures
  doc.setFontSize(10);
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.text('Payer Signature:', 14, yAfterFin);
  doc.text('Receiver Confirmation:', 125, yAfterFin);

  doc.setFont('helvetica', 'normal');
  if (payment.payer_signature_data && payment.payer_signature_data.startsWith('data:image')) {
    try {
      doc.addImage(payment.payer_signature_data, 'PNG', 14, yAfterFin + 3, 55, 22);
    } catch {
      doc.text('[Signed Electronically]', 14, yAfterFin + 14);
    }
  } else {
    doc.text(payment.payer_name || 'Signed', 14, yAfterFin + 14);
  }

  doc.text(`Confirmed by: ${payment.receiver_name}`, 125, yAfterFin + 10);
  doc.text(`Verified: ${payment.receiver_confirmed ? 'YES' : 'PENDING'}`, 125, yAfterFin + 17);

  if (payment.notes) {
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Notes: ${payment.notes}`, 14, yAfterFin + 34);
  }

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Audited system-generated receipt from HBT ONE (HARISHH BUILD TECH). Approved transactions cannot be silently altered.',
    14,
    284
  );

  doc.save(`${payment.receipt_code}-${customer.customer_code}.pdf`);
}

export async function generateQuotationPDF(params: {
  quotation: Quotation;
  customer: Customer;
  project: Project;
}) {
  const { quotation, customer, project } = params;
  const doc = new jsPDF();

  await drawBrandedHeader(doc, 'Official Construction Cost Quotation');

  doc.setTextColor(...NAVY);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('CONSTRUCTION QUOTATION', 14, 38);
  doc.setTextColor(...TEAL);
  doc.setFontSize(11);
  doc.text(`${quotation.quotation_code} (Rev v${quotation.version})`, 196, 38, { align: 'right' });

  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Customer: ${customer.name} (${customer.customer_code}) | Phone: ${customer.phone}`, 14, 46);
  doc.text(
    `Project: ${project.name} (${project.project_code}) | Area: ${quotation.built_up_sqft} sq.ft | Floors: ${quotation.floors} | Package: ${quotation.package_type}`,
    14,
    52
  );

  const allRows = [
    ...quotation.structural_items.map((i) => ['Structural', i.name, `${i.quantity} ${i.unit}`, inrPlain(i.rate), inrPlain(i.amount)]),
    ...quotation.material_labour_items.map((i) => ['Materials & Labour', i.name, `${i.quantity} ${i.unit}`, inrPlain(i.rate), inrPlain(i.amount)]),
    ...quotation.additional_items.map((i) => ['Additional Work', i.name, `${i.quantity} ${i.unit}`, inrPlain(i.rate), inrPlain(i.amount)]),
  ];

  autoTable(doc, {
    startY: 58,
    alternateRowStyles: { fillColor: SOFT_BG },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    head: [['Section', 'Item Description', 'Qty', 'Rate', 'Amount']],
    body: allRows,
  });

  const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: TEAL, textColor: [255, 255, 255] },
    body: [
      ['Subtotal', inrPlain(quotation.subtotal)],
      [`GST (${quotation.gst_percent}%)`, inrPlain(quotation.gst_amount)],
      ['Grand Total Estimate', inrPlain(quotation.total_amount)],
      [
        'Approx. Rate per Sq.Ft',
        quotation.built_up_sqft > 0 ? inrPlain(quotation.total_amount / quotation.built_up_sqft) : 'N/A',
      ],
    ],
    styles: { fontStyle: 'bold', fontSize: 10, textColor: NAVY },
  });

  doc.save(`${quotation.quotation_code}-v${quotation.version}.pdf`);
}

export async function generateTabularReportPDF(params: {
  title: string;
  subtitle: string;
  columns: string[];
  rows: (string | number)[][];
  filename: string;
}) {
  const doc = new jsPDF();
  await drawBrandedHeader(doc, params.subtitle);

  doc.setTextColor(...NAVY);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(params.title, 14, 38);

  autoTable(doc, {
    startY: 44,
    alternateRowStyles: { fillColor: SOFT_BG },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255] },
    head: [params.columns],
    body: params.rows,
    styles: { fontSize: 9 },
  });

  doc.save(params.filename);
}
