mod academics;
mod db;
mod fees;
mod sms;
mod staff;
mod sync;
mod users;

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use chrono::Utc;
use db::{verify_and_parse, SchoolDb};
use limitless_core::{
    school_periods, AppUser, AttendanceRecord, AttendanceRow, ClassRegister, FeeItem, FeePayment,
    FeePaymentDetail, LicenseStatus, Mark, MarkRow, PaymentMethod, PeriodInfo, PromotionRecord,
    SmsDraft, SmsSendResult, SmsSettings, StaffMember, Student, StudentFeeBalance, Subject, TermReport,
    TimetableSlot, verify_recovery_code, ATTENDANCE_STATUSES, CLASS_LEVELS, STAFF_ROLES,
    USER_ROLES, WEEKDAYS,
};
use sync::{SyncResult, SyncSettings};
use tauri::{Manager, State};

/// Public key for license verification — embedded at build time so school PCs
/// do not need a public.key file next to the installer.
fn public_key() -> Result<[u8; 32], String> {
    // Path is relative to this source file: src-tauri/src/lib.rs → src-tauri/public.key
    const KEY: &[u8] = include_bytes!("../public.key");
    KEY.try_into()
        .map_err(|_| "Embedded public.key must be exactly 32 bytes. Rebuild after running scripts/setup-keys.ps1.".to_string())
}

struct AppState {
    db: SchoolDb,
    current_user: Option<AppUser>,
    failed_logins: HashMap<String, (u32, Option<Instant>)>,
}

fn current_user(state: &State<'_, Mutex<AppState>>) -> Result<AppUser, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .current_user
        .clone()
        .ok_or_else(|| "Please log in.".to_string())
}

fn require_headteacher(user: &AppUser) -> Result<(), String> {
    if user.role == "headteacher" {
        Ok(())
    } else {
        Err("Only the headteacher can do this.".into())
    }
}

fn require_fees(user: &AppUser) -> Result<(), String> {
    if user.role == "headteacher" || user.role == "accountant" {
        Ok(())
    } else {
        Err("You do not have access to fees.".into())
    }
}

fn require_students(user: &AppUser) -> Result<(), String> {
    if user.role == "accountant" {
        Err("You do not have access to student records.".into())
    } else {
        Ok(())
    }
}

fn require_academics(user: &AppUser) -> Result<(), String> {
    if user.role == "accountant" {
        Err("You do not have access to academics.".into())
    } else {
        Ok(())
    }
}

fn require_class(user: &AppUser, class_level: &str) -> Result<(), String> {
    if user.role == "teacher" {
        match user.class_level.as_deref() {
            Some(c) if c == class_level => Ok(()),
            _ => Err("You can only work with your assigned class.".into()),
        }
    } else {
        Ok(())
    }
}

#[tauri::command(rename_all = "snake_case")]
fn get_license_status(state: State<'_, Mutex<AppState>>) -> Result<Option<LicenseStatus>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .license_status()
        .map_err(|e| e.to_string())
}

fn extract_license_code(raw: &str) -> Result<String, String> {
    for line in raw.lines() {
        let t = line.trim();
        if t.starts_with("LM1.") {
            return Ok(t.to_string());
        }
    }
    let t = raw.trim();
    if t.starts_with("LM1.") {
        Ok(t.to_string())
    } else {
        Err("Paste a subscription code that starts with LM1.".into())
    }
}

fn extract_recovery_code(raw: &str) -> Result<String, String> {
    for line in raw.lines() {
        let t = line.trim();
        if t.starts_with("LMR1.") {
            return Ok(t.to_string());
        }
    }
    let t = raw.trim();
    if t.starts_with("LMR1.") {
        Ok(t.to_string())
    } else {
        Err("Paste a recovery code that starts with LMR1.".into())
    }
}

#[tauri::command(rename_all = "snake_case")]
fn activate_license(code: String, state: State<'_, Mutex<AppState>>) -> Result<LicenseStatus, String> {
    let code = extract_license_code(&code)?;
    let payload = verify_and_parse(&code, &public_key()?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .save_license(&code, &payload)
        .map_err(|e| e.to_string())?;
    Ok(limitless_core::license_status(&payload))
}

#[tauri::command(rename_all = "snake_case")]
fn activate_license_file(path: String, state: State<'_, Mutex<AppState>>) -> Result<LicenseStatus, String> {
    let path = path.trim();
    let text = std::fs::read_to_string(path).map_err(|e| {
        format!(
            "Could not open that license file ({e}). Check the USB is still plugged in and the path is correct, or paste the full code that starts with LM1."
        )
    })?;
    activate_license(text, state)
}

#[tauri::command(rename_all = "snake_case")]
fn get_license_code(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .license_code()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "No license on this computer yet.".into())
}

