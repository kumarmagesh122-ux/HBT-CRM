import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { Customer, Payment, Project, Quotation } from '../types/hbt';

const COMPANY_NAME = import.meta.env.VITE_COMPANY_NAME || 'HARISHH BUILD TECH';
const COMPANY_PHONE = import.meta.env.VITE_COMPANY_PHONE || '+91 98765 43210';
const COMPANY_ADDRESS = import.meta.env.VITE_COMPANY_ADDRESS || 'Coimbatore, Tamil Nadu';

const NAVY_HEX = '102A43';
const TEAL_HEX = '269DA5';
const SOFT_BG_HEX = 'F5F7F9';
const BORDER_HEX = 'CBD5E1';

function inrPlain(n: number): string {
  return `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n || 0)}`;
}

async function fetchImageUint8Array(url: string): Promise<Uint8Array | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const buf = await resp.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  try {
    const base64 = dataUrl.split(',')[1];
    if (!base64) return null;
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function buildBrandedHeaderParagraphs(docTitle: string, subtitle: string): Promise<Paragraph[]> {
  const logoBytes = await fetchImageUint8Array('/brand/hbt-logo.png');
  const paragraphs: Paragraph[] = [];

  if (logoBytes) {
    paragraphs.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [
          new ImageRun({
            data: logoBytes,
            transformation: { width: 240, height: 49 },
            type: 'png',
          }),
        ],
      })
    );
  } else {
    paragraphs.push(
      new Paragraph({
        children: [new TextRun({ text: COMPANY_NAME, bold: true, size: 32, color: NAVY_HEX })],
      })
    );
  }

  paragraphs.push(
    new Paragraph({
      spacing: { after: 80 },
      border: {
        bottom: { color: TEAL_HEX, space: 6, style: BorderStyle.SINGLE, size: 12 },
      },
      children: [
        new TextRun({
          text: `${COMPANY_ADDRESS}  |  ${COMPANY_PHONE}  |  HBT ONE Official Printout`,
          size: 18,
          color: '475569',
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 180, after: 60 },
      children: [new TextRun({ text: docTitle, bold: true, size: 28, color: NAVY_HEX })],
    }),
    new Paragraph({
      spacing: { after: 180 },
      children: [new TextRun({ text: subtitle, size: 20, color: TEAL_HEX, bold: true })],
    })
  );

  return paragraphs;
}

function makeStyledTable(headers: string[], rows: Array<Array<string | number>>): Table {
  const borderSpec = { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX };

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(
      (h) =>
        new TableCell({
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: NAVY_HEX },
          borders: { top: borderSpec, bottom: borderSpec, left: borderSpec, right: borderSpec },
          margins: { top: 100, bottom: 100, left: 120, right: 120 },
          children: [
            new Paragraph({
              children: [new TextRun({ text: h, bold: true, size: 20, color: 'FFFFFF' })],
            }),
          ],
        })
    ),
  });

  const bodyRows = rows.map(
    (r, idx) =>
      new TableRow({
        children: r.map(
          (cell) =>
            new TableCell({
              shading:
                idx % 2 === 1
                  ? { type: ShadingType.CLEAR, color: 'auto', fill: SOFT_BG_HEX }
                  : undefined,
              borders: { top: borderSpec, bottom: borderSpec, left: borderSpec, right: borderSpec },
              margins: { top: 80, bottom: 80, left: 120, right: 120 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: String(cell ?? ''), size: 19, color: NAVY_HEX })],
                }),
              ],
            })
        ),
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...bodyRows],
  });
}

