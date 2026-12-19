-- >>> SOURCE: supabase/migrations/001_hbt_one_schema.sql
-- ============================================================================
-- HBT ONE — HARISHH BUILD TECH Construction CRM
-- PostgreSQL + Supabase Auth + Row Level Security + Audit Logs
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. ENUMS & SEQUENCES FOR AUTOMATIC HUMAN-READABLE IDS
-- ----------------------------------------------------------------------------
do $$ begin
  create type hbt_role as enum (
    'management',
    'accountant',
    'office_staff',
    'project_manager',
    'supervisor',
    'store_manager'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type hbt_status as enum ('Pending', 'Approved', 'Completed', 'Overdue');
exception when duplicate_object then null; end $$;

create sequence if not exists seq_customer_code start 1;
create sequence if not exists seq_project_code start 1;
create sequence if not exists seq_quotation_code start 1;
create sequence if not exists seq_payment_code start 1;
create sequence if not exists seq_expense_code start 1;
create sequence if not exists seq_material_code start 1;
create sequence if not exists seq_request_code start 1;
create sequence if not exists seq_po_code start 1;
create sequence if not exists seq_labour_code start 1;
create sequence if not exists seq_report_code start 1;

create or replace function public.next_code(prefix text, seq_name text)
returns text
language plpgsql
as $$
declare
  next_val bigint;
begin
  execute format('select nextval(%L)', seq_name) into next_val;
  return prefix || '-' || lpad(next_val::text, 4, '0');
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. PROFILES (RBAC)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  role hbt_role not null default 'office_staff',
  preferred_language text not null default 'en' check (preferred_language in ('en', 'ta')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.current_user_role()
returns hbt_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active = true limit 1;
$$;

-- ----------------------------------------------------------------------------
-- 3. CUSTOMERS & PROJECTS
-- ----------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_code text unique not null default public.next_code('HBT-CUST', 'seq_customer_code'),
  name text not null,
  phone text not null,
  alt_phone text,
  email text,
  address text not null default '',
  city text not null default '',
  enquiry_source text default 'Direct',
  notes text default '',
  status hbt_status not null default 'Pending',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  project_code text unique not null default public.next_code('HBT-PROJ', 'seq_project_code'),
  customer_id uuid not null references public.customers(id) on delete restrict,
  name text not null,
  site_address text not null,
  project_type text not null default 'Residential Building',
  built_up_sqft numeric(12,2) not null default 0,
  floors integer not null default 1,
  contract_value numeric(14,2) not null default 0 check (contract_value >= 0),
  start_date date default current_date,
  target_end_date date,
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  status hbt_status not null default 'Pending',
  project_manager_id uuid references public.profiles(id),
  supervisor_id uuid references public.profiles(id),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_assignments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  assignment_role hbt_role not null,
  created_at timestamptz not null default now(),
  unique(project_id, user_id)
);

create or replace function public.is_assigned_to_project(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.projects p
    where p.id = pid and (p.supervisor_id = auth.uid() or p.project_manager_id = auth.uid())
  )
  or exists (
    select 1 from public.project_assignments pa
    where pa.project_id = pid and pa.user_id = auth.uid()
  );
$$;

-- ----------------------------------------------------------------------------
-- 4. QUOTATIONS / ESTIMATOR & AGREEMENTS
-- ----------------------------------------------------------------------------
create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_code text unique not null default public.next_code('HBT-EST', 'seq_quotation_code'),
  project_id uuid not null references public.projects(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  version integer not null default 1,
  built_up_sqft numeric(12,2) not null default 0,
  floors integer not null default 1,
  package_type text not null default 'Standard',
  structural_items jsonb not null default '[]'::jsonb,
  material_labour_items jsonb not null default '[]'::jsonb,
  additional_items jsonb not null default '[]'::jsonb,
  subtotal numeric(14,2) not null default 0,
  gst_percent numeric(5,2) not null default 0,
  gst_amount numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  status hbt_status not null default 'Pending',
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  notes text default '',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.agreements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  title text not null,
  agreement_date date not null default current_date,
  contract_amount numeric(14,2) not null default 0,
  file_url text,
  status hbt_status not null default 'Pending',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 5. ACCOUNTS, PAYMENTS (IMMUTABLE LEDGER), SCHEDULES, EXPENSES, IMPORTS
-- ----------------------------------------------------------------------------
create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  total_rows integer not null default 0,
  imported_rows integer not null default 0,
  duplicate_rows integer not null default 0,
  error_rows integer not null default 0,
  column_mapping jsonb not null default '{}'::jsonb,
  error_summary jsonb not null default '[]'::jsonb,
  imported_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_code text unique not null default public.next_code('HBT-PAY', 'seq_payment_code'),
  customer_id uuid not null references public.customers(id) on delete restrict,
  project_id uuid not null references public.projects(id) on delete restrict,
  amount numeric(14,2) not null,
  entry_type text not null default 'payment' check (entry_type in ('payment', 'adjustment', 'reversal')),
  parent_payment_id uuid references public.payments(id),
  payment_date date not null default current_date,
  payment_day text not null default to_char(current_date, 'Day'),
  payment_time text not null default to_char(now(), 'HH24:MI'),
  payment_method text not null check (payment_method in ('Cash', 'UPI', 'Bank Transfer', 'Cheque')),
  transaction_ref text default '',
  payer_name text not null,
  payer_phone text default '',
  receiver_name text not null,
  payer_signature_data text,
  receiver_confirmed boolean not null default true,
  supporting_doc_url text,
  previous_balance numeric(14,2) not null default 0,
  new_balance numeric(14,2) not null default 0,
  status text not null default 'Approved' check (status in ('Approved', 'Pending', 'Reversed')),
  notes text default '',
  import_batch_id uuid references public.import_batches(id),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.payment_schedules (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  milestone_name text not null,
  due_date date not null,
  due_amount numeric(14,2) not null check (due_amount >= 0),
  paid_amount numeric(14,2) not null default 0,
  status hbt_status not null default 'Pending',
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_code text unique not null default public.next_code('HBT-EXP', 'seq_expense_code'),
  project_id uuid not null references public.projects(id) on delete restrict,
  category text not null,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  expense_date date not null default current_date,
  payment_method text not null default 'Cash',
  vendor_name text default '',
  receipt_url text,
  status hbt_status not null default 'Pending',
  approved_by uuid references public.profiles(id),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- Enforce immutability of approved financial transactions
create or replace function public.protect_approved_payments()
returns trigger
language plpgsql
as $$
begin
  if TG_OP = 'DELETE' then
    raise exception 'Approved financial records cannot be deleted. Create an audited reversal or adjustment entry instead.';
  end if;

  if TG_OP = 'UPDATE' then
    if OLD.status = 'Approved' and (
      NEW.amount is distinct from OLD.amount or
      NEW.customer_id is distinct from OLD.customer_id or
      NEW.project_id is distinct from OLD.project_id or
      NEW.payment_date is distinct from OLD.payment_date or
      NEW.payment_method is distinct from OLD.payment_method or
      NEW.entry_type is distinct from OLD.entry_type
    ) then
      raise exception 'Approved payment amounts and core fields are immutable. Use an audited adjustment or reversal entry.';
    end if;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_protect_payments on public.payments;
create trigger trg_protect_payments
before update or delete on public.payments
for each row execute function public.protect_approved_payments();

-- ----------------------------------------------------------------------------
-- 6. SITE OPERATIONS, PHOTOS & DOCUMENTS
-- ----------------------------------------------------------------------------
create table if not exists public.site_reports (
  id uuid primary key default gen_random_uuid(),
  report_code text unique not null default public.next_code('HBT-DSR', 'seq_report_code'),
  project_id uuid not null references public.projects(id) on delete cascade,
  report_date date not null default current_date,
  work_stage text not null,
  work_completed text not null,
  pending_work text default '',
  labour_present_count integer not null default 0,
  material_needed text default '',
  weather text default 'Clear',
  is_delayed boolean not null default false,
  delay_reason text default '',
  status hbt_status not null default 'Pending',
  submitted_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.project_photos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  site_report_id uuid references public.site_reports(id) on delete set null,
  photo_url text not null,
  caption text default '',
  stage text default 'General',
  taken_at timestamptz not null default now(),
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete cascade,
  title text not null,
  doc_type text not null default 'Drawing',
  file_url text not null,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7. MATERIALS & LABOUR
-- ----------------------------------------------------------------------------
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  material_code text unique not null default public.next_code('HBT-MAT', 'seq_material_code'),
  name text not null,
  name_ta text default '',
  category text not null default 'Structural',
  unit text not null default 'Bags',
  reorder_level numeric(12,2) not null default 10,
  opening_stock numeric(12,2) not null default 0,
  current_stock numeric(12,2) not null default 0,
  unit_price numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.material_requests (
  id uuid primary key default gen_random_uuid(),
  request_code text unique not null default public.next_code('HBT-REQ', 'seq_request_code'),
  project_id uuid not null references public.projects(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete restrict,
  quantity numeric(12,2) not null check (quantity > 0),
  urgency text not null default 'Normal' check (urgency in ('Normal', 'Urgent')),
  needed_by date default current_date,
  status hbt_status not null default 'Pending',
  requested_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_code text unique not null default public.next_code('HBT-PO', 'seq_po_code'),
  material_request_id uuid references public.material_requests(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  material_id uuid not null references public.materials(id) on delete restrict,
  vendor_name text not null,
  quantity numeric(12,2) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  total_amount numeric(14,2) generated always as (quantity * unit_price) stored,
  expected_date date,
  status hbt_status not null default 'Pending',
  created_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete restrict,
  project_id uuid references public.projects(id) on delete set null,
  movement_type text not null check (movement_type in ('received', 'issued', 'consumed', 'adjustment')),
  quantity numeric(12,2) not null check (quantity > 0),
  reference_code text default '',
  notes text default '',
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create or replace function public.apply_stock_movement()
returns trigger
language plpgsql
as $$
begin
  if NEW.movement_type in ('received', 'adjustment') then
    update public.materials set current_stock = current_stock + NEW.quantity where id = NEW.material_id;
  elsif NEW.movement_type in ('issued', 'consumed') then
    update public.materials set current_stock = greatest(0, current_stock - NEW.quantity) where id = NEW.material_id;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_stock_movement on public.stock_movements;
create trigger trg_stock_movement
after insert on public.stock_movements
for each row execute function public.apply_stock_movement();

create table if not exists public.labourers (
  id uuid primary key default gen_random_uuid(),
  labour_code text unique not null default public.next_code('HBT-LAB', 'seq_labour_code'),
  name text not null,
  phone text default '',
  trade text not null default 'Mason',
  daily_wage numeric(10,2) not null default 800,
  assigned_project_id uuid references public.projects(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.labour_attendance (
  id uuid primary key default gen_random_uuid(),
  labourer_id uuid not null references public.labourers(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  attendance_date date not null default current_date,
  status text not null check (status in ('present', 'half_day', 'absent')),
  wage_earned numeric(10,2) not null default 0,
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(labourer_id, attendance_date)
);

create table if not exists public.labour_payments (
  id uuid primary key default gen_random_uuid(),
  labourer_id uuid not null references public.labourers(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  payment_date date not null default current_date,
  payment_type text not null check (payment_type in ('advance', 'salary')),
  amount numeric(10,2) not null check (amount > 0),
  notes text default '',
  paid_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 8. AUDIT LOGS (IMMUTABLE)
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  actor_role text,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  reason text default '',
  created_at timestamptz not null default now()
);

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_rec_id text;
begin
  select role::text into v_role from public.profiles where id = auth.uid();
  if TG_OP = 'DELETE' then
    v_rec_id := OLD.id::text;
    insert into public.audit_logs(actor_id, actor_role, action, table_name, record_id, old_data)
    values (auth.uid(), v_role, TG_OP, TG_TABLE_NAME, v_rec_id, to_jsonb(OLD));
    return OLD;
  elsif TG_OP = 'UPDATE' then
    v_rec_id := NEW.id::text;
    insert into public.audit_logs(actor_id, actor_role, action, table_name, record_id, old_data, new_data)
    values (auth.uid(), v_role, TG_OP, TG_TABLE_NAME, v_rec_id, to_jsonb(OLD), to_jsonb(NEW));
    return NEW;
  else
    v_rec_id := NEW.id::text;
    insert into public.audit_logs(actor_id, actor_role, action, table_name, record_id, new_data)
    values (auth.uid(), v_role, TG_OP, TG_TABLE_NAME, v_rec_id, to_jsonb(NEW));
    return NEW;
  end if;
end;
$$;

drop trigger if exists trg_audit_payments on public.payments;
create trigger trg_audit_payments after insert or update on public.payments for each row execute function public.write_audit_log();

drop trigger if exists trg_audit_quotations on public.quotations;
create trigger trg_audit_quotations after insert or update on public.quotations for each row execute function public.write_audit_log();

drop trigger if exists trg_audit_expenses on public.expenses;
create trigger trg_audit_expenses after insert or update on public.expenses for each row execute function public.write_audit_log();

drop trigger if exists trg_audit_pos on public.purchase_orders;
create trigger trg_audit_pos after insert or update on public.purchase_orders for each row execute function public.write_audit_log();

-- ----------------------------------------------------------------------------
-- 9. VERIFIED FINANCIAL VIEW
-- ----------------------------------------------------------------------------
create or replace view public.project_financial_summary as
select
  p.id as project_id,
  p.project_code,
  p.name as project_name,
  p.customer_id,
  p.contract_value,
  coalesce(sum(
    case
      when pay.status in ('Approved', 'Reversed') and pay.entry_type in ('payment', 'adjustment') then pay.amount
      when pay.status = 'Approved' and pay.entry_type = 'reversal' then pay.amount
      else 0
    end
  ), 0) as total_paid,
  greatest(0, p.contract_value - coalesce(sum(
    case
      when pay.status in ('Approved', 'Reversed') and pay.entry_type in ('payment', 'adjustment') then pay.amount
      when pay.status = 'Approved' and pay.entry_type = 'reversal' then pay.amount
      else 0
    end
  ), 0)) as outstanding_balance,
  coalesce((
    select sum(e.amount) from public.expenses e
    where e.project_id = p.id and e.status in ('Approved', 'Completed')
  ), 0) as total_expenses
from public.projects p
left join public.payments pay on pay.project_id = p.id
group by p.id, p.project_code, p.name, p.customer_id, p.contract_value;

-- ----------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.projects enable row level security;
alter table public.project_assignments enable row level security;
alter table public.quotations enable row level security;
alter table public.agreements enable row level security;
alter table public.import_batches enable row level security;
alter table public.payments enable row level security;
alter table public.payment_schedules enable row level security;
alter table public.expenses enable row level security;
alter table public.site_reports enable row level security;
alter table public.project_photos enable row level security;
alter table public.project_documents enable row level security;
alter table public.materials enable row level security;
alter table public.material_requests enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.stock_movements enable row level security;
alter table public.labourers enable row level security;
alter table public.labour_attendance enable row level security;
alter table public.labour_payments enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles
create policy "profiles_select_self_or_management" on public.profiles
for select using (id = auth.uid() or public.current_user_role() in ('management', 'office_staff', 'project_manager'));

create policy "profiles_manage_by_management" on public.profiles
for all using (public.current_user_role() = 'management');

-- Customers (supervisors & store_managers do not need full financial customer records; office/accountant/PM/management do)
create policy "customers_select_roles" on public.customers
for select using (public.current_user_role() in ('management', 'accountant', 'office_staff', 'project_manager'));

create policy "customers_write_roles" on public.customers
for insert with check (public.current_user_role() in ('management', 'office_staff', 'project_manager'));

create policy "customers_update_roles" on public.customers
for update using (public.current_user_role() in ('management', 'office_staff', 'project_manager'));

-- Projects (supervisors only see assigned projects!)
create policy "projects_select_roles" on public.projects
for select using (
  public.current_user_role() in ('management', 'accountant', 'office_staff', 'store_manager')
  or (public.current_user_role() in ('project_manager', 'supervisor') and public.is_assigned_to_project(id))
);

create policy "projects_write_roles" on public.projects
for all using (public.current_user_role() in ('management', 'office_staff', 'project_manager'));

-- Quotations & Agreements (no supervisor access)
create policy "quotations_select_roles" on public.quotations
for select using (public.current_user_role() in ('management', 'accountant', 'office_staff', 'project_manager'));

create policy "quotations_write_roles" on public.quotations
for all using (public.current_user_role() in ('management', 'office_staff', 'project_manager'));

create policy "agreements_roles" on public.agreements
for all using (public.current_user_role() in ('management', 'office_staff', 'accountant', 'project_manager'));

-- Payments, Schedules, Expenses, Imports (strictly Management & Accountant, plus PM read on schedules)
create policy "payments_select_roles" on public.payments
for select using (public.current_user_role() in ('management', 'accountant'));

create policy "payments_insert_roles" on public.payments
for insert with check (public.current_user_role() in ('management', 'accountant'));

create policy "payments_update_roles" on public.payments
for update using (public.current_user_role() in ('management', 'accountant'));

create policy "schedules_select_roles" on public.payment_schedules
for select using (public.current_user_role() in ('management', 'accountant', 'project_manager'));

create policy "schedules_write_roles" on public.payment_schedules
for all using (public.current_user_role() in ('management', 'accountant'));

create policy "expenses_select_roles" on public.expenses
for select using (public.current_user_role() in ('management', 'accountant', 'project_manager'));

create policy "expenses_write_roles" on public.expenses
for all using (public.current_user_role() in ('management', 'accountant'));

create policy "import_batches_roles" on public.import_batches
for all using (public.current_user_role() in ('management', 'accountant'));

-- Site Reports, Photos & Documents
create policy "site_reports_select" on public.site_reports
for select using (
  public.current_user_role() in ('management', 'project_manager', 'office_staff')
  or (public.current_user_role() = 'supervisor' and public.is_assigned_to_project(project_id))
);

create policy "site_reports_insert" on public.site_reports
for insert with check (
  public.current_user_role() in ('management', 'project_manager')
  or (public.current_user_role() = 'supervisor' and public.is_assigned_to_project(project_id))
);

create policy "site_reports_update" on public.site_reports
for update using (public.current_user_role() in ('management', 'project_manager'));

create policy "photos_select" on public.project_photos
for select using (
  public.current_user_role() in ('management', 'project_manager', 'office_staff')
  or (public.current_user_role() = 'supervisor' and public.is_assigned_to_project(project_id))
);

create policy "photos_insert" on public.project_photos
for insert with check (
  public.current_user_role() in ('management', 'project_manager', 'office_staff')
  or (public.current_user_role() = 'supervisor' and public.is_assigned_to_project(project_id))
);

create policy "docs_roles" on public.project_documents
for all using (public.current_user_role() in ('management', 'office_staff', 'project_manager', 'accountant'));

-- Materials, Requests, POs, Stock Movements
create policy "materials_select" on public.materials
for select using (public.current_user_role() is not null);

create policy "materials_write" on public.materials
for all using (public.current_user_role() in ('management', 'store_manager', 'office_staff'));

create policy "material_requests_select" on public.material_requests
for select using (
  public.current_user_role() in ('management', 'store_manager', 'project_manager', 'office_staff')
  or (public.current_user_role() = 'supervisor' and public.is_assigned_to_project(project_id))
);

create policy "material_requests_insert" on public.material_requests
for insert with check (
  public.current_user_role() in ('management', 'store_manager', 'project_manager')
  or (public.current_user_role() = 'supervisor' and public.is_assigned_to_project(project_id))
);

create policy "material_requests_update" on public.material_requests
for update using (public.current_user_role() in ('management', 'store_manager', 'project_manager'));

create policy "po_roles" on public.purchase_orders
for all using (public.current_user_role() in ('management', 'store_manager', 'accountant'));

create policy "stock_movements_roles" on public.stock_movements
for all using (public.current_user_role() in ('management', 'store_manager'));

-- Labour
create policy "labourers_select" on public.labourers
for select using (public.current_user_role() in ('management', 'project_manager', 'supervisor', 'accountant', 'office_staff'));

create policy "labourers_write" on public.labourers
for all using (public.current_user_role() in ('management', 'project_manager', 'office_staff'));

create policy "labour_attendance_select" on public.labour_attendance
for select using (
  public.current_user_role() in ('management', 'project_manager', 'accountant')
  or (public.current_user_role() = 'supervisor' and public.is_assigned_to_project(project_id))
);

create policy "labour_attendance_write" on public.labour_attendance
for all using (
  public.current_user_role() in ('management', 'project_manager')
  or (public.current_user_role() = 'supervisor' and public.is_assigned_to_project(project_id))
);

create policy "labour_payments_roles" on public.labour_payments
for all using (public.current_user_role() in ('management', 'accountant'));

-- Audit Logs (read by management & accountant only)
create policy "audit_logs_select" on public.audit_logs
for select using (public.current_user_role() in ('management', 'accountant'));

-- ----------------------------------------------------------------------------
-- 11. STORAGE BUCKET FOR RECEIPTS, DOCUMENTS & SITE PHOTOS
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('hbt-files', 'hbt-files', false)
on conflict (id) do nothing;

create policy "hbt_files_authenticated_read" on storage.objects
for select using (bucket_id = 'hbt-files' and auth.role() = 'authenticated');

create policy "hbt_files_authenticated_write" on storage.objects
for insert with check (bucket_id = 'hbt-files' and auth.role() = 'authenticated');

-- >>> SOURCE: supabase/migrations/002_work_followup_module.sql
-- ============================================================================
-- HBT ONE — Work Follow-Up Management Module
-- ============================================================================

create sequence if not exists seq_work_enquiry_code start 1;

create table if not exists public.work_enquiries (
  id uuid primary key default gen_random_uuid(),
  work_code text unique not null default public.next_code('HBT-WRK', 'seq_work_enquiry_code'),
  enquiry_date date not null default current_date,
  client_name text not null,
  contact_number text not null,
  site_location text not null,
  work_category text not null default 'New Residential Building',
  work_description text not null default '',
  assigned_staff_id uuid references public.profiles(id),
  assigned_staff_name text not null default '',
  current_status text not null default 'New Enquiry',
  pending_reason text default '',
  pending_with text default '',
  last_updated_date date not null default current_date,
  next_followup_date date not null default current_date,
  next_action_required text default '',
  site_visit_date date,
  site_inspection_notes text default '',
  site_photos jsonb not null default '[]'::jsonb,
  measurement_doc_url text,
  measurement_summary text default '',
  quotation_pdf_url text,
  additional_instructions text default '',
  converted_customer_id uuid references public.customers(id) on delete set null,
  converted_project_id uuid references public.projects(id) on delete set null,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.work_enquiry_activities (
  id uuid primary key default gen_random_uuid(),
  work_enquiry_id uuid not null references public.work_enquiries(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  actor_name text not null,
  actor_role text not null,
  action_summary text not null,
  status_from text,
  status_to text not null,
  notes text default '',
  created_at timestamptz not null default now()
);

alter table public.work_enquiries enable row level security;
alter table public.work_enquiry_activities enable row level security;

create policy "work_enquiries_select" on public.work_enquiries
for select using (
  public.current_user_role() in ('management', 'office_staff', 'project_manager', 'supervisor')
);

create policy "work_enquiries_insert" on public.work_enquiries
for insert with check (
  public.current_user_role() in ('management', 'office_staff', 'project_manager')
);

create policy "work_enquiries_update" on public.work_enquiries
for update using (
  public.current_user_role() in ('management', 'office_staff', 'project_manager', 'supervisor')
);

create policy "work_activities_select" on public.work_enquiry_activities
for select using (
  public.current_user_role() in ('management', 'office_staff', 'project_manager', 'supervisor')
);

create policy "work_activities_insert" on public.work_enquiry_activities
for insert with check (
  public.current_user_role() in ('management', 'office_staff', 'project_manager', 'supervisor')
);

-- >>> SOURCE: supabase/migrations/003_auth_profile_trigger.sql
-- ============================================================================
-- HBT ONE — Automatic Profile Creation on Supabase Auth Sign-Up
-- First registered user automatically receives 'management' (Admin) role.
-- ============================================================================

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_role hbt_role;
  v_name text;
begin
  select count(*) into v_count from public.profiles;
  if v_count = 0 then
    v_role := 'management';
  else
    v_role := 'office_staff';
  end if;

  v_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(coalesce(NEW.email, 'Staff'), '@', 1)
  );

  insert into public.profiles (id, full_name, email, role, is_active)
  values (NEW.id, v_name, NEW.email, v_role, true)
  on conflict (id) do nothing;

  return NEW;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- Starter construction materials (inserted only if materials table is empty)
insert into public.materials (name, name_ta, category, unit, reorder_level, opening_stock, current_stock, unit_price)
select * from (
  values
    ('OPC 53 Grade Cement', 'OPC 53 சிமெண்ட்', 'Binding', 'Bags', 100::numeric, 0::numeric, 0::numeric, 410::numeric),
    ('Fe550D TMT Steel (12mm/16mm)', 'TMT இரும்பு கம்பி', 'Reinforcement', 'Tons', 3::numeric, 0::numeric, 0::numeric, 64000::numeric),
    ('M-Sand (Plastering Grade)', 'எம்-சாண்ட் மணல்', 'Aggregates', 'Units', 6::numeric, 0::numeric, 0::numeric, 4800::numeric),
    ('Red Clay Chamber Bricks', 'செங்கல்', 'Masonry', 'Nos', 3000::numeric, 0::numeric, 0::numeric, 11::numeric)
) as v(name, name_ta, category, unit, reorder_level, opening_stock, current_stock, unit_price)
where not exists (select 1 from public.materials limit 1);