#[tauri::command(rename_all = "snake_case")]
fn export_license_file(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .export_license_file()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn list_students(
    class_level: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<Student>, String> {
    let user = current_user(&state)?;
    require_students(&user)?;
    let mut students = state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_students()
        .map_err(|e| e.to_string())?;
    if user.role == "teacher" {
        if let Some(class) = &user.class_level {
            students.retain(|s| s.class_level == *class);
        }
    }
    if let Some(class) = class_level {
        students.retain(|s| s.class_level == class);
    }
    Ok(students)
}

#[tauri::command(rename_all = "snake_case")]
fn add_student(
    admission_number: String,
    first_name: String,
    last_name: String,
    gender: String,
    date_of_birth: Option<String>,
    class_level: String,
    guardian_name: Option<String>,
    guardian_phone: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<Student, String> {
    let user = current_user(&state)?;
    require_students(&user)?;
    let class_level = if user.role == "teacher" {
        user.class_level.clone().unwrap_or(class_level)
    } else {
        class_level
    };
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .add_student(
            &admission_number,
            &first_name,
            &last_name,
            &gender,
            date_of_birth.as_deref(),
            &class_level,
            guardian_name.as_deref(),
            guardian_phone.as_deref(),
        )
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn update_student(
    id: String,
    admission_number: String,
    first_name: String,
    last_name: String,
    gender: String,
    date_of_birth: Option<String>,
    class_level: String,
    guardian_name: Option<String>,
    guardian_phone: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<Student, String> {
    let user = current_user(&state)?;
    if user.role == "accountant" {
        return Err("You do not have access to student records.".into());
    }
    require_class(&user, &class_level)?;
    let student_uuid = uuid::Uuid::parse_str(&id).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .update_student(
            student_uuid,
            &admission_number,
            &first_name,
            &last_name,
            &gender,
            date_of_birth.as_deref(),
            &class_level,
            guardian_name.as_deref(),
            guardian_phone.as_deref(),
        )
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_class_levels() -> Vec<&'static str> {
    CLASS_LEVELS.to_vec()
}

#[tauri::command(rename_all = "snake_case")]
fn list_fee_items(
    academic_year: Option<String>,
    term: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<FeeItem>, String> {
    require_fees(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_fee_items(academic_year.as_deref(), term.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn add_fee_item(
    name: String,
    amount_ghs: f64,
    academic_year: String,
    term: String,
    class_level: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<FeeItem, String> {
    require_fees(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .add_fee_item(
            &name,
            amount_ghs,
            &academic_year,
            &term,
            class_level.as_deref(),
        )
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn delete_fee_item(id: String, state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    require_fees(&current_user(&state)?)?;
    let fee_uuid = uuid::Uuid::parse_str(&id).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .delete_fee_item(fee_uuid)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn record_fee_payment(
    student_id: String,
    fee_item_id: String,
    amount_ghs: f64,
    method: String,
    reference: Option<String>,
    notes: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<FeePayment, String> {
    let student_uuid = uuid::Uuid::parse_str(&student_id).map_err(|e| e.to_string())?;
    let fee_uuid = uuid::Uuid::parse_str(&fee_item_id).map_err(|e| e.to_string())?;
    let method = parse_fee_method(&method)?;
    require_fees(&current_user(&state)?)?;

    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .record_fee_payment(
            student_uuid,
            fee_uuid,
            amount_ghs,
            method,
            reference.as_deref(),
            notes.as_deref(),
        )
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn list_fee_payments(state: State<'_, Mutex<AppState>>) -> Result<Vec<FeePaymentDetail>, String> {
    require_fees(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_fee_payments()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn fee_balances(
    academic_year: String,
    term: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<StudentFeeBalance>, String> {
    require_fees(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .fee_balances(&academic_year, &term)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_school_academic_year(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    let _ = current_user(&state)?;
    Ok(state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .default_academic_year())
}

fn parse_fee_method(s: &str) -> Result<PaymentMethod, String> {
    match s {
        "mtn_momo" => Ok(PaymentMethod::MtnMomo),
        "vodafone_cash" => Ok(PaymentMethod::VodafoneCash),
        "airteltigo_money" => Ok(PaymentMethod::AirteltigoMoney),
        "bank_transfer" => Ok(PaymentMethod::BankTransfer),
        "cash" => Ok(PaymentMethod::Cash),
        "other" => Ok(PaymentMethod::Other),
        _ => Err(format!("unknown method: {s}")),
    }
}

#[tauri::command(rename_all = "snake_case")]
fn list_subjects(
    class_level: String,
    academic_year: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<Subject>, String> {
    let user = current_user(&state)?;
    require_academics(&user)?;
    require_class(&user, &class_level)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_subjects(&class_level, &academic_year)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn add_subject(
    name: String,
    class_level: String,
    academic_year: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Subject, String> {
    require_academics(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .add_subject(&name, &class_level, &academic_year)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn seed_default_subjects(
    class_level: String,
    academic_year: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<Subject>, String> {
    require_academics(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .seed_default_subjects(&class_level, &academic_year)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn save_mark(
    student_id: String,
    subject_id: String,
    academic_year: String,
    term: String,
    class_score: f64,
    exam_score: f64,
    state: State<'_, Mutex<AppState>>,
) -> Result<Mark, String> {
    let user = current_user(&state)?;
    require_academics(&user)?;
    let student_uuid = uuid::Uuid::parse_str(&student_id).map_err(|e| e.to_string())?;
    let subject_uuid = uuid::Uuid::parse_str(&subject_id).map_err(|e| e.to_string())?;
    let class = state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_students()
        .ok()
        .and_then(|ss| ss.into_iter().find(|s| s.id == student_uuid).map(|s| s.class_level));
    if let Some(class) = class {
        require_class(&user, &class)?;
    }
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .save_mark(
            student_uuid,
            subject_uuid,
            &academic_year,
            &term,
            class_score,
            exam_score,
        )
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn marks_for_class(
    class_level: String,
    academic_year: String,
    term: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<MarkRow>, String> {
    let user = current_user(&state)?;
    require_academics(&user)?;
    require_class(&user, &class_level)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .marks_for_class(&class_level, &academic_year, &term)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn student_term_report(
    student_id: String,
    academic_year: String,
    term: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<TermReport, String> {
    require_academics(&current_user(&state)?)?;
    let student_uuid = uuid::Uuid::parse_str(&student_id).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .student_term_report(student_uuid, &academic_year, &term)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn class_term_reports(
    class_level: String,
    academic_year: String,
    term: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<TermReport>, String> {
    let user = current_user(&state)?;
    require_academics(&user)?;
    require_class(&user, &class_level)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .class_term_reports(&class_level, &academic_year, &term)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn list_staff(state: State<'_, Mutex<AppState>>) -> Result<Vec<StaffMember>, String> {
    require_academics(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_staff()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn add_staff(
    staff_number: String,
    first_name: String,
    last_name: String,
    gender: String,
    phone: Option<String>,
    role: String,
    class_level: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<StaffMember, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .add_staff(
            &staff_number,
            &first_name,
            &last_name,
            &gender,
            phone.as_deref(),
            &role,
            class_level.as_deref(),
        )
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_staff_roles() -> Vec<&'static str> {
    STAFF_ROLES.to_vec()
}

#[tauri::command(rename_all = "snake_case")]
fn get_weekdays() -> Vec<&'static str> {
    WEEKDAYS.to_vec()
}

#[tauri::command(rename_all = "snake_case")]
fn get_periods(state: State<'_, Mutex<AppState>>) -> Result<Vec<PeriodInfo>, String> {
    let guard = state.lock().map_err(|_| "lock error".to_string())?;
    if let Some(raw) = guard.db.get_setting("school_periods").map_err(|e| e.to_string())? {
        if let Ok(periods) = serde_json::from_str::<Vec<PeriodInfo>>(&raw) {
            if !periods.is_empty() {
                return Ok(periods);
            }
        }
    }
    Ok(school_periods())
}

#[tauri::command(rename_all = "snake_case")]
fn save_periods(periods: Vec<PeriodInfo>, state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    require_headteacher(&current_user(&state)?)?;
    if periods.is_empty() {
        return Err("Keep at least one period.".into());
    }
    for p in &periods {
        if p.label.trim().is_empty() || p.start.trim().is_empty() || p.end.trim().is_empty() {
            return Err("Each period needs a label, start time, and end time.".into());
        }
    }
    let json = serde_json::to_string(&periods).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .set_setting("school_periods", &json)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_school_logo(state: State<'_, Mutex<AppState>>) -> Result<Option<String>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .get_setting("school_logo")
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn save_school_logo(logo_data_url: String, state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    require_headteacher(&current_user(&state)?)?;
    let trimmed = logo_data_url.trim();
    if trimmed.is_empty() {
        state
            .lock()
            .map_err(|_| "lock error".to_string())?
            .db
            .set_setting("school_logo", "")
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    if !trimmed.starts_with("data:image/") {
        return Err("Upload a PNG or JPEG logo image.".into());
    }
    if trimmed.len() > 350_000 {
        return Err("Logo is too large. Use a smaller image (about 200 KB or less).".into());
    }
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .set_setting("school_logo", trimmed)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn list_timetable(
    class_level: String,
    academic_year: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<TimetableSlot>, String> {
    let user = current_user(&state)?;
    require_academics(&user)?;
    require_class(&user, &class_level)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_timetable(&class_level, &academic_year)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn save_timetable_slot(
    class_level: String,
    academic_year: String,
    day_of_week: i32,
    period: i32,
    subject_name: String,
    staff_id: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<TimetableSlot, String> {
    let user = current_user(&state)?;
    require_academics(&user)?;
    require_class(&user, &class_level)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .save_timetable_slot(
            &class_level,
            &academic_year,
            day_of_week,
            period,
            &subject_name,
            staff_id.as_deref(),
        )
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn clear_timetable_slot(
    class_level: String,
    academic_year: String,
    day_of_week: i32,
    period: i32,
    state: State<'_, Mutex<AppState>>,
) -> Result<(), String> {
    let user = current_user(&state)?;
    require_academics(&user)?;
    require_class(&user, &class_level)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .clear_timetable_slot(&class_level, &academic_year, day_of_week, period)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn save_attendance(
    student_id: String,
    class_level: String,
    attendance_date: String,
    status: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<AttendanceRecord, String> {
    let user = current_user(&state)?;
    require_academics(&user)?;
    require_class(&user, &class_level)?;
    let student_uuid = uuid::Uuid::parse_str(&student_id).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .save_attendance(student_uuid, &class_level, &attendance_date, &status)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn week_attendance(
    class_level: String,
    week_start: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<AttendanceRow>, String> {
    let user = current_user(&state)?;
    require_academics(&user)?;
    require_class(&user, &class_level)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .week_attendance(&class_level, &week_start)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_attendance_statuses() -> Vec<&'static str> {
    ATTENDANCE_STATUSES.to_vec()
}

#[tauri::command(rename_all = "snake_case")]
fn class_register(
    class_level: String,
    academic_year: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<ClassRegister, String> {
    let user = current_user(&state)?;
    require_academics(&user)?;
    require_class(&user, &class_level)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .class_register(&class_level, &academic_year)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn update_staff(
    id: String,
    staff_number: String,
    first_name: String,
    last_name: String,
    gender: String,
    phone: Option<String>,
    role: String,
    class_level: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<StaffMember, String> {
    require_headteacher(&current_user(&state)?)?;
    let staff_uuid = uuid::Uuid::parse_str(&id).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .update_staff(
            staff_uuid,
            &staff_number,
            &first_name,
            &last_name,
            &gender,
            phone.as_deref(),
            &role,
            class_level.as_deref(),
        )
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn has_users(state: State<'_, Mutex<AppState>>) -> Result<bool, String> {
    Ok(state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .user_count()
        .map_err(|e| e.to_string())?
        > 0)
}

#[tauri::command(rename_all = "snake_case")]
fn setup_headteacher(
    username: String,
    pin: String,
    display_name: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<AppUser, String> {
    let mut guard = state.lock().map_err(|_| "lock error".to_string())?;
    if guard.db.user_count().map_err(|e| e.to_string())? > 0 {
        return Err("A headteacher account already exists. Please log in.".into());
    }
    let user = guard
        .db
        .create_user(&username, &pin, &display_name, "headteacher", None)
        .map_err(|e| e.to_string())?;
    guard.current_user = Some(user.clone());
    Ok(user)
}

#[tauri::command(rename_all = "snake_case")]
fn login(username: String, pin: String, state: State<'_, Mutex<AppState>>) -> Result<AppUser, String> {
    let key = username.trim().to_lowercase();
    let mut guard = state.lock().map_err(|_| "lock error".to_string())?;
    if let Some((fails, Some(until))) = guard.failed_logins.get(&key).cloned() {
        if fails >= 5 && Instant::now() < until {
            let secs = until.saturating_duration_since(Instant::now()).as_secs().max(1);
            return Err(format!("Too many attempts. Try again in {secs}s."));
        }
    }
    match guard.db.login(&username, &pin) {
        Ok(user) => {
            guard.failed_logins.remove(&key);
            guard.current_user = Some(user.clone());
            Ok(user)
        }
        Err(e) => {
            let entry = guard.failed_logins.entry(key).or_insert((0, None));
            entry.0 += 1;
            if entry.0 >= 5 {
                entry.1 = Some(Instant::now() + Duration::from_secs(120));
                entry.0 = 0;
                Err("Too many attempts. Try again in 120s.".into())
            } else {
                Err(e.to_string())
            }
        }
    }
}

#[tauri::command(rename_all = "snake_case")]
fn logout(state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    state.lock().map_err(|_| "lock error".to_string())?.current_user = None;
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
fn current_session(state: State<'_, Mutex<AppState>>) -> Result<Option<AppUser>, String> {
    Ok(state.lock().map_err(|_| "lock error".to_string())?.current_user.clone())
}

#[tauri::command(rename_all = "snake_case")]
fn list_users(state: State<'_, Mutex<AppState>>) -> Result<Vec<AppUser>, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_users()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn add_user(
    username: String,
    pin: String,
    display_name: String,
    role: String,
    class_level: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<AppUser, String> {
    require_headteacher(&current_user(&state)?)?;
    if role == "teacher" && class_level.as_deref().unwrap_or("").is_empty() {
        return Err("Assign a class to the teacher.".into());
    }
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .create_user(&username, &pin, &display_name, &role, class_level.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn change_pin(
    old_pin: String,
    new_pin: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<(), String> {
    let user = current_user(&state)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .change_pin(user.id, &old_pin, &new_pin)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn reset_user_pin(
    user_id: String,
    new_pin: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<(), String> {
    let actor = current_user(&state)?;
    require_headteacher(&actor)?;
    let user_id = uuid::Uuid::parse_str(&user_id).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .reset_user_pin(user_id, actor.id, &new_pin)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_user_roles() -> Vec<&'static str> {
    USER_ROLES.to_vec()
}

#[tauri::command(rename_all = "snake_case")]
fn next_class(class_level: String) -> Option<String> {
    limitless_core::next_class_level(&class_level).map(|s| s.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn promote_class(
    from_class: String,
    academic_year: String,
    student_ids: Vec<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<PromotionRecord>, String> {
    require_headteacher(&current_user(&state)?)?;
    let ids: Result<Vec<_>, _> = student_ids.iter().map(|id| uuid::Uuid::parse_str(id)).collect();
    let ids = ids.map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .promote_class(&from_class, &academic_year, &ids)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn list_promotions(
    academic_year: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<PromotionRecord>, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_promotions(&academic_year)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn transfer_student(
    student_id: String,
    to_class: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<(), String> {
    require_headteacher(&current_user(&state)?)?;
    let id = uuid::Uuid::parse_str(&student_id).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .transfer_student(id, &to_class)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_sms_settings(state: State<'_, Mutex<AppState>>) -> Result<SmsSettings, String> {
    require_fees(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .sms_settings()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn save_sms_settings(
    provider: String,
    api_key: String,
    sender_id: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<(), String> {
    require_fees(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .save_sms_settings(&SmsSettings {
            provider,
            api_key,
            sender_id,
        })
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn fee_reminder_drafts(
    academic_year: String,
    term: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<SmsDraft>, String> {
    require_fees(&current_user(&state)?)?;
    let school = state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .get_license()
        .map_err(|e| e.to_string())?
        .map(|p| p.school_name)
        .unwrap_or_else(|| "the school".into());
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .fee_reminder_drafts(&academic_year, &term, &school)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn send_fee_reminders(
    academic_year: String,
    term: String,
    student_ids: Vec<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<SmsSendResult, String> {
    require_fees(&current_user(&state)?)?;
    let ids: Result<Vec<_>, _> = student_ids.iter().map(|id| uuid::Uuid::parse_str(id)).collect();
    let ids = ids.map_err(|e| e.to_string())?;
    let school = state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .get_license()
        .map_err(|e| e.to_string())?
        .map(|p| p.school_name)
        .unwrap_or_else(|| "the school".into());
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .send_fee_reminders(&academic_year, &term, &school, &ids)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn delete_user(id: String, state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    let actor = current_user(&state)?;
    require_headteacher(&actor)?;
    let user_id = uuid::Uuid::parse_str(&id).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .delete_user(user_id, actor.id)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn recover_headteacher(
    recovery_code: String,
    username: String,
    pin: String,
    display_name: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<AppUser, String> {
    let code = extract_recovery_code(&recovery_code)?;
    let payload = verify_recovery_code(&code, &public_key()?).map_err(|e| e.to_string())?;
    if payload.purpose != "headteacher_recovery" {
        return Err("This recovery code is not for headteacher access.".into());
    }
    if (Utc::now() - payload.issued_at).num_days() > 7 {
        return Err("This recovery code is too old. Ask Limitless for a fresh one.".into());
    }

    let mut guard = state.lock().map_err(|_| "lock error".to_string())?;
    let user = guard
        .db
        .recover_headteacher_access(&payload, &username, &pin, &display_name)
        .map_err(|e| e.to_string())?;
    guard.current_user = Some(user.clone());
    guard.failed_logins.clear();
    Ok(user)
}

#[tauri::command(rename_all = "snake_case")]
fn create_school_backup(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .create_backup()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn restore_school_backup(path: String, state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .restore_backup(&path)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn list_school_backups(state: State<'_, Mutex<AppState>>) -> Result<Vec<String>, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_backups()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_sync_settings(state: State<'_, Mutex<AppState>>) -> Result<SyncSettings, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .sync_settings()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn save_sync_settings(
    enabled: bool,
    url: String,
    token: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<SyncSettings, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .save_sync_settings(enabled, &url, &token)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn test_sync_connection(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .test_sync_connection()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn run_online_sync(state: State<'_, Mutex<AppState>>) -> Result<SyncResult, String> {
    require_headteacher(&current_user(&state)?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .run_online_sync()
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data dir");
            let db = SchoolDb::open(&data_dir).expect("failed to open school database");
            db.migrate_fees().expect("failed to migrate fees tables");
            db.migrate_academics().expect("failed to migrate academics tables");
            db.migrate_staff().expect("failed to migrate staff tables");
            db.migrate_users().expect("failed to migrate users tables");
            db.migrate_sync().expect("failed to migrate sync columns");
            app.manage(Mutex::new(AppState {
                db,
                current_user: None,
                failed_logins: HashMap::new(),
            }));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_license_status,
            activate_license,
            activate_license_file,
            get_license_code,
            export_license_file,
            list_students,
            add_student,
            get_class_levels,
            list_fee_items,
            add_fee_item,
            delete_fee_item,
            record_fee_payment,
            list_fee_payments,
            fee_balances,
            get_school_academic_year,
            list_subjects,
            add_subject,
            seed_default_subjects,
            save_mark,
            marks_for_class,
            student_term_report,
            class_term_reports,
            list_staff,
            add_staff,
            get_staff_roles,
            get_weekdays,
            get_periods,
            save_periods,
            get_school_logo,
            save_school_logo,
            list_timetable,
            save_timetable_slot,
            clear_timetable_slot,
            save_attendance,
            week_attendance,
            get_attendance_statuses,
            class_register,
            update_student,
            update_staff,
            has_users,
            setup_headteacher,
            login,
            logout,
            current_session,
            list_users,
            add_user,
            delete_user,
            change_pin,
            reset_user_pin,
            recover_headteacher,
            get_user_roles,
            next_class,
            promote_class,
            list_promotions,
            transfer_student,
            get_sms_settings,
            save_sms_settings,
            fee_reminder_drafts,
            send_fee_reminders,
            create_school_backup,
            restore_school_backup,
            list_school_backups,
            get_sync_settings,
            save_sync_settings,
            test_sync_connection,
            run_online_sync,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