export async function generatePaymentReceiptWord(params: {
  payment: Payment;
  customer: Customer;
  project: Project;
  totalPaidToDate: number;
}) {
  const { payment, customer, project, totalPaidToDate } = params;
  const header = await buildBrandedHeaderParagraphs(
    'OFFICIAL PAYMENT RECEIPT',
    `Receipt No: ${payment.receipt_code}   •   Status: ${payment.status.toUpperCase()} (${payment.entry_type.toUpperCase()})`
  );

  const infoTable = makeStyledTable(
    ['Customer & Project Details', 'Payment Details'],
    [
      [
        `Customer: ${customer.name} (${customer.customer_code})\nPhone: ${customer.phone}\nProject: ${project.name} (${project.project_code})\nSite: ${project.site_address}`,
        `Date: ${payment.payment_date} (${payment.payment_day})\nTime: ${payment.payment_time}\nMethod: ${payment.payment_method}\nReference: ${payment.transaction_ref || 'N/A'}\nPayer: ${payment.payer_name}`,
      ],
    ]
  );

  const summaryTable = makeStyledTable(
    ['Financial Breakdown', 'Amount'],
    [
      ['Approved Contract Value', inrPlain(project.contract_value)],
      ['Previous Outstanding Balance', inrPlain(payment.previous_balance)],
      ['Amount Received (This Entry)', inrPlain(payment.amount)],
      ['Total Paid to Date', inrPlain(totalPaidToDate)],
      ['Updated Outstanding Balance', inrPlain(payment.new_balance)],
    ]
  );

  const sigChildren: Paragraph[] = [
    new Paragraph({
      spacing: { before: 240, after: 80 },
      children: [
        new TextRun({ text: 'Payer Signature & Receiver Confirmation', bold: true, size: 22, color: NAVY_HEX }),
      ],
    }),
  ];

  if (payment.payer_signature_data && payment.payer_signature_data.startsWith('data:image')) {
    const sigBytes = dataUrlToUint8Array(payment.payer_signature_data);
    if (sigBytes) {
      sigChildren.push(
        new Paragraph({
          children: [
            new ImageRun({
              data: sigBytes,
              transformation: { width: 170, height: 55 },
              type: 'png',
            }),
          ],
        })
      );
    }
  }

  sigChildren.push(
    new Paragraph({
      spacing: { before: 80 },
      children: [
        new TextRun({
          text: `Payer: ${payment.payer_name}    |    Receiver: ${payment.receiver_name} (${
            payment.receiver_confirmed ? 'VERIFIED' : 'PENDING'
          })`,
          size: 19,
          color: NAVY_HEX,
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 160 },
      alignment: AlignmentType.LEFT,
      children: [
        new TextRun({
          text: payment.notes ? `Notes: ${payment.notes}` : 'Audited printout generated by HBT ONE.',
          size: 17,
          italics: true,
          color: '64748B',
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [
      {
        children: [
          ...header,
          infoTable,
          new Paragraph({ spacing: { before: 180 }, children: [] }),
          summaryTable,
          ...sigChildren,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `${payment.receipt_code}-${customer.customer_code}.docx`);
}

export async function generateQuotationWord(params: {
  quotation: Quotation;
  customer: Customer;
  project: Project;
}) {
  const { quotation, customer, project } = params;
  const header = await buildBrandedHeaderParagraphs(
    'CONSTRUCTION COST QUOTATION',
    `${quotation.quotation_code} (Rev v${quotation.version})   •   Status: ${quotation.status}`
  );

  const meta = new Paragraph({
    spacing: { after: 180 },
    children: [
      new TextRun({
        text: `Customer: ${customer.name} (${customer.customer_code}) | Phone: ${customer.phone}\nProject: ${project.name} (${project.project_code}) | Area: ${quotation.built_up_sqft} sq.ft | Floors: ${quotation.floors} | Package: ${quotation.package_type}`,
        size: 19,
        color: NAVY_HEX,
      }),
    ],
  });

  const rows = [
    ...quotation.structural_items.map((i) => ['Structural', i.name, `${i.quantity} ${i.unit}`, inrPlain(i.rate), inrPlain(i.amount)]),
    ...quotation.material_labour_items.map((i) => ['Materials & Labour', i.name, `${i.quantity} ${i.unit}`, inrPlain(i.rate), inrPlain(i.amount)]),
    ...quotation.additional_items.map((i) => ['Additional Work', i.name, `${i.quantity} ${i.unit}`, inrPlain(i.rate), inrPlain(i.amount)]),
  ];

  const itemsTable = makeStyledTable(['Section', 'Item Description', 'Qty', 'Rate', 'Amount'], rows);

  const totalsTable = makeStyledTable(
    ['Cost Summary', 'Amount'],
    [
      ['Subtotal', inrPlain(quotation.subtotal)],
      [`GST (${quotation.gst_percent}%)`, inrPlain(quotation.gst_amount)],
      ['Grand Total Estimate', inrPlain(quotation.total_amount)],
      [
        'Approx. Rate per Sq.Ft',
        quotation.built_up_sqft > 0 ? inrPlain(quotation.total_amount / quotation.built_up_sqft) : 'N/A',
      ],
    ]
  );

  const doc = new Document({
    sections: [
      {
        children: [
          ...header,
          meta,
          itemsTable,
          new Paragraph({ spacing: { before: 180 }, children: [] }),
          totalsTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `${quotation.quotation_code}-v${quotation.version}.docx`);
}

export async function generateTabularReportWord(params: {
  title: string;
  subtitle: string;
  columns: string[];
  rows: (string | number)[][];
  filename: string;
}) {
  const header = await buildBrandedHeaderParagraphs(params.title, params.subtitle);
  const table = makeStyledTable(params.columns, params.rows);

  const doc = new Document({
    sections: [
      {
        children: [...header, table],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const outName = params.filename.endsWith('.docx') ? params.filename : `${params.filename}.docx`;
  downloadBlob(blob, outName);
}
