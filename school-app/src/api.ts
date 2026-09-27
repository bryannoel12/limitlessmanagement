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
  status?: string;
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

export interface StaffMember {
  id: string;
  staff_number: string;
  first_name: string;
  last_name: string;
  gender: string;
  phone?: string;
  role: string;
  class_level?: string;
  hired_at: string;
}

export interface TimetableSlot {
  id: string;
  class_level: string;
  academic_year: string;
  day_of_week: number;
  period: number;
  subject_name: string;
  staff_id?: string;
  staff_name?: string;
}

export interface PeriodInfo {
  number: number;
  label: string;
  start: string;
  end: string;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  class_level: string;
  attendance_date: string;
  status: string;
}

export interface AttendanceRow {
  student_id: string;
  admission_number: string;
  student_name: string;
  gender: string;
  monday?: string;
  tuesday?: string;
  wednesday?: string;
  thursday?: string;
  friday?: string;
  present_count: number;
  absent_count: number;
}

export interface ClassRegister {
  class_level: string;
  academic_year: string;
  students: Student[];
  total: number;
  males: number;
  females: number;
}

export interface AppUser {
  id: string;
  username: string;
  display_name: string;
  role: string;
  class_level?: string;
}

export interface PromotionRecord {
  id: string;
  student_id: string;
  student_name: string;
  from_class: string;
  to_class: string;
  academic_year: string;
  promoted_at: string;
}

export interface SmsSettings {
  provider: string;
  api_key: string;
  sender_id: string;
}

export interface SmsDraft {
  student_id: string;
  student_name: string;
  guardian_name?: string;
  phone?: string;
  msisdn?: string;
  whatsapp_url?: string;
  message: string;
  balance: number;
}

export interface SmsSendResult {
  sent: number;
  failed: number;
  skipped: number;
  errors: string[];
}

