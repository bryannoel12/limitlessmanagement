mod db;

use std::sync::Mutex;

use db::AdminDb;
use limitless_core::{
    current_academic_year, IssuedLicense, PaymentMethod, PaymentRecord, SchoolRecord, SubscriptionPlan,
};
use tauri::{Manager, State};
use uuid::Uuid;

struct AppState {
    db: AdminDb,
}

#[derive(serde::Serialize)]
struct SchoolWithStatus {
    school: SchoolRecord,
    active_license: Option<IssuedLicense>,
}

#[tauri::command]
fn get_dashboard(state: State<'_, Mutex<AppState>>) -> Result<db::DashboardStats, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .dashboard_stats()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_schools(state: State<'_, Mutex<AppState>>) -> Result<Vec<SchoolRecord>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_schools()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn create_school(
    name: String,
    contact_name: String,
    phone: String,
    email: Option<String>,
    location: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<SchoolRecord, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .create_school(&name, &contact_name, &phone, email.as_deref(), location.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn record_payment(
    school_id: String,
    plan: String,
    academic_year: String,
    amount_ghs: f64,
    method: String,
    reference: Option<String>,
    notes: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<PaymentWithLicense, String> {
    let school_uuid = Uuid::parse_str(&school_id).map_err(|e| e.to_string())?;
    let plan = parse_plan(&plan)?;
    let method = parse_method(&method)?;

    let (payment, license) = state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .record_payment(
            school_uuid,
            plan,
            &academic_year,
            amount_ghs,
            method,
            reference.as_deref(),
            notes.as_deref(),
        )
        .map_err(|e| e.to_string())?;

    Ok(PaymentWithLicense { payment, license })
}

#[derive(serde::Serialize)]
struct PaymentWithLicense {
    payment: PaymentRecord,
    license: IssuedLicense,
}

#[tauri::command]
fn list_payments(state: State<'_, Mutex<AppState>>) -> Result<Vec<PaymentRecord>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_payments()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_licenses(state: State<'_, Mutex<AppState>>) -> Result<Vec<IssuedLicense>, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_licenses()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn export_public_key(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .export_public_key()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_default_academic_year() -> String {
    current_academic_year()
}

fn parse_plan(s: &str) -> Result<SubscriptionPlan, String> {
    match s {
        "term1" => Ok(SubscriptionPlan::Term1),
        "term2" => Ok(SubscriptionPlan::Term2),
        "term3" => Ok(SubscriptionPlan::Term3),
        "yearly" => Ok(SubscriptionPlan::Yearly),
        _ => Err(format!("unknown plan: {s}")),
    }
}

fn parse_method(s: &str) -> Result<PaymentMethod, String> {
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data dir");
            let db = AdminDb::open(&data_dir).expect("failed to open admin database");
            app.manage(Mutex::new(AppState { db }));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_dashboard,
            list_schools,
            create_school,
            record_payment,
            list_payments,
            list_licenses,
            export_public_key,
            get_default_academic_year,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
