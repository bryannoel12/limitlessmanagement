import { invoke } from "@tauri-apps/api/core";

export interface LicenseStatus {
  valid: boolean;
  school_name: string;
  plan: string;
  academic_year: string;
  expires_at: string;
  days_remaining: number;
  read_only: boolean;
  message: string;
}

export interface Student {
  id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
  gender: string;
  date_of_birth?: string;
  class_level: string;
  guardian_name?: string;
  guardian_phone?: string;
  enrolled_at: string;
}

export interface FeeItem {
  id: string;
  name: string;
  amount_ghs: number;
  academic_year: string;
  term: string;
  class_level?: string;
  created_at: string;
}

export interface FeePayment {
  id: string;
  receipt_number: string;
  student_id: string;
  fee_item_id: string;
  amount_ghs: number;
  method: string;
  reference?: string;
  notes?: string;
  paid_at: string;
}

export interface FeePaymentDetail {
  payment: FeePayment;
  student_name: string;
  admission_number: string;
  fee_name: string;
}

export interface StudentFeeBalance {
  student_id: string;
  admission_number: string;
  student_name: string;
  class_level: string;
  total_due: number;
  total_paid: number;
  balance: number;
}

export interface Subject {
  id: string;
  name: string;
  class_level: string;
  academic_year: string;
  created_at: string;
}

export interface MarkRow {
  student_id: string;
  admission_number: string;
  student_name: string;
  subject_id: string;
  subject_name: string;
  class_score: number;
  exam_score: number;
  total: number;
  grade: string;
  remarks: string;
}

export interface TermReportSubject {
  subject_name: string;
  class_score: number;
  exam_score: number;
  total: number;
  grade: string;
  remarks: string;
}

export interface TermReport {
  student_id: string;
  admission_number: string;
  student_name: string;
  class_level: string;
  academic_year: string;
  term: string;
  subjects: TermReportSubject[];
  average: number;
  overall_grade: string;
  position?: number;
  total_students: number;
}

export const api = {
  getLicenseStatus: () => invoke<LicenseStatus | null>("get_license_status"),
  activateLicense: (code: string) => invoke<LicenseStatus>("activate_license", { code }),
  listStudents: () => invoke<Student[]>("list_students"),
  addStudent: (data: {
    admission_number: string;
    first_name: string;
    last_name: string;
    gender: string;
    date_of_birth?: string;
    class_level: string;
    guardian_name?: string;
    guardian_phone?: string;
  }) => invoke<Student>("add_student", data),
  getClassLevels: () => invoke<string[]>("get_class_levels"),
  getSchoolAcademicYear: () => invoke<string>("get_school_academic_year"),
  listFeeItems: (academic_year?: string, term?: string) =>
    invoke<FeeItem[]>("list_fee_items", { academic_year, term }),
  addFeeItem: (data: {
    name: string;
    amount_ghs: number;
    academic_year: string;
    term: string;
    class_level?: string;
  }) => invoke<FeeItem>("add_fee_item", data),
  recordFeePayment: (data: {
    student_id: string;
    fee_item_id: string;
    amount_ghs: number;
    method: string;
    reference?: string;
    notes?: string;
  }) => invoke<FeePayment>("record_fee_payment", data),
  listFeePayments: () => invoke<FeePaymentDetail[]>("list_fee_payments"),
  feeBalances: (academic_year: string, term: string) =>
    invoke<StudentFeeBalance[]>("fee_balances", { academic_year, term }),
  listSubjects: (class_level: string, academic_year: string) =>
    invoke<Subject[]>("list_subjects", { class_level, academic_year }),
  addSubject: (name: string, class_level: string, academic_year: string) =>
    invoke<Subject>("add_subject", { name, class_level, academic_year }),
  seedDefaultSubjects: (class_level: string, academic_year: string) =>
    invoke<Subject[]>("seed_default_subjects", { class_level, academic_year }),
  saveMark: (data: {
    student_id: string;
    subject_id: string;
    academic_year: string;
    term: string;
    class_score: number;
    exam_score: number;
  }) => invoke<void>("save_mark", data),
  marksForClass: (class_level: string, academic_year: string, term: string) =>
    invoke<MarkRow[]>("marks_for_class", { class_level, academic_year, term }),
  studentTermReport: (student_id: string, academic_year: string, term: string) =>
    invoke<TermReport>("student_term_report", { student_id, academic_year, term }),
  classTermReports: (class_level: string, academic_year: string, term: string) =>
    invoke<TermReport[]>("class_term_reports", { class_level, academic_year, term }),
};

export function planLabel(plan: string) {
  switch (plan) {
    case "Term1":
    case "term1":
      return "Term 1";
    case "Term2":
    case "term2":
      return "Term 2";
    case "Term3":
    case "term3":
      return "Term 3";
    case "Yearly":
    case "yearly":
      return "Yearly";
    default:
      return plan;
  }
}

export function termLabel(term: string) {
  switch (term) {
    case "term1":
      return "Term 1";
    case "term2":
      return "Term 2";
    case "term3":
      return "Term 3";
    case "yearly":
      return "Yearly";
    default:
      return term;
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

export function formatMoney(amount: number) {
  return `₵${amount.toLocaleString("en-GH", { minimumFractionDigits: 2 })}`;
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
