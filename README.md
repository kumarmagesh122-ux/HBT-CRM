# HBT ONE — HARISHH BUILD TECH Construction CRM

Construction CRM, Site Operations, Cost Estimator, Work Follow-Up, and Financial Analytics system built for **HARISHH BUILD TECH / SOUMIYA CONSTRUCTION**.

## Key Modules
- **Dashboard**: Role-tailored overview for Management, Accountant, Office Staff, Project Manager, Site Supervisor, and Store Manager.
- **Work Follow-Up Management**: 12-stage enquiry pipeline (`HBT-WRK-XXXX`), clickable status & staff KPIs, site inspection/photo uploads, immutable timeline, 6 PM daily summary, and one-click transfer to Active Project.
- **Customers & Projects**: Automatic IDs (`HBT-CUST-XXXX`, `HBT-PROJ-XXXX`), 9-tab customer profiles, agreements, documents, and progress tracking.
- **Cost Estimator & Built-In Calculator**: 6-step construction estimator with revisions, PDF/Word (`.docx`) quotations, safe expression keypad, and area/material thumb-rule calculators.
- **Accounts & Payments**: Single-screen payment recording with live balance math, canvas digital signature, one-click PDF & Word receipts, WhatsApp sharing, immutable audited ledger (reversals/adjustments), milestone schedules, and 8-step Excel/CSV import.
- **Gold Rate Payment Analytics**: Day / Week / Month / Year Gold Rate trend & period-bar charts, Peak/Low/Average reference lines, project/customer/method filters, forecasting, and PDF/Word/Excel exports.
- **Site Operations, Materials & Labour**: Mobile-first daily site closing reports, camera photo uploads, stock movements & shortage alerts, purchase orders, daily labour attendance, advances, and wage balances.
- **Bilingual Support**: English and Tamil (`தமிழ்`) switcher.

## Tech Stack
- React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons
- `jspdf` & `jspdf-autotable` (PDF receipts, quotations & reports)
- `docx` (Microsoft Word `.docx` printouts)
- `xlsx` (Excel import & export)
- `@supabase/supabase-js` (PostgreSQL, Auth, Storage, Row Level Security) + persistent IndexedDB Temporary Local DB (`src/lib/tempDb.ts`)

## Local Development
```bash
npm install
npm run dev
```

## Build & Typecheck
```bash
npm run typecheck
npm run build
```

## Database Modes
1. **Temporary Local Database (Default)**: Runs immediately in browser IndexedDB (`hbt_one_temp_db`) without requiring `.env`. Export records anytime via **Settings → Export SQL Seed for Future Supabase**.
2. **Live Supabase PostgreSQL**: Run `supabase/SETUP_ALL.sql` in Supabase SQL Editor, copy `.env.example` to `.env`, and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## Vercel Deployment
Configured via `vercel.json` (`npm run build` → `dist/`). Import `kumarmagesh122-ux/HBT-CRM` on Vercel using a lowercase project name (e.g., `hbt-crm`).
