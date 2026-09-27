import { invoke } from "@tauri-apps/api/core";

export interface SchoolRecord {
  id: string;
  name: string;
  contact_name: string;
  phone: string;
  email?: string;
  location?: string;
  created_at: string;
  sync_url?: string;
  sync_token?: string;
}

export interface PaymentRecord {
  id: string;
  school_id: string;
  plan: string;
  academic_year: string;
  amount_ghs: number;
  method: string;
  reference?: string;
  notes?: string;
  paid_at: string;
  license_code: string;
}

export interface IssuedLicense {
  id: string;
  school_id: string;
  school_name: string;
  plan: string;
  academic_year: string;
  license_code: string;
  expires_at: string;
  payment_id: string;
  created_at: string;
}

export interface DashboardStats {
  total_schools: number;
  total_payments: number;
  total_revenue: number;
  active_licenses: number;
}

export interface PaymentWithLicense {
  payment: PaymentRecord;
  license: IssuedLicense;
}

export const api = {
  hasAdminPin: () => invoke<boolean>("has_admin_pin"),
  setupAdminPin: (pin: string) => invoke<void>("setup_admin_pin", { pin }),
  unlockAdmin: (pin: string) => invoke<void>("unlock_admin", { pin }),
  lockAdmin: () => invoke<void>("lock_admin"),
  changeAdminPin: (old_pin: string, new_pin: string) =>
    invoke<void>("change_admin_pin", { old_pin, new_pin }),
  createBackup: () => invoke<string>("create_admin_backup"),
  restoreBackup: (path: string) => invoke<void>("restore_admin_backup", { path }),
  getDashboard: () => invoke<DashboardStats>("get_dashboard"),
  listSchools: () => invoke<SchoolRecord[]>("list_schools"),
  createSchool: (data: {
    name: string;
    contact_name: string;
    phone: string;
    email?: string;
    location?: string;
  }) => invoke<SchoolRecord>("create_school", data),
  saveSchoolSync: (school_id: string, sync_url?: string, sync_token?: string) =>
    invoke<SchoolRecord>("save_school_sync", { school_id, sync_url, sync_token }),
  recordPayment: (data: {
    school_id: string;
    plan: string;
    academic_year: string;
    amount_ghs: number;
    method: string;
    reference?: string;
    notes?: string;
  }) => invoke<PaymentWithLicense>("record_payment", data),
  listPayments: () => invoke<PaymentRecord[]>("list_payments"),
  listLicenses: () => invoke<IssuedLicense[]>("list_licenses"),
  generateRecoveryCode: (school_id: string) =>
    invoke<string>("generate_recovery_code", { school_id }),
  exportPublicKey: () => invoke<string>("export_public_key"),
  getDefaultAcademicYear: () => invoke<string>("get_default_academic_year"),
};

export function planLabel(plan: string) {
  switch (plan) {
    case "term1":
      return "Term 1";
    case "term2":
      return "Term 2";
    case "term3":
      return "Term 3";
    case "yearly":
      return "Yearly";
    default:
      return plan;
  }
}

export function methodLabel(method: string) {
  switch (method) {
    case "mtn_momo":
      return "MTN MoMo";
    case "vodafone_cash":
      return "Vodafone Cash";
    case "airteltigo_money":
      return "AirtelTigo Money";
    case "bank_transfer":
      return "Bank Transfer";
    case "cash":
      return "Cash";
    default:
      return "Other";
  }
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatMoney(amount: number) {
  return `₵${amount.toLocaleString("en-GH", { minimumFractionDigits: 2 })}`;
}

export function friendlyError(err: unknown) {
  const text = String(err);
  return text.replace(/^error: /i, "").replace(/^[A-Za-z.]+error:?\s*/i, "");
}
