export type UserRole =
  | 'management'
  | 'accountant'
  | 'office_staff'
  | 'project_manager'
  | 'supervisor'
  | 'store_manager';

export type Language = 'en' | 'ta';

export type RecordStatus = 'Pending' | 'Approved' | 'Completed' | 'Overdue';

export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';

export type NavSection =
  | 'dashboard'
  | 'work_followup'
  | 'customers_projects'
  | 'cost_estimator'
  | 'accounts_payments'
  | 'site_operations'
  | 'materials_labour'
  | 'reports_documents'
  | 'settings';

export interface StaffProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  preferred_language: Language;
  is_active: boolean;
}

export interface Customer {
  id: string;
  customer_code: string;
  name: string;
  phone: string;
  alt_phone?: string;
  email?: string;
  address: string;
  city: string;
  enquiry_source: string;
  notes?: string;
  status: RecordStatus;
  created_at: string;
}

export interface Project {
  id: string;
  project_code: string;
  customer_id: string;
  name: string;
  site_address: string;
  project_type: string;
  built_up_sqft: number;
  floors: number;
  contract_value: number;
  start_date: string;
  target_end_date?: string;
  progress_percent: number;
  status: RecordStatus;
  project_manager_id?: string;
  supervisor_id?: string;
  created_at: string;
}

