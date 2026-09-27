mod db;

use std::sync::Mutex;
use std::time::{Duration, Instant};

use db::AdminDb;
use limitless_core::{
    current_academic_year, IssuedLicense, PaymentMethod, PaymentRecord, SchoolRecord, SubscriptionPlan,
};
use tauri::{Manager, State};
use uuid::Uuid;

struct AppState {
    db: AdminDb,
    unlocked: bool,
    fails: u32,
    locked_until: Option<Instant>,
}

fn require_unlocked(state: &State<'_, Mutex<AppState>>) -> Result<(), String> {
    if state.lock().map_err(|_| "lock error".to_string())?.unlocked {
        Ok(())
    } else {
        Err("Unlock Limitless Admin first.".into())
    }
}

#[tauri::command(rename_all = "snake_case")]
fn has_admin_pin(state: State<'_, Mutex<AppState>>) -> Result<bool, String> {
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .has_admin_pin()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn setup_admin_pin(pin: String, state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    let mut guard = state.lock().map_err(|_| "lock error".to_string())?;
    guard.db.setup_admin_pin(&pin).map_err(|e| e.to_string())?;
    guard.unlocked = true;
    guard.fails = 0;
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
fn unlock_admin(pin: String, state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    let mut guard = state.lock().map_err(|_| "lock error".to_string())?;
    if let Some(until) = guard.locked_until {
        if Instant::now() < until {
            let secs = until.saturating_duration_since(Instant::now()).as_secs().max(1);
            return Err(format!("Too many attempts. Try again in {secs}s."));
        }
        guard.locked_until = None;
        guard.fails = 0;
    }
    if !guard.db.verify_admin_pin(&pin).map_err(|e| e.to_string())? {
        guard.fails += 1;
        if guard.fails >= 5 {
            guard.locked_until = Some(Instant::now() + Duration::from_secs(120));
            guard.fails = 0;
            return Err("Too many attempts. Try again in 120s.".into());
        }
        return Err("Wrong PIN.".into());
    }
    guard.unlocked = true;
    guard.fails = 0;
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
fn lock_admin(state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    state.lock().map_err(|_| "lock error".to_string())?.unlocked = false;
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
fn change_admin_pin(
    old_pin: String,
    new_pin: String,
    state: State<'_, Mutex<AppState>>,
) -> Result<(), String> {
    require_unlocked(&state)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .change_admin_pin(&old_pin, &new_pin)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn create_admin_backup(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    require_unlocked(&state)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .create_backup()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn restore_admin_backup(path: String, state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    require_unlocked(&state)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .restore_backup(&path)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_dashboard(state: State<'_, Mutex<AppState>>) -> Result<db::DashboardStats, String> {
    require_unlocked(&state)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .dashboard_stats()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn list_schools(state: State<'_, Mutex<AppState>>) -> Result<Vec<SchoolRecord>, String> {
    require_unlocked(&state)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_schools()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn create_school(
    name: String,
    contact_name: String,
    phone: String,
    email: Option<String>,
    location: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<SchoolRecord, String> {
    require_unlocked(&state)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .create_school(&name, &contact_name, &phone, email.as_deref(), location.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn save_school_sync(
    school_id: String,
    sync_url: Option<String>,
    sync_token: Option<String>,
    state: State<'_, Mutex<AppState>>,
) -> Result<SchoolRecord, String> {
    require_unlocked(&state)?;
    let id = Uuid::parse_str(&school_id).map_err(|_| "invalid school id".to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .save_school_sync(id, sync_url.as_deref(), sync_token.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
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
    require_unlocked(&state)?;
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

#[tauri::command(rename_all = "snake_case")]
fn list_payments(state: State<'_, Mutex<AppState>>) -> Result<Vec<PaymentRecord>, String> {
    require_unlocked(&state)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_payments()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn list_licenses(state: State<'_, Mutex<AppState>>) -> Result<Vec<IssuedLicense>, String> {
    require_unlocked(&state)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .list_licenses()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn generate_recovery_code(school_id: String, state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    require_unlocked(&state)?;
    let school_id = Uuid::parse_str(&school_id).map_err(|e| e.to_string())?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .generate_recovery_code(school_id)
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn export_public_key(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    require_unlocked(&state)?;
    state
        .lock()
        .map_err(|_| "lock error".to_string())?
        .db
        .export_public_key()
        .map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "snake_case")]
fn get_default_academic_year(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    require_unlocked(&state)?;
    let _ = state;
    Ok(current_academic_year())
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
            app.manage(Mutex::new(AppState {
                db,
                unlocked: false,
                fails: 0,
                locked_until: None,
            }));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            has_admin_pin,
            setup_admin_pin,
            unlock_admin,
            lock_admin,
            change_admin_pin,
            create_admin_backup,
            restore_admin_backup,
            get_dashboard,
            list_schools,
            create_school,
            save_school_sync,
            record_payment,
            list_payments,
            list_licenses,
            generate_recovery_code,
            export_public_key,
            get_default_academic_year,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
