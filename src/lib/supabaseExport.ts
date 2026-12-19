import { CRMState } from '../types/hbt';
import { todayISO } from './format';

function sqlStr(val: string | undefined | null): string {
  if (val === undefined || val === null) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlJson(val: unknown): string {
  return `'${JSON.stringify(val ?? []).replace(/'/g, "''")}'::jsonb`;
}

function isUuid(v?: string): boolean {
  return Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v));
}

/**
 * Generates an idempotent PostgreSQL migration script from the Temporary Local DB
 * so records can be transferred cleanly into Supabase later without data loss.
 */
export function exportTempDbToSupabaseSQL(state: CRMState): void {
  const lines: string[] = [
    '-- ============================================================================',
    `-- HBT ONE — Temporary Database -> Supabase Migration Export (${todayISO()})`,
    '-- Run supabase/SETUP_ALL.sql first, then run this script in Supabase SQL Editor.',
    '-- ============================================================================',
    'begin;',
    '',
  ];

  // Deterministic UUID mapping via md5(legacy_id)::uuid so foreign keys remain intact!
  const idExpr = (rawId: string | undefined) =>
    !rawId ? 'NULL' : isUuid(rawId) ? sqlStr(rawId) : `md5(${sqlStr(rawId)})::uuid`;

  state.customers.forEach((c) => {
    lines.push(
      `insert into public.customers (id, customer_code, name, phone, alt_phone, email, address, city, enquiry_source, notes, status) values (${idExpr(
        c.id
      )}, ${sqlStr(c.customer_code)}, ${sqlStr(c.name)}, ${sqlStr(c.phone)}, ${sqlStr(c.alt_phone)}, ${sqlStr(
        c.email
      )}, ${sqlStr(c.address)}, ${sqlStr(c.city)}, ${sqlStr(c.enquiry_source)}, ${sqlStr(c.notes)}, ${sqlStr(
        c.status
      )}::hbt_status) on conflict (customer_code) do nothing;`
    );
  });

  state.projects.forEach((p) => {
    lines.push(
      `insert into public.projects (id, project_code, customer_id, name, site_address, project_type, built_up_sqft, floors, contract_value, start_date, target_end_date, progress_percent, status) values (${idExpr(
        p.id
      )}, ${sqlStr(p.project_code)}, ${idExpr(p.customer_id)}, ${sqlStr(p.name)}, ${sqlStr(
        p.site_address
      )}, ${sqlStr(p.project_type)}, ${Number(p.built_up_sqft || 0)}, ${Number(p.floors || 1)}, ${Number(
        p.contract_value || 0
      )}, ${sqlStr(p.start_date)}, ${sqlStr(p.target_end_date)}, ${Number(p.progress_percent || 0)}, ${sqlStr(
        p.status
      )}::hbt_status) on conflict (project_code) do nothing;`
    );
  });

  state.payments.forEach((pay) => {
    lines.push(
      `insert into public.payments (id, receipt_code, customer_id, project_id, amount, entry_type, payment_date, payment_day, payment_time, payment_method, transaction_ref, payer_name, payer_phone, receiver_name, receiver_confirmed, previous_balance, new_balance, status, notes) values (${idExpr(
        pay.id
      )}, ${sqlStr(pay.receipt_code)}, ${idExpr(pay.customer_id)}, ${idExpr(pay.project_id)}, ${Number(
        pay.amount || 0
      )}, ${sqlStr(pay.entry_type)}, ${sqlStr(pay.payment_date)}, ${sqlStr(pay.payment_day)}, ${sqlStr(
        pay.payment_time
      )}, ${sqlStr(pay.payment_method)}, ${sqlStr(pay.transaction_ref)}, ${sqlStr(pay.payer_name)}, ${sqlStr(
        pay.payer_phone
      )}, ${sqlStr(pay.receiver_name)}, ${Boolean(pay.receiver_confirmed)}, ${Number(
        pay.previous_balance || 0
      )}, ${Number(pay.new_balance || 0)}, ${sqlStr(pay.status)}, ${sqlStr(
        pay.notes
      )}) on conflict (receipt_code) do nothing;`
    );
  });

  state.expenses.forEach((e) => {
    lines.push(
      `insert into public.expenses (id, expense_code, project_id, category, description, amount, expense_date, payment_method, vendor_name, status) values (${idExpr(
        e.id
      )}, ${sqlStr(e.expense_code)}, ${idExpr(e.project_id)}, ${sqlStr(e.category)}, ${sqlStr(
        e.description
      )}, ${Number(e.amount || 0)}, ${sqlStr(e.expense_date)}, ${sqlStr(e.payment_method)}, ${sqlStr(
        e.vendor_name
      )}, ${sqlStr(e.status)}::hbt_status) on conflict (expense_code) do nothing;`
    );
  });

  state.workEnquiries.forEach((w) => {
    lines.push(
      `insert into public.work_enquiries (id, work_code, enquiry_date, client_name, contact_number, site_location, work_category, work_description, assigned_staff_name, current_status, pending_reason, pending_with, last_updated_date, next_followup_date, next_action_required, site_visit_date, site_inspection_notes, site_photos, measurement_summary, additional_instructions, converted_customer_id, converted_project_id) values (${idExpr(
        w.id
      )}, ${sqlStr(w.work_code)}, ${sqlStr(w.enquiry_date)}, ${sqlStr(w.client_name)}, ${sqlStr(
        w.contact_number
      )}, ${sqlStr(w.site_location)}, ${sqlStr(w.work_category)}, ${sqlStr(w.work_description)}, ${sqlStr(
        w.assigned_staff_name
      )}, ${sqlStr(w.current_status)}, ${sqlStr(w.pending_reason)}, ${sqlStr(w.pending_with)}, ${sqlStr(
        w.last_updated_date
      )}, ${sqlStr(w.next_followup_date)}, ${sqlStr(w.next_action_required)}, ${sqlStr(
        w.site_visit_date
      )}, ${sqlStr(w.site_inspection_notes)}, ${sqlJson(w.site_photos)}, ${sqlStr(
        w.measurement_summary
      )}, ${sqlStr(w.additional_instructions)}, ${idExpr(w.converted_customer_id)}, ${idExpr(
        w.converted_project_id
      )}) on conflict (work_code) do nothing;`
    );
  });

  lines.push('', 'commit;');

  const blob = new Blob([lines.join('\n')], { type: 'application/sql' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `HBT-ONE-Supabase-Migration-${todayISO()}.sql`;
  a.click();
  URL.revokeObjectURL(url);
}