export interface EstimateLineItem {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface Quotation {
  id: string;
  quotation_code: string;
  project_id: string;
  customer_id: string;
  version: number;
  built_up_sqft: number;
  floors: number;
  package_type: string;
  structural_items: EstimateLineItem[];
  material_labour_items: EstimateLineItem[];
  additional_items: EstimateLineItem[];
  subtotal: number;
  gst_percent: number;
  gst_amount: number;
  total_amount: number;
  status: RecordStatus;
  approved_by?: string;
  approved_at?: string;
  notes?: string;
  created_at: string;
}

export interface Agreement {
  id: string;
  project_id: string;
  customer_id: string;
  title: string;
  agreement_date: string;
  contract_amount: number;
  file_url?: string;
  status: RecordStatus;
  created_at: string;
}

export interface Payment {
  id: string;
  receipt_code: string;
  customer_id: string;
  project_id: string;
  amount: number;
  entry_type: 'payment' | 'adjustment' | 'reversal';
  parent_payment_id?: string;
  payment_date: string;
  payment_day: string;
  payment_time: string;
  payment_method: PaymentMethod;
  transaction_ref: string;
  payer_name: string;
  payer_phone?: string;
  receiver_name: string;
  payer_signature_data?: string;
  receiver_confirmed: boolean;
  supporting_doc_url?: string;
  previous_balance: number;
  new_balance: number;
  status: 'Approved' | 'Pending' | 'Reversed';
  notes?: string;
  import_batch_id?: string;
  created_at: string;
}

export interface PaymentSchedule {
  id: string;
  project_id: string;
  customer_id: string;
  milestone_name: string;
  due_date: string;
  due_amount: number;
  paid_amount: number;
  status: RecordStatus;
}

export interface Expense {
  id: string;
  expense_code: string;
  project_id: string;
  category: string;
  description: string;
  amount: number;
  expense_date: string;
  payment_method: PaymentMethod;
  vendor_name: string;
  receipt_url?: string;
  status: RecordStatus;
  created_at: string;
}

export interface ImportBatch {
  id: string;
  file_name: string;
  total_rows: number;
  imported_rows: number;
  duplicate_rows: number;
  error_rows: number;
  column_mapping: Record<string, string>;
  error_summary: string[];
  imported_by: string;
  created_at: string;
}

export interface SiteReport {
  id: string;
  report_code: string;
  project_id: string;
  report_date: string;
  work_stage: string;
  work_completed: string;
  pending_work: string;
  labour_present_count: number;
  material_needed: string;
  weather: string;
  is_delayed: boolean;
  delay_reason?: string;
  status: RecordStatus;
  submitted_by: string;
  approved_by?: string;
  created_at: string;
}

export interface ProjectPhoto {
  id: string;
  project_id: string;
  site_report_id?: string;
  photo_url: string;
  caption: string;
  stage: string;
  taken_at: string;
  uploaded_by: string;
}

export interface ProjectDocument {
  id: string;
  project_id?: string;
  customer_id?: string;
  title: string;
  doc_type: string;
  file_url: string;
  uploaded_by: string;
  created_at: string;
}

export interface Material {
  id: string;
  material_code: string;
  name: string;
  name_ta: string;
  category: string;
  unit: string;
  reorder_level: number;
  opening_stock: number;
  current_stock: number;
  unit_price: number;
}

export interface MaterialRequest {
  id: string;
  request_code: string;
  project_id: string;
  material_id: string;
  quantity: number;
  urgency: 'Normal' | 'Urgent';
  needed_by: string;
  status: RecordStatus;
  requested_by: string;
  approved_by?: string;
  notes?: string;
  created_at: string;
}

export interface PurchaseOrder {
  id: string;
  po_code: string;
  material_request_id?: string;
  project_id?: string;
  material_id: string;
  vendor_name: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  expected_date: string;
  status: RecordStatus;
  created_at: string;
}

export interface StockMovement {
  id: string;
  material_id: string;
  project_id?: string;
  movement_type: 'received' | 'issued' | 'consumed' | 'adjustment';
  quantity: number;
  reference_code: string;
  notes: string;
  recorded_by: string;
  created_at: string;
}

export interface Labourer {
  id: string;
  labour_code: string;
  name: string;
  phone: string;
  trade: string;
  daily_wage: number;
  assigned_project_id?: string;
  is_active: boolean;
}

export interface LabourAttendance {
  id: string;
  labourer_id: string;
  project_id: string;
  attendance_date: string;
  status: 'present' | 'half_day' | 'absent';
  wage_earned: number;
  recorded_by: string;
}

export interface LabourPayment {
  id: string;
  labourer_id: string;
  project_id?: string;
  payment_date: string;
  payment_type: 'advance' | 'salary';
  amount: number;
  notes: string;
  paid_by: string;
}

export interface AuditLog {
  id: string;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  table_name: string;
  record_id: string;
  reason?: string;
  details: string;
  created_at: string;
}

export type WorkFollowUpStatus =
  | 'New Enquiry'
  | 'Site Visit Pending'
  | 'Site Visit Completed'
  | 'Measurement Pending'
  | 'Measurement Completed'
  | 'Technical Approval Pending'
  | 'Quotation Pending'
  | 'Quotation Sent'
  | 'Client Approval Pending'
  | 'Work Confirmed'
  | 'Work Started'
  | 'Enquiry Closed / Cancelled';

export interface WorkEnquiryActivity {
  id: string;
  work_enquiry_id: string;
  actor_name: string;
  actor_role: UserRole;
  action_summary: string;
  status_from?: WorkFollowUpStatus;
  status_to: WorkFollowUpStatus;
  notes?: string;
  created_at: string;
}

export interface WorkEnquiry {
  id: string;
  work_code: string;
  enquiry_date: string;
  client_name: string;
  contact_number: string;
  site_location: string;
  work_category: string;
  work_description: string;
  assigned_staff_id: string;
  assigned_staff_name: string;
  current_status: WorkFollowUpStatus;
  pending_reason: string;
  pending_with: string;
  last_updated_date: string;
  next_followup_date: string;
  next_action_required: string;
  site_visit_date?: string;
  site_inspection_notes?: string;
  site_photos: string[];
  measurement_doc_url?: string;
  measurement_summary?: string;
  quotation_pdf_url?: string;
  additional_instructions?: string;
  converted_customer_id?: string;
  converted_project_id?: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  type: 'payment_due' | 'overdue' | 'approval' | 'shortage' | 'delay' | 'daily_report' | 'followup_due' | 'followup_overdue' | 'quotation_pending';
  title: string;
  title_ta: string;
  description: string;
  description_ta: string;
  severity: 'high' | 'medium' | 'low';
  targetSection: NavSection;
  targetSubTab?: string;
}

export interface CRMState {
  profiles: StaffProfile[];
  customers: Customer[];
  projects: Project[];
  quotations: Quotation[];
  agreements: Agreement[];
  payments: Payment[];
  paymentSchedules: PaymentSchedule[];
  expenses: Expense[];
  importBatches: ImportBatch[];
  siteReports: SiteReport[];
  projectPhotos: ProjectPhoto[];
  projectDocuments: ProjectDocument[];
  materials: Material[];
  materialRequests: MaterialRequest[];
  purchaseOrders: PurchaseOrder[];
  stockMovements: StockMovement[];
  labourers: Labourer[];
  labourAttendance: LabourAttendance[];
  labourPayments: LabourPayment[];
  auditLogs: AuditLog[];
  workEnquiries: WorkEnquiry[];
  workActivities: WorkEnquiryActivity[];
}
