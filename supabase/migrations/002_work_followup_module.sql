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