export const api = {
  getLicenseStatus: () => invoke<LicenseStatus | null>("get_license_status"),
  activateLicense: (code: string) => invoke<LicenseStatus>("activate_license", { code }),
  activateLicenseFile: (path: string) => invoke<LicenseStatus>("activate_license_file", { path }),
  getLicenseCode: () => invoke<string>("get_license_code"),
  exportLicenseFile: () => invoke<string>("export_license_file"),
  listStudents: (class_level?: string) =>
    invoke<Student[]>("list_students", { class_level: class_level ?? null }),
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
  listStaff: () => invoke<StaffMember[]>("list_staff"),
  addStaff: (data: {
    staff_number: string;
    first_name: string;
    last_name: string;
    gender: string;
    phone?: string;
    role: string;
    class_level?: string;
  }) => invoke<StaffMember>("add_staff", data),
  getStaffRoles: () => invoke<string[]>("get_staff_roles"),
  getWeekdays: () => invoke<string[]>("get_weekdays"),
  getPeriods: () => invoke<PeriodInfo[]>("get_periods"),
  savePeriods: (periods: PeriodInfo[]) => invoke<void>("save_periods", { periods }),
  getSchoolLogo: () => invoke<string | null>("get_school_logo"),
  saveSchoolLogo: (logo_data_url: string) => invoke<void>("save_school_logo", { logo_data_url }),
  listTimetable: (class_level: string, academic_year: string) =>
    invoke<TimetableSlot[]>("list_timetable", { class_level, academic_year }),
  saveTimetableSlot: (data: {
    class_level: string;
    academic_year: string;
    day_of_week: number;
    period: number;
    subject_name: string;
    staff_id?: string;
  }) => invoke<TimetableSlot>("save_timetable_slot", data),
  clearTimetableSlot: (class_level: string, academic_year: string, day_of_week: number, period: number) =>
    invoke<void>("clear_timetable_slot", { class_level, academic_year, day_of_week, period }),
  saveAttendance: (student_id: string, class_level: string, attendance_date: string, status: string) =>
    invoke<AttendanceRecord>("save_attendance", { student_id, class_level, attendance_date, status }),
  weekAttendance: (class_level: string, week_start: string) =>
    invoke<AttendanceRow[]>("week_attendance", { class_level, week_start }),
  getAttendanceStatuses: () => invoke<string[]>("get_attendance_statuses"),
  classRegister: (class_level: string, academic_year: string) =>
    invoke<ClassRegister>("class_register", { class_level, academic_year }),
  updateStudent: (data: {
    id: string;
    admission_number: string;
    first_name: string;
    last_name: string;
    gender: string;
    date_of_birth?: string;
    class_level: string;
    guardian_name?: string;
    guardian_phone?: string;
  }) => invoke<Student>("update_student", data),
  updateStaff: (data: {
    id: string;
    staff_number: string;
    first_name: string;
    last_name: string;
    gender: string;
    phone?: string;
    role: string;
    class_level?: string;
  }) => invoke<StaffMember>("update_staff", data),
  hasUsers: () => invoke<boolean>("has_users"),
  setupHeadteacher: (username: string, pin: string, display_name: string) =>
    invoke<AppUser>("setup_headteacher", { username, pin, display_name }),
  login: (username: string, pin: string) => invoke<AppUser>("login", { username, pin }),
  logout: () => invoke<void>("logout"),
  currentSession: () => invoke<AppUser | null>("current_session"),
  listUsers: () => invoke<AppUser[]>("list_users"),
  addUser: (data: {
    username: string;
    pin: string;
    display_name: string;
    role: string;
    class_level?: string;
  }) => invoke<AppUser>("add_user", data),
  changePin: (old_pin: string, new_pin: string) => invoke<void>("change_pin", { old_pin, new_pin }),
  resetUserPin: (user_id: string, new_pin: string) =>
    invoke<void>("reset_user_pin", { user_id, new_pin }),
  recoverHeadteacher: (recovery_code: string, username: string, pin: string, display_name: string) =>
    invoke<AppUser>("recover_headteacher", { recovery_code, username, pin, display_name }),
  getUserRoles: () => invoke<string[]>("get_user_roles"),
  nextClass: (class_level: string) => invoke<string | null>("next_class", { class_level }),
  promoteClass: (from_class: string, academic_year: string, student_ids: string[]) =>
    invoke<PromotionRecord[]>("promote_class", { from_class, academic_year, student_ids }),
  listPromotions: (academic_year: string) =>
    invoke<PromotionRecord[]>("list_promotions", { academic_year }),
  transferStudent: (student_id: string, to_class: string) =>
    invoke<void>("transfer_student", { student_id, to_class }),
  getSmsSettings: () => invoke<SmsSettings>("get_sms_settings"),
  saveSmsSettings: (provider: string, api_key: string, sender_id: string) =>
    invoke<void>("save_sms_settings", { provider, api_key, sender_id }),
  feeReminderDrafts: (academic_year: string, term: string) =>
    invoke<SmsDraft[]>("fee_reminder_drafts", { academic_year, term }),
  sendFeeReminders: (academic_year: string, term: string, student_ids: string[]) =>
    invoke<SmsSendResult>("send_fee_reminders", { academic_year, term, student_ids }),
  deleteFeeItem: (id: string) => invoke<void>("delete_fee_item", { id }),
  deleteUser: (id: string) => invoke<void>("delete_user", { id }),
  createBackup: () => invoke<string>("create_school_backup"),
  restoreBackup: (path: string) => invoke<void>("restore_school_backup", { path }),
  listBackups: () => invoke<string[]>("list_school_backups"),
  getSyncSettings: () => invoke<SyncSettings>("get_sync_settings"),
  saveSyncSettings: (enabled: boolean, url: string, token: string) =>
    invoke<SyncSettings>("save_sync_settings", { enabled, url, token }),
  testSyncConnection: () => invoke<string>("test_sync_connection"),
  runOnlineSync: () => invoke<SyncResult>("run_online_sync"),
};

export interface SyncSettings {
  enabled: boolean;
  url: string;
  token: string;
  last_synced_at?: string;
  last_error?: string;
  last_summary?: string;
}

export interface SyncResult {
  students_pushed: number;
  students_pulled: number;
  fee_items_pushed: number;
  fee_items_pulled: number;
  fee_payments_pushed: number;
  fee_payments_pulled: number;
  synced_at: string;
}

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

export function toYmd(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function mondayOf(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
  return toYmd(d);
}

export function addDays(ymd: string, days: number) {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return toYmd(date);
}

export function attendanceLetter(status?: string) {
  switch (status) {
    case "present":
      return "P";
    case "absent":
      return "A";
    case "late":
      return "L";
    case "excused":
      return "E";
    default:
      return "";
  }
}

export function canSee(role: string, page: string) {
  if (page === "more") return role === "headteacher" || role === "teacher";
  if (role === "headteacher") return true;
  if (role === "accountant") return ["dashboard", "fees", "exports", "settings"].includes(page);
  if (role === "teacher") {
    return ["dashboard", "students", "attendance", "academics", "timetable", "exports", "settings"].includes(page);
  }
  return false;
}

export function roleLabel(role: string) {
  switch (role) {
    case "headteacher":
      return "Headteacher";
    case "teacher":
      return "Teacher";
    case "accountant":
      return "Accountant";
    default:
      return role;
  }
}

export function friendlyError(err: unknown) {
  return String(err).replace(/^error: /i, "");
}
