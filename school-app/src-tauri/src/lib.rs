mod academics;
mod db;
mod fees;

use std::sync::Mutex;

use db::{verify_and_parse, SchoolDb};
use limitless_core::{
    FeeItem, FeePayment, FeePaymentDetail, LicenseStatus, Mark, MarkRow, PaymentMethod, Student,
    StudentFeeBalance, Subject, TermReport, CLASS_LEVELS,
};use tauri::{Manager, State};

/// Public key for license verification (32 raw bytes in `public.key`).
/// Generate keys with `scripts/setup-keys.ps1` or copy from admin app data folder.
fn public_key() -> Result<[u8; 32], String> {
    let path = std::path::Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/public.key"));
    if !path.exists() {
        return Err(
            "Missing public.key. Run scripts/setup-keys.ps1 from the project root.".into(),
        );
    }
    let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
    bytes
        .try_into()
        .map_err(|_| "public.key must be exactly 32 bytes".to_string())
}

struct AppState {
    db: SchoolDb,
}

#[tauri::command]
fn get_license_status(state: State<'_, Mutex<AppState>>) -> Result<Option<LicenseStatus>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .license_status()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn activate_license(code: String, state: State<'_, Mutex<AppState>>) -> Result<LicenseStatus, String> {
    let payload = verify_and_parse(code.trim(), &public_key()?)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .save_license(&code, &payload)
        .map_err(|e| e.to_string())?;
    Ok(limitless_core::license_status(&payload))
}

#[tauri::command]
fn list_students(state: State<'_, Mutex<AppState>>) -> Result<Vec<Student>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_students()
        .map_err(|e| e.to_string())
}

#[tauri::command]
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

#[tauri::command]
fn get_class_levels() -> Vec<&'static str> {
    CLASS_LEVELS.to_vec()
}

#[tauri::command]
fn list_fee_items(
    academic_year: Option<String>,
    term: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<FeeItem>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_fee_items(academic_year.as_deref(), term.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn add_fee_item(
    name: String,
    amount_ghs: f64,
    academic_year: String,
    term: String,
    class_level: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<FeeItem, String> {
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

#[tauri::command]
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

#[tauri::command]
fn list_fee_payments(state: State<'_, Mutex<AppState>>) -> Result<Vec<FeePaymentDetail>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_fee_payments()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn fee_balances(
    academic_year: String,
    term: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<StudentFeeBalance>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .fee_balances(&academic_year, &term)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_school_academic_year(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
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

#[tauri::command]
fn list_subjects(
    class_level: String,
    academic_year: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<Subject>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_subjects(&class_level, &academic_year)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn add_subject(
    name: String,
    class_level: String,
    academic_year: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Subject, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .add_subject(&name, &class_level, &academic_year)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn seed_default_subjects(
    class_level: String,
    academic_year: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<Subject>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .seed_default_subjects(&class_level, &academic_year)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn save_mark(
    student_id: String,
    subject_id: String,
    academic_year: String,
    term: String,
    class_score: f64,
    exam_score: f64,
    state: State<'_, Mutex<AppState>>,
) -> Result<Mark, String> {
    let student_uuid = uuid::Uuid::parse_str(&student_id).map_err(|e| e.to_string())?;
    let subject_uuid = uuid::Uuid::parse_str(&subject_id).map_err(|e| e.to_string())?;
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

#[tauri::command]
fn marks_for_class(
    class_level: String,
    academic_year: String,
    term: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<MarkRow>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .marks_for_class(&class_level, &academic_year, &term)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn student_term_report(
    student_id: String,
    academic_year: String,
    term: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<TermReport, String> {
    let student_uuid = uuid::Uuid::parse_str(&student_id).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .student_term_report(student_uuid, &academic_year, &term)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn class_term_reports(
    class_level: String,
    academic_year: String,
    term: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<Vec<TermReport>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .class_term_reports(&class_level, &academic_year, &term)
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
            app.manage(Mutex::new(AppState { db }));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_license_status,
            activate_license,
            list_students,
            add_student,
            get_class_levels,
            list_fee_items,
            add_fee_item,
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
