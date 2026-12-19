import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Agreement,
  AppNotification,
  AuditLog,
  CRMState,
  Customer,
  Expense,
  ImportBatch,
  LabourAttendance,
  LabourPayment,
  Labourer,
  Language,
  Material,
  MaterialRequest,
  NavSection,
  Payment,
  PaymentSchedule,
  Project,
  ProjectDocument,
  ProjectPhoto,
  PurchaseOrder,
  Quotation,
  RecordStatus,
  SiteReport,
  StaffProfile,
  StockMovement,
  UserRole,
  WorkEnquiry,
  WorkEnquiryActivity,
  WorkFollowUpStatus,
} from '../types/hbt';
import { INITIAL_PREVIEW_STATE } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { nextSequentialCode, todayISO } from '../lib/format';
import { clearTempDatabase, loadTempDatabase, saveTempDatabase } from '../lib/tempDb';

const PREVIEW_STORAGE_KEY = 'hbt_one_crm_state_v1';
const LANG_STORAGE_KEY = 'hbt_one_language';
const ROLE_STORAGE_KEY = 'hbt_one_preview_role';

export const ROLE_NAV_ACCESS: Record<UserRole, NavSection[]> = {
  management: [
    'dashboard',
    'work_followup',
    'customers_projects',
    'cost_estimator',
    'accounts_payments',
    'site_operations',
    'materials_labour',
    'reports_documents',
    'settings',
  ],
  accountant: [
    'dashboard',
    'customers_projects',
    'accounts_payments',
    'reports_documents',
    'settings',
  ],
  office_staff: [
    'dashboard',
    'work_followup',
    'customers_projects',
    'cost_estimator',
    'materials_labour',
    'reports_documents',
    'settings',
  ],
  project_manager: [
    'dashboard',
    'work_followup',
    'customers_projects',
    'cost_estimator',
    'site_operations',
    'materials_labour',
    'reports_documents',
    'settings',
  ],
  supervisor: [
    'dashboard',
    'work_followup',
    'site_operations',
    'materials_labour',
    'settings',
  ],
  store_manager: [
    'dashboard',
    'materials_labour',
    'reports_documents',
    'settings',
  ],
};

export interface ProjectFinancials {
  contractValue: number;
  totalPaid: number;
  outstandingBalance: number;
  totalExpenses: number;
}

interface CRMContextValue {
  state: CRMState;
  currentUser: StaffProfile;
  language: Language;
  setLanguage: (lang: Language) => void;
  isLiveSupabase: boolean;
  isLoading: boolean;
  authEmail: string | null;
  signInWithSupabase: (email: string, password: string) => Promise<string | null>;
  signUpWithSupabase: (email: string, password: string, fullName: string) => Promise<string | null>;
  signOutSupabase: () => Promise<void>;
  switchPreviewRole: (role: UserRole) => void;
  canAccessSection: (section: NavSection) => boolean;
  getProjectFinancials: (projectId: string) => ProjectFinancials;
  getCustomerFinancials: (customerId: string) => ProjectFinancials;
  visibleProjects: Project[];
  notifications: AppNotification[];
  // Mutations
  addCustomer: (input: Omit<Customer, 'id' | 'customer_code' | 'created_at'>) => Promise<Customer>;
  addProject: (input: Omit<Project, 'id' | 'project_code' | 'created_at'>) => Promise<Project>;
  updateProjectProgress: (projectId: string, progress: number, status?: RecordStatus) => Promise<void>;
  saveQuotation: (input: Omit<Quotation, 'id' | 'quotation_code' | 'created_at'>) => Promise<Quotation>;
  approveQuotation: (quotationId: string) => Promise<void>;
  addAgreement: (input: Omit<Agreement, 'id' | 'created_at'>) => Promise<void>;
  recordPayment: (
    input: Omit<Payment, 'id' | 'receipt_code' | 'previous_balance' | 'new_balance' | 'created_at'>
  ) => Promise<Payment>;
  createPaymentAdjustment: (params: {
    parentPaymentId: string;
    entryType: 'reversal' | 'adjustment';
    amount: number;
    reason: string;
  }) => Promise<Payment>;
  addPaymentSchedule: (input: Omit<PaymentSchedule, 'id'>) => Promise<void>;
  addExpense: (input: Omit<Expense, 'id' | 'expense_code' | 'created_at'>) => Promise<void>;
  approveExpense: (expenseId: string) => Promise<void>;
  recordImportBatch: (params: {
    batch: Omit<ImportBatch, 'id' | 'created_at' | 'imported_by'>;
    paymentsToInsert: Array<
      Omit<Payment, 'id' | 'receipt_code' | 'previous_balance' | 'new_balance' | 'created_at' | 'import_batch_id'>
    >;
  }) => Promise<void>;
  submitSiteReport: (input: Omit<SiteReport, 'id' | 'report_code' | 'created_at'>) => Promise<SiteReport>;
  approveSiteReport: (reportId: string) => Promise<void>;
  addProjectPhoto: (input: Omit<ProjectPhoto, 'id'>) => Promise<void>;
  addProjectDocument: (input: Omit<ProjectDocument, 'id' | 'created_at'>) => Promise<void>;
  addMaterialRequest: (input: Omit<MaterialRequest, 'id' | 'request_code' | 'created_at'>) => Promise<void>;
  updateMaterialRequestStatus: (id: string, status: RecordStatus) => Promise<void>;
  createPurchaseOrder: (input: Omit<PurchaseOrder, 'id' | 'po_code' | 'created_at'>) => Promise<void>;
  approvePurchaseOrder: (id: string) => Promise<void>;
  recordStockMovement: (input: Omit<StockMovement, 'id' | 'created_at'>) => Promise<void>;
  addMaterial: (input: Omit<Material, 'id' | 'material_code'>) => Promise<void>;
  addLabourer: (input: Omit<Labourer, 'id' | 'labour_code'>) => Promise<void>;
  markLabourAttendance: (input: Omit<LabourAttendance, 'id'>) => Promise<void>;
  recordLabourPayment: (input: Omit<LabourPayment, 'id'>) => Promise<void>;
  updateStaffRole: (profileId: string, role: UserRole, isActive: boolean) => Promise<void>;
  addWorkEnquiry: (
    input: Omit<WorkEnquiry, 'id' | 'work_code' | 'last_updated_date' | 'created_at'>
  ) => Promise<WorkEnquiry>;
  updateWorkEnquiry: (params: {
    id: string;
    patch: Partial<WorkEnquiry>;
    actionSummary: string;
    notes?: string;
    statusTo?: WorkFollowUpStatus;
  }) => Promise<void>;
  confirmAndTransferWorkEnquiry: (params: {
    workEnquiryId: string;
    contractValue?: number;
    builtUpSqft?: number;
  }) => Promise<{ customer: Customer; project: Project }>;
  resetPreviewData: () => void;
}

const CRMContext = createContext<CRMContextValue | null>(null);

function loadPreviewState(): CRMState {
  try {
    const raw = localStorage.getItem(PREVIEW_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CRMState>;
      return {
        ...INITIAL_PREVIEW_STATE,
        ...parsed,
        workEnquiries: parsed.workEnquiries ?? INITIAL_PREVIEW_STATE.workEnquiries,
        workActivities: parsed.workActivities ?? INITIAL_PREVIEW_STATE.workActivities,
      };
    }
  } catch {
    // ignore corrupted local storage
  }
  return INITIAL_PREVIEW_STATE;
}

export const CRMProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<CRMState>(() => loadPreviewState());
  const tempDbReadyRef = useRef<boolean>(false);
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'ta' ? 'ta' : 'en';
  });
  const [previewRole, setPreviewRole] = useState<UserRole>(() => {
    const saved = localStorage.getItem(ROLE_STORAGE_KEY) as UserRole | null;
    return saved && ROLE_NAV_ACCESS[saved] ? saved : 'management';
  });
  const [authUserProfile, setAuthUserProfile] = useState<StaffProfile | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  };

  // Hydrate and persist Temporary Local Database (IndexedDB) when Supabase is not configured yet
  useEffect(() => {
    if (isSupabaseConfigured) return;
    let active = true;
    loadTempDatabase().then((loaded) => {
      if (active) {
        setState(loaded);
        tempDbReadyRef.current = true;
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured && tempDbReadyRef.current) {
      saveTempDatabase(state);
    }
  }, [state]);

  // Load live Supabase data if configured
  const fetchSupabaseData = async () => {
    if (!supabase) return;
    setIsLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (!user) {
        setAuthUserProfile(null);
        setAuthEmail(null);
        setIsLoading(false);
        return;
      }
      setAuthEmail(user.email || null);

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profile) {
        setAuthUserProfile(profile as StaffProfile);
      }

      const [
        profilesRes,
        custRes,
        projRes,
        estRes,
        agrRes,
        payRes,
        schRes,
        expRes,
        impRes,
        dsrRes,
        phoRes,
        docRes,
        matRes,
        reqRes,
        poRes,
        stkRes,
        labRes,
        attRes,
        lpayRes,
        audRes,
        wrkRes,
        wactRes,
      ] = await Promise.all([
        supabase.from('profiles').select('*').order('full_name'),
        supabase.from('customers').select('*').order('created_at', { ascending: false }),
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
        supabase.from('quotations').select('*').order('created_at', { ascending: false }),
        supabase.from('agreements').select('*').order('created_at', { ascending: false }),
        supabase.from('payments').select('*').order('created_at', { ascending: false }),
        supabase.from('payment_schedules').select('*').order('due_date'),
        supabase.from('expenses').select('*').order('expense_date', { ascending: false }),
        supabase.from('import_batches').select('*').order('created_at', { ascending: false }),
        supabase.from('site_reports').select('*').order('report_date', { ascending: false }),
        supabase.from('project_photos').select('*').order('taken_at', { ascending: false }),
        supabase.from('project_documents').select('*').order('created_at', { ascending: false }),
        supabase.from('materials').select('*').order('name'),
        supabase.from('material_requests').select('*').order('created_at', { ascending: false }),
        supabase.from('purchase_orders').select('*').order('created_at', { ascending: false }),
        supabase.from('stock_movements').select('*').order('created_at', { ascending: false }),
        supabase.from('labourers').select('*').order('name'),
        supabase.from('labour_attendance').select('*').order('attendance_date', { ascending: false }),
        supabase.from('labour_payments').select('*').order('payment_date', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('work_enquiries').select('*').order('created_at', { ascending: false }),
        supabase.from('work_enquiry_activities').select('*').order('created_at', { ascending: false }),
      ]);

      setState({
        profiles: (profilesRes.data as StaffProfile[]) || [],
        customers: (custRes.data as Customer[]) || [],
        projects: (projRes.data as Project[]) || [],
        quotations: (estRes.data as Quotation[]) || [],
        agreements: (agrRes.data as Agreement[]) || [],
        payments: (payRes.data as Payment[]) || [],
        paymentSchedules: (schRes.data as PaymentSchedule[]) || [],
        expenses: (expRes.data as Expense[]) || [],
        importBatches: (impRes.data as ImportBatch[]) || [],
        siteReports: (dsrRes.data as SiteReport[]) || [],
        projectPhotos: (phoRes.data as ProjectPhoto[]) || [],
        projectDocuments: (docRes.data as ProjectDocument[]) || [],
        materials: (matRes.data as Material[]) || [],
        materialRequests: (reqRes.data as MaterialRequest[]) || [],
        purchaseOrders: (poRes.data as PurchaseOrder[]) || [],
        stockMovements: (stkRes.data as StockMovement[]) || [],
        labourers: (labRes.data as Labourer[]) || [],
        labourAttendance: (attRes.data as LabourAttendance[]) || [],
        labourPayments: (lpayRes.data as LabourPayment[]) || [],
        auditLogs: (audRes.data as AuditLog[]) || [],
        workEnquiries: (wrkRes.data as WorkEnquiry[]) || [],
        workActivities: (wactRes.data as WorkEnquiryActivity[]) || [],
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isSupabaseConfigured && supabase) {
      fetchSupabaseData();
      const { data: listener } = supabase.auth.onAuthStateChange(() => {
        fetchSupabaseData();
      });
      return () => listener.subscription.unsubscribe();
    }
  }, []);

  const currentUser: StaffProfile = useMemo(() => {
    if (isSupabaseConfigured && authUserProfile) {
      return authUserProfile;
    }
    return (
      state.profiles.find((p) => p.role === previewRole) ||
      state.profiles[0] || {
        id: 'usr-mgmt-1',
        full_name: 'Harishh Kumar',
        email: 'harishh@harishhbuildtech.in',
        phone: '9876543210',
        role: previewRole,
        preferred_language: language,
        is_active: true,
      }
    );
  }, [authUserProfile, state.profiles, previewRole, language]);

  const switchPreviewRole = (role: UserRole) => {
    setPreviewRole(role);
    localStorage.setItem(ROLE_STORAGE_KEY, role);
  };

  const signInWithSupabase = async (email: string, password: string): Promise<string | null> => {
    if (!supabase) return 'Supabase is not configured.';
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return error.message;
    await fetchSupabaseData();
    return null;
  };

  const signUpWithSupabase = async (
    email: string,
    password: string,
    fullName: string
  ): Promise<string | null> => {
    if (!supabase) return 'Supabase is not configured.';
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) return error.message;
    if (data.session) {
      await fetchSupabaseData();
    }
    return null;
  };

  const signOutSupabase = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setAuthUserProfile(null);
    setAuthEmail(null);
  };

  const canAccessSection = (section: NavSection) => {
    return ROLE_NAV_ACCESS[currentUser.role].includes(section);
  };

  const visibleProjects = useMemo(() => {
    if (currentUser.role === 'supervisor') {
      const assigned = state.projects.filter((p) => p.supervisor_id === currentUser.id);
      return assigned.length > 0 ? assigned : state.projects.slice(0, 2);
    }
    if (currentUser.role === 'project_manager') {
      const assigned = state.projects.filter((p) => p.project_manager_id === currentUser.id);
      return assigned.length > 0 ? assigned : state.projects;
    }
    return state.projects;
  }, [state.projects, currentUser]);

  const getProjectFinancials = (projectId: string): ProjectFinancials => {
    const proj = state.projects.find((p) => p.id === projectId);
    const contractValue = proj ? Number(proj.contract_value || 0) : 0;
    const totalPaid = state.payments
      .filter((p) => p.project_id === projectId && (p.status === 'Approved' || p.status === 'Reversed'))
      .reduce((acc, p) => acc + Number(p.amount || 0), 0);
    const totalExpenses = state.expenses
      .filter((e) => e.project_id === projectId && (e.status === 'Approved' || e.status === 'Completed'))
      .reduce((acc, e) => acc + Number(e.amount || 0), 0);
    return {
      contractValue,
      totalPaid,
      outstandingBalance: Math.max(0, contractValue - totalPaid),
      totalExpenses,
    };
  };

  const getCustomerFinancials = (customerId: string): ProjectFinancials => {
    const custProjects = state.projects.filter((p) => p.customer_id === customerId);
    return custProjects.reduce(
      (acc, p) => {
        const pf = getProjectFinancials(p.id);
        return {
          contractValue: acc.contractValue + pf.contractValue,
          totalPaid: acc.totalPaid + pf.totalPaid,
          outstandingBalance: acc.outstandingBalance + pf.outstandingBalance,
          totalExpenses: acc.totalExpenses + pf.totalExpenses,
        };
      },
      { contractValue: 0, totalPaid: 0, outstandingBalance: 0, totalExpenses: 0 }
    );
  };

  const appendAudit = (prev: CRMState, action: string, table_name: string, record_id: string, details: string, reason?: string): AuditLog[] => [
    {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actor_name: currentUser.full_name,
      actor_role: currentUser.role,
      action,
      table_name,
      record_id,
      reason,
      details,
      created_at: new Date().toISOString(),
    },
    ...prev.auditLogs,
  ];

  // Smart actionable notifications derived strictly from live database state
  const notifications: AppNotification[] = useMemo(() => {
    const list: AppNotification[] = [];
    const today = todayISO();

    if (['management', 'accountant'].includes(currentUser.role)) {
      state.paymentSchedules
        .filter((s) => s.status === 'Overdue' || (s.status === 'Pending' && s.due_date <= today))
        .forEach((s) => {
          const proj = state.projects.find((p) => p.id === s.project_id);
          list.push({
            id: `notif-sch-${s.id}`,
            type: s.status === 'Overdue' ? 'overdue' : 'payment_due',
            title: `${s.status === 'Overdue' ? 'Overdue' : 'Due'} Payment: ${proj?.name || 'Project'}`,
            title_ta: `கட்டண நிலுவை: ${proj?.name || 'திட்டம்'}`,
            description: `${s.milestone_name} — Due ₹${s.due_amount.toLocaleString('en-IN')}`,
            description_ta: `${s.milestone_name} — ₹${s.due_amount.toLocaleString('en-IN')}`,
            severity: s.status === 'Overdue' ? 'high' : 'medium',
            targetSection: 'accounts_payments',
            targetSubTab: 'schedules',
          });
        });
    }

    if (['management', 'store_manager', 'project_manager'].includes(currentUser.role)) {
      state.materials
        .filter((m) => m.current_stock <= m.reorder_level)
        .forEach((m) => {
          list.push({
            id: `notif-mat-${m.id}`,
            type: 'shortage',
            title: `Low Stock: ${m.name}`,
            title_ta: `பொருள் பற்றாக்குறை: ${m.name_ta || m.name}`,
            description: `${m.current_stock} ${m.unit} left (Reorder at ${m.reorder_level} ${m.unit})`,
            description_ta: `${m.current_stock} ${m.unit} மட்டுமே உள்ளது`,
            severity: 'high',
            targetSection: 'materials_labour',
            targetSubTab: 'materials',
          });
        });

      state.purchaseOrders
        .filter((po) => po.status === 'Pending')
        .forEach((po) => {
          list.push({
            id: `notif-po-${po.id}`,
            type: 'approval',
            title: `Pending PO Approval: ${po.po_code}`,
            title_ta: `கொள்முதல் ஒப்புதல்: ${po.po_code}`,
            description: `${po.vendor_name} — ₹${po.total_amount.toLocaleString('en-IN')}`,
            description_ta: `${po.vendor_name} — ₹${po.total_amount.toLocaleString('en-IN')}`,
            severity: 'medium',
            targetSection: 'materials_labour',
            targetSubTab: 'requests',
          });
        });
    }

    if (['management', 'project_manager', 'supervisor'].includes(currentUser.role)) {
      state.siteReports
        .filter((r) => r.is_delayed)
        .forEach((r) => {
          const proj = state.projects.find((p) => p.id === r.project_id);
          list.push({
            id: `notif-delay-${r.id}`,
            type: 'delay',
            title: `Site Delay: ${proj?.name || r.project_id}`,
            title_ta: `தள தாமதம்: ${proj?.name || ''}`,
            description: r.delay_reason || r.pending_work,
            description_ta: r.delay_reason || r.pending_work,
            severity: 'high',
            targetSection: 'site_operations',
          });
        });

      visibleProjects
        .filter((p) => p.status !== 'Completed')
        .forEach((p) => {
          const hasTodayReport = state.siteReports.some(
            (r) => r.project_id === p.id && r.report_date === today
          );
          if (!hasTodayReport) {
            list.push({
              id: `notif-dsr-${p.id}`,
              type: 'daily_report',
              title: `Daily Report Pending: ${p.name}`,
              title_ta: `தினசரி அறிக்கை நிலுவை: ${p.name}`,
              description: `No site report submitted yet for ${today}`,
              description_ta: `${today} அன்று தள அறிக்கை சமர்ப்பிக்கப்படவில்லை`,
              severity: 'medium',
              targetSection: 'site_operations',
            });
          }
        });
    }

    if (['management', 'office_staff', 'project_manager', 'supervisor'].includes(currentUser.role)) {
      const terminal = new Set<WorkFollowUpStatus>([
        'Work Confirmed',
        'Work Started',
        'Enquiry Closed / Cancelled',
      ]);
      state.workEnquiries
        .filter((w) => !terminal.has(w.current_status))
        .forEach((w) => {
          if (w.next_followup_date && w.next_followup_date < today) {
            list.push({
              id: `notif-wrk-od-${w.id}`,
              type: 'followup_overdue',
              title: `Overdue Follow-Up: ${w.work_code} (${w.client_name})`,
              title_ta: `தாமதமான பின்தொடர்தல்: ${w.work_code}`,
              description: `${w.current_status} • Pending with ${w.pending_with}`,
              description_ta: `${w.current_status} • ${w.pending_with}`,
              severity: 'high',
              targetSection: 'work_followup',
            });
          } else if (w.next_followup_date === today) {
            list.push({
              id: `notif-wrk-due-${w.id}`,
              type: 'followup_due',
              title: `Today's Follow-Up: ${w.work_code} (${w.client_name})`,
              title_ta: `இன்றைய பின்தொடர்தல்: ${w.work_code}`,
              description: w.next_action_required || w.current_status,
              description_ta: w.next_action_required || w.current_status,
              severity: 'medium',
              targetSection: 'work_followup',
            });
          }
          if (w.current_status === 'Quotation Pending' || w.current_status === 'Technical Approval Pending') {
            list.push({
              id: `notif-wrk-qt-${w.id}`,
              type: 'quotation_pending',
              title: `${w.current_status}: ${w.work_code}`,
              title_ta: `மதிப்பீடு நிலுவை: ${w.work_code}`,
              description: `${w.client_name} — ${w.site_location}`,
              description_ta: `${w.client_name} — ${w.site_location}`,
              severity: 'medium',
              targetSection: 'work_followup',
            });
          }
        });
    }

    return list;
  }, [state, currentUser.role, visibleProjects]);

  // --- Mutations ---
  const addCustomer: CRMContextValue['addCustomer'] = async (input) => {
    if (supabase) {
      const { data, error } = await supabase.from('customers').insert(input).select().single();
      if (error) throw error;
      await fetchSupabaseData();
      return data as Customer;
    }
    const created: Customer = {
      ...input,
      id: `cust-${Date.now()}`,
      customer_code: nextSequentialCode('HBT-CUST', state.customers.map((c) => c.customer_code)),
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      customers: [created, ...prev.customers],
      auditLogs: appendAudit(prev, 'CUSTOMER_CREATED', 'customers', created.customer_code, `Added customer ${created.name}`),
    }));
    return created;
  };

  const addProject: CRMContextValue['addProject'] = async (input) => {
    if (supabase) {
      const { data, error } = await supabase.from('projects').insert(input).select().single();
      if (error) throw error;
      await fetchSupabaseData();
      return data as Project;
    }
    const created: Project = {
      ...input,
      id: `proj-${Date.now()}`,
      project_code: nextSequentialCode('HBT-PROJ', state.projects.map((p) => p.project_code)),
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      projects: [created, ...prev.projects],
      auditLogs: appendAudit(prev, 'PROJECT_CREATED', 'projects', created.project_code, `Created project ${created.name}`),
    }));
    return created;
  };

  const updateProjectProgress: CRMContextValue['updateProjectProgress'] = async (projectId, progress, status) => {
    if (supabase) {
      const { error } = await supabase
        .from('projects')
        .update({ progress_percent: progress, ...(status ? { status } : {}) })
        .eq('id', projectId);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, progress_percent: progress, ...(status ? { status } : {}) } : p
      ),
    }));
  };

  const saveQuotation: CRMContextValue['saveQuotation'] = async (input) => {
    if (supabase) {
      const { data, error } = await supabase.from('quotations').insert(input).select().single();
      if (error) throw error;
      await fetchSupabaseData();
      return data as Quotation;
    }
    const created: Quotation = {
      ...input,
      id: `est-${Date.now()}`,
      quotation_code: nextSequentialCode('HBT-EST', state.quotations.map((q) => q.quotation_code)),
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      quotations: [created, ...prev.quotations],
      auditLogs: appendAudit(prev, 'QUOTATION_SAVED', 'quotations', created.quotation_code, `Saved v${created.version} estimate ₹${created.total_amount}`),
    }));
    return created;
  };

  const approveQuotation: CRMContextValue['approveQuotation'] = async (quotationId) => {
    const q = state.quotations.find((x) => x.id === quotationId);
    if (!q) return;
    if (supabase) {
      const { error } = await supabase
        .from('quotations')
        .update({ status: 'Approved', approved_at: new Date().toISOString() })
        .eq('id', quotationId);
      if (error) throw error;
      await supabase.from('projects').update({ contract_value: q.total_amount, status: 'Approved' }).eq('id', q.project_id);
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      quotations: prev.quotations.map((x) =>
        x.id === quotationId
          ? { ...x, status: 'Approved', approved_by: currentUser.full_name, approved_at: new Date().toISOString() }
          : x
      ),
      projects: prev.projects.map((p) =>
        p.id === q.project_id ? { ...p, contract_value: q.total_amount, status: 'Approved' } : p
      ),
      customers: prev.customers.map((c) => (c.id === q.customer_id ? { ...c, status: 'Approved' } : c)),
      auditLogs: appendAudit(prev, 'QUOTATION_APPROVED', 'quotations', q.quotation_code, `Approved quotation ₹${q.total_amount}; updated project contract value`),
    }));
  };

  const addAgreement: CRMContextValue['addAgreement'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('agreements').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      agreements: [{ ...input, id: `agr-${Date.now()}`, created_at: new Date().toISOString() }, ...prev.agreements],
    }));
  };

  const recordPayment: CRMContextValue['recordPayment'] = async (input) => {
    const fin = getProjectFinancials(input.project_id);
    const previous_balance = fin.outstandingBalance;
    const new_balance = Math.max(0, previous_balance - input.amount);

    if (supabase) {
      const { data, error } = await supabase
        .from('payments')
        .insert({ ...input, previous_balance, new_balance })
        .select()
        .single();
      if (error) throw error;
      await fetchSupabaseData();
      return data as Payment;
    }

    const created: Payment = {
      ...input,
      id: `pay-${Date.now()}`,
      receipt_code: nextSequentialCode('HBT-PAY', state.payments.map((p) => p.receipt_code)),
      previous_balance,
      new_balance,
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      payments: [created, ...prev.payments],
      auditLogs: appendAudit(
        prev,
        'PAYMENT_RECORDED',
        'payments',
        created.receipt_code,
        `Recorded ${created.payment_method} payment of ₹${created.amount} from ${created.payer_name}`
      ),
    }));
    return created;
  };

  const createPaymentAdjustment: CRMContextValue['createPaymentAdjustment'] = async ({
    parentPaymentId,
    entryType,
    amount,
    reason,
  }) => {
    const parent = state.payments.find((p) => p.id === parentPaymentId);
    if (!parent) throw new Error('Original payment not found');
    const signedAmount = entryType === 'reversal' ? -Math.abs(parent.amount) : amount;
    const fin = getProjectFinancials(parent.project_id);
    const previous_balance = fin.outstandingBalance;
    const new_balance = Math.max(0, previous_balance - signedAmount);

    if (supabase) {
      if (entryType === 'reversal') {
        await supabase.from('payments').update({ status: 'Reversed' }).eq('id', parent.id);
      }
      const { data, error } = await supabase
        .from('payments')
        .insert({
          customer_id: parent.customer_id,
          project_id: parent.project_id,
          amount: signedAmount,
          entry_type: entryType,
          parent_payment_id: parent.id,
          payment_date: todayISO(),
          payment_day: new Date().toLocaleDateString('en-IN', { weekday: 'long' }),
          payment_time: new Date().toTimeString().slice(0, 5),
          payment_method: parent.payment_method,
          transaction_ref: `ADJ-${parent.receipt_code}`,
          payer_name: parent.payer_name,
          receiver_name: currentUser.full_name,
          receiver_confirmed: true,
          previous_balance,
          new_balance,
          status: 'Approved',
          notes: `${entryType.toUpperCase()}: ${reason}`,
        })
        .select()
        .single();
      if (error) throw error;
      await fetchSupabaseData();
      return data as Payment;
    }

    const created: Payment = {
      id: `pay-${Date.now()}`,
      receipt_code: nextSequentialCode('HBT-PAY', state.payments.map((p) => p.receipt_code)),
      customer_id: parent.customer_id,
      project_id: parent.project_id,
      amount: signedAmount,
      entry_type: entryType,
      parent_payment_id: parent.id,
      payment_date: todayISO(),
      payment_day: new Date().toLocaleDateString('en-IN', { weekday: 'long' }),
      payment_time: new Date().toTimeString().slice(0, 5),
      payment_method: parent.payment_method,
      transaction_ref: `ADJ-${parent.receipt_code}`,
      payer_name: parent.payer_name,
      receiver_name: currentUser.full_name,
      receiver_confirmed: true,
      previous_balance,
      new_balance,
      status: 'Approved',
      notes: `${entryType.toUpperCase()}: ${reason}`,
      created_at: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      payments: [
        created,
        ...prev.payments.map((p) => (p.id === parent.id && entryType === 'reversal' ? { ...p, status: 'Reversed' as const } : p)),
      ],
      auditLogs: appendAudit(
        prev,
        entryType === 'reversal' ? 'PAYMENT_REVERSED' : 'PAYMENT_ADJUSTED',
        'payments',
        created.receipt_code,
        `Created ${entryType} against ${parent.receipt_code} for ₹${signedAmount}`,
        reason
      ),
    }));
    return created;
  };

  const addPaymentSchedule: CRMContextValue['addPaymentSchedule'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('payment_schedules').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      paymentSchedules: [...prev.paymentSchedules, { ...input, id: `sch-${Date.now()}` }],
    }));
  };

  const addExpense: CRMContextValue['addExpense'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('expenses').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    const created: Expense = {
      ...input,
      id: `exp-${Date.now()}`,
      expense_code: nextSequentialCode('HBT-EXP', state.expenses.map((e) => e.expense_code)),
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      expenses: [created, ...prev.expenses],
      auditLogs: appendAudit(prev, 'EXPENSE_ADDED', 'expenses', created.expense_code, `${created.category}: ₹${created.amount}`),
    }));
  };

  const approveExpense: CRMContextValue['approveExpense'] = async (expenseId) => {
    if (supabase) {
      const { error } = await supabase.from('expenses').update({ status: 'Approved' }).eq('id', expenseId);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === expenseId ? { ...e, status: 'Approved' } : e)),
    }));
  };

  const recordImportBatch: CRMContextValue['recordImportBatch'] = async ({ batch, paymentsToInsert }) => {
    if (supabase) {
      const { data: batchData, error: batchErr } = await supabase
        .from('import_batches')
        .insert({ ...batch, imported_by: currentUser.id })
        .select()
        .single();
      if (batchErr) throw batchErr;
      if (paymentsToInsert.length > 0) {
        const rows = paymentsToInsert.map((p) => {
          const fin = getProjectFinancials(p.project_id);
          return {
            ...p,
            import_batch_id: batchData.id,
            previous_balance: fin.outstandingBalance,
            new_balance: Math.max(0, fin.outstandingBalance - p.amount),
          };
        });
        const { error: payErr } = await supabase.from('payments').insert(rows);
        if (payErr) throw payErr;
      }
      await fetchSupabaseData();
      return;
    }

    const batchId = `imp-${Date.now()}`;
    const newBatch: ImportBatch = {
      ...batch,
      id: batchId,
      imported_by: currentUser.full_name,
      created_at: new Date().toISOString(),
    };

    const existingCodes = [...state.payments.map((p) => p.receipt_code)];
    const runningPaidByProject: Record<string, number> = {};
    state.projects.forEach((p) => {
      runningPaidByProject[p.id] = getProjectFinancials(p.id).totalPaid;
    });

    const newPayments: Payment[] = paymentsToInsert.map((p) => {
      const code = nextSequentialCode('HBT-PAY', existingCodes);
      existingCodes.push(code);
      const proj = state.projects.find((pr) => pr.id === p.project_id);
      const contract = proj?.contract_value || 0;
      const paidBefore = runningPaidByProject[p.project_id] || 0;
      const prevBal = Math.max(0, contract - paidBefore);
      const newBal = Math.max(0, prevBal - p.amount);
      runningPaidByProject[p.project_id] = paidBefore + p.amount;
      return {
        ...p,
        id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        receipt_code: code,
        previous_balance: prevBal,
        new_balance: newBal,
        import_batch_id: batchId,
        created_at: new Date().toISOString(),
      };
    });

    setState((prev) => ({
      ...prev,
      importBatches: [newBatch, ...prev.importBatches],
      payments: [...newPayments, ...prev.payments],
      auditLogs: appendAudit(
        prev,
        'EXCEL_ACCOUNTS_IMPORT',
        'import_batches',
        newBatch.file_name,
        `Imported ${newPayments.length} verified records (${batch.duplicate_rows} duplicates skipped, ${batch.error_rows} errors)`
      ),
    }));
  };

  const submitSiteReport: CRMContextValue['submitSiteReport'] = async (input) => {
    if (supabase) {
      const { data, error } = await supabase.from('site_reports').insert(input).select().single();
      if (error) throw error;
      await fetchSupabaseData();
      return data as SiteReport;
    }
    const created: SiteReport = {
      ...input,
      id: `dsr-${Date.now()}`,
      report_code: nextSequentialCode('HBT-DSR', state.siteReports.map((r) => r.report_code)),
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      siteReports: [created, ...prev.siteReports],
      auditLogs: appendAudit(prev, 'SITE_REPORT_SUBMITTED', 'site_reports', created.report_code, `Submitted daily report for ${created.work_stage}`),
    }));
    return created;
  };

  const approveSiteReport: CRMContextValue['approveSiteReport'] = async (reportId) => {
    if (supabase) {
      const { error } = await supabase.from('site_reports').update({ status: 'Approved' }).eq('id', reportId);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      siteReports: prev.siteReports.map((r) =>
        r.id === reportId ? { ...r, status: 'Approved', approved_by: currentUser.full_name } : r
      ),
    }));
  };

  const addProjectPhoto: CRMContextValue['addProjectPhoto'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('project_photos').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      projectPhotos: [{ ...input, id: `pho-${Date.now()}` }, ...prev.projectPhotos],
    }));
  };

  const addProjectDocument: CRMContextValue['addProjectDocument'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('project_documents').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      projectDocuments: [{ ...input, id: `doc-${Date.now()}`, created_at: new Date().toISOString() }, ...prev.projectDocuments],
    }));
  };

  const addMaterialRequest: CRMContextValue['addMaterialRequest'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('material_requests').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    const created: MaterialRequest = {
      ...input,
      id: `req-${Date.now()}`,
      request_code: nextSequentialCode('HBT-REQ', state.materialRequests.map((r) => r.request_code)),
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      materialRequests: [created, ...prev.materialRequests],
    }));
  };

  const updateMaterialRequestStatus: CRMContextValue['updateMaterialRequestStatus'] = async (id, status) => {
    if (supabase) {
      const { error } = await supabase.from('material_requests').update({ status }).eq('id', id);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      materialRequests: prev.materialRequests.map((r) =>
        r.id === id ? { ...r, status, approved_by: currentUser.full_name } : r
      ),
    }));
  };

  const createPurchaseOrder: CRMContextValue['createPurchaseOrder'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('purchase_orders').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    const created: PurchaseOrder = {
      ...input,
      id: `po-${Date.now()}`,
      po_code: nextSequentialCode('HBT-PO', state.purchaseOrders.map((p) => p.po_code)),
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      purchaseOrders: [created, ...prev.purchaseOrders],
    }));
  };

  const approvePurchaseOrder: CRMContextValue['approvePurchaseOrder'] = async (id) => {
    if (supabase) {
      const { error } = await supabase.from('purchase_orders').update({ status: 'Approved' }).eq('id', id);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      purchaseOrders: prev.purchaseOrders.map((p) => (p.id === id ? { ...p, status: 'Approved' } : p)),
    }));
  };

  const recordStockMovement: CRMContextValue['recordStockMovement'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('stock_movements').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    const created: StockMovement = {
      ...input,
      id: `stk-${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      stockMovements: [created, ...prev.stockMovements],
      materials: prev.materials.map((m) => {
        if (m.id !== input.material_id) return m;
        const delta = input.movement_type === 'received' || input.movement_type === 'adjustment' ? input.quantity : -input.quantity;
        return { ...m, current_stock: Math.max(0, Number((m.current_stock + delta).toFixed(2))) };
      }),
    }));
  };

  const addMaterial: CRMContextValue['addMaterial'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('materials').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    const created: Material = {
      ...input,
      id: `mat-${Date.now()}`,
      material_code: nextSequentialCode('HBT-MAT', state.materials.map((m) => m.material_code)),
    };
    setState((prev) => ({ ...prev, materials: [...prev.materials, created] }));
  };

  const addLabourer: CRMContextValue['addLabourer'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('labourers').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    const created: Labourer = {
      ...input,
      id: `lab-${Date.now()}`,
      labour_code: nextSequentialCode('HBT-LAB', state.labourers.map((l) => l.labour_code)),
    };
    setState((prev) => ({ ...prev, labourers: [...prev.labourers, created] }));
  };

  const markLabourAttendance: CRMContextValue['markLabourAttendance'] = async (input) => {
    if (supabase) {
      const { error } = await supabase
        .from('labour_attendance')
        .upsert(input, { onConflict: 'labourer_id,attendance_date' });
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => {
      const existsIdx = prev.labourAttendance.findIndex(
        (a) => a.labourer_id === input.labourer_id && a.attendance_date === input.attendance_date
      );
      if (existsIdx >= 0) {
        const next = [...prev.labourAttendance];
        next[existsIdx] = { ...next[existsIdx], ...input };
        return { ...prev, labourAttendance: next };
      }
      return {
        ...prev,
        labourAttendance: [{ ...input, id: `att-${Date.now()}` }, ...prev.labourAttendance],
      };
    });
  };

  const recordLabourPayment: CRMContextValue['recordLabourPayment'] = async (input) => {
    if (supabase) {
      const { error } = await supabase.from('labour_payments').insert(input);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      labourPayments: [{ ...input, id: `lpay-${Date.now()}` }, ...prev.labourPayments],
    }));
  };

  const updateStaffRole: CRMContextValue['updateStaffRole'] = async (profileId, role, isActive) => {
    if (supabase) {
      const { error } = await supabase.from('profiles').update({ role, is_active: isActive }).eq('id', profileId);
      if (error) throw error;
      await fetchSupabaseData();
      return;
    }
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === profileId ? { ...p, role, is_active: isActive } : p)),
    }));
  };

  const addWorkEnquiry: CRMContextValue['addWorkEnquiry'] = async (input) => {
    const today = todayISO();
    if (supabase) {
      const { data, error } = await supabase
        .from('work_enquiries')
        .insert({ ...input, last_updated_date: today })
        .select()
        .single();
      if (error) throw error;
      const created = data as WorkEnquiry;
      await supabase.from('work_enquiry_activities').insert({
        work_enquiry_id: created.id,
        actor_name: currentUser.full_name,
        actor_role: currentUser.role,
        action_summary: 'Registered New Enquiry',
        status_to: created.current_status,
        notes: created.next_action_required || created.work_description,
      });
      await fetchSupabaseData();
      return created;
    }

    const created: WorkEnquiry = {
      ...input,
      id: `wrk-${Date.now()}`,
      work_code: nextSequentialCode('HBT-WRK', state.workEnquiries.map((w) => w.work_code)),
      last_updated_date: today,
      created_at: new Date().toISOString(),
    };
    const activity: WorkEnquiryActivity = {
      id: `wact-${Date.now()}`,
      work_enquiry_id: created.id,
      actor_name: currentUser.full_name,
      actor_role: currentUser.role,
      action_summary: 'Registered New Enquiry',
      status_to: created.current_status,
      notes: created.next_action_required || created.work_description,
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      workEnquiries: [created, ...prev.workEnquiries],
      workActivities: [activity, ...prev.workActivities],
      auditLogs: appendAudit(
        prev,
        'WORK_ENQUIRY_CREATED',
        'work_enquiries',
        created.work_code,
        `Registered enquiry for ${created.client_name} (${created.site_location})`
      ),
    }));
    return created;
  };

  const updateWorkEnquiry: CRMContextValue['updateWorkEnquiry'] = async ({
    id,
    patch,
    actionSummary,
    notes,
    statusTo,
  }) => {
    const existing = state.workEnquiries.find((w) => w.id === id);
    if (!existing) return;
    const today = todayISO();
    const nextStatus = statusTo || patch.current_status || existing.current_status;
    const mergedPatch = { ...patch, current_status: nextStatus, last_updated_date: today };

    if (supabase) {
      const { error } = await supabase.from('work_enquiries').update(mergedPatch).eq('id', id);
      if (error) throw error;
      await supabase.from('work_enquiry_activities').insert({
        work_enquiry_id: id,
        actor_name: currentUser.full_name,
        actor_role: currentUser.role,
        action_summary: actionSummary,
        status_from: existing.current_status,
        status_to: nextStatus,
        notes: notes || '',
      });
      await fetchSupabaseData();
      return;
    }

    const activity: WorkEnquiryActivity = {
      id: `wact-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      work_enquiry_id: id,
      actor_name: currentUser.full_name,
      actor_role: currentUser.role,
      action_summary: actionSummary,
      status_from: existing.current_status,
      status_to: nextStatus,
      notes: notes || '',
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      workEnquiries: prev.workEnquiries.map((w) => (w.id === id ? { ...w, ...mergedPatch } : w)),
      workActivities: [activity, ...prev.workActivities],
    }));
  };

  const confirmAndTransferWorkEnquiry: CRMContextValue['confirmAndTransferWorkEnquiry'] = async ({
    workEnquiryId,
    contractValue = 0,
    builtUpSqft = 0,
  }) => {
    const wrk = state.workEnquiries.find((w) => w.id === workEnquiryId);
    if (!wrk) throw new Error('Work enquiry not found');

    // Reuse existing customer if phone matches, else auto-create without re-entry
    let customer = state.customers.find((c) => c.phone === wrk.contact_number);
    if (!customer) {
      customer = await addCustomer({
        name: wrk.client_name,
        phone: wrk.contact_number,
        address: wrk.site_location,
        city: wrk.site_location.split(',').pop()?.trim() || 'Coimbatore',
        enquiry_source: `Work Follow-Up (${wrk.work_code})`,
        notes: wrk.work_description,
        status: 'Approved',
      });
    }

    const project = await addProject({
      customer_id: customer.id,
      name: `${wrk.client_name} — ${wrk.work_category}`,
      site_address: wrk.site_location,
      project_type: wrk.work_category,
      built_up_sqft: builtUpSqft,
      floors: 1,
      contract_value: contractValue,
      start_date: todayISO(),
      progress_percent: 0,
      status: 'Approved',
      supervisor_id: wrk.assigned_staff_id || undefined,
    });

    await updateWorkEnquiry({
      id: wrk.id,
      statusTo: 'Work Confirmed',
      actionSummary: `Work Confirmed & Transferred to Active Project ${project.project_code}`,
      notes: `Auto-linked Customer ${customer.customer_code} & Project ${project.project_code}`,
      patch: {
        converted_customer_id: customer.id,
        converted_project_id: project.id,
        pending_reason: 'Transferred to Active Project Management',
        pending_with: wrk.assigned_staff_name,
        next_action_required: 'Kick off project schedule & initial advance payment',
      },
    });

    return { customer, project };
  };

  const resetPreviewData = () => {
    clearTempDatabase();
    setState(INITIAL_PREVIEW_STATE);
  };

  return (
    <CRMContext.Provider
      value={{
        state,
        currentUser,
        language,
        setLanguage,
        isLiveSupabase: isSupabaseConfigured,
        isLoading,
        authEmail,
        signInWithSupabase,
        signUpWithSupabase,
        signOutSupabase,
        switchPreviewRole,
        canAccessSection,
        getProjectFinancials,
        getCustomerFinancials,
        visibleProjects,
        notifications,
        addCustomer,
        addProject,
        updateProjectProgress,
        saveQuotation,
        approveQuotation,
        addAgreement,
        recordPayment,
        createPaymentAdjustment,
        addPaymentSchedule,
        addExpense,
        approveExpense,
        recordImportBatch,
        submitSiteReport,
        approveSiteReport,
        addProjectPhoto,
        addProjectDocument,
        addMaterialRequest,
        updateMaterialRequestStatus,
        createPurchaseOrder,
        approvePurchaseOrder,
        recordStockMovement,
        addMaterial,
        addLabourer,
        markLabourAttendance,
        recordLabourPayment,
        updateStaffRole,
        addWorkEnquiry,
        updateWorkEnquiry,
        confirmAndTransferWorkEnquiry,
        resetPreviewData,
      }}
    >
      {children}
    </CRMContext.Provider>
  );
};

export function useCRM() {
  const ctx = useContext(CRMContext);
  if (!ctx) throw new Error('useCRM must be used inside CRMProvider');
  return ctx;
}
