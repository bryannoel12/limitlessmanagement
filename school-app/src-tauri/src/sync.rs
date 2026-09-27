use chrono::Utc;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::db::{DbError, SchoolDb};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncSettings {
    pub enabled: bool,
    pub url: String,
    pub token: String,
    pub last_synced_at: Option<String>,
    pub last_error: Option<String>,
    pub last_summary: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SyncResult {
    pub students_pushed: u32,
    pub students_pulled: u32,
    pub fee_items_pushed: u32,
    pub fee_items_pulled: u32,
    pub fee_payments_pushed: u32,
    pub fee_payments_pulled: u32,
    pub synced_at: String,
}

impl SchoolDb {
    pub fn migrate_sync(&self) -> Result<(), DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY NOT NULL,
                value TEXT NOT NULL
            );
            ",
        )?;
        let _ = conn.execute(
            "ALTER TABLE students ADD COLUMN updated_at TEXT",
            [],
        );
        let _ = conn.execute(
            "ALTER TABLE fee_items ADD COLUMN updated_at TEXT",
            [],
        );
        let _ = conn.execute(
            "ALTER TABLE fee_payments ADD COLUMN updated_at TEXT",
            [],
        );
        conn.execute_batch(
            "
            UPDATE students SET updated_at = enrolled_at WHERE updated_at IS NULL OR updated_at = '';
            UPDATE fee_items SET updated_at = created_at WHERE updated_at IS NULL OR updated_at = '';
            UPDATE fee_payments SET updated_at = paid_at WHERE updated_at IS NULL OR updated_at = '';
            ",
        )?;
        Ok(())
    }

    pub fn sync_settings(&self) -> Result<SyncSettings, DbError> {
        Ok(SyncSettings {
            enabled: self.get_setting("sync_enabled")?.as_deref() == Some("1"),
            url: self.get_setting("sync_url")?.unwrap_or_default(),
            token: self.get_setting("sync_token")?.unwrap_or_default(),
            last_synced_at: self.get_setting("sync_last_at")?,
            last_error: self.get_setting("sync_last_error")?,
            last_summary: self.get_setting("sync_last_summary")?,
        })
    }

    pub fn save_sync_settings(
        &self,
        enabled: bool,
        url: &str,
        token: &str,
    ) -> Result<SyncSettings, DbError> {
        self.set_setting("sync_enabled", if enabled { "1" } else { "0" })?;
        self.set_setting("sync_url", url.trim())?;
        self.set_setting("sync_token", token.trim())?;
        self.sync_settings()
    }

    pub fn test_sync_connection(&self) -> Result<String, DbError> {
        let settings = self.sync_settings()?;
        if settings.url.trim().is_empty() || settings.token.trim().is_empty() {
            return Err(DbError::Message(
                "Enter the Sync URL and Token from Limitless first.".into(),
            ));
        }
        let client = TursoClient::new(&settings.url, &settings.token)?;
        client.ensure_schema()?;
        client.execute("SELECT 1", vec![])?;
        Ok("Connected. Online sync is ready.".into())
    }

    pub fn run_online_sync(&self) -> Result<SyncResult, DbError> {
        let settings = self.sync_settings()?;
        if !settings.enabled {
            return Err(DbError::Message(
                "Turn on Online sync in Settings before syncing.".into(),
            ));
        }
        if settings.url.trim().is_empty() || settings.token.trim().is_empty() {
            return Err(DbError::Message(
                "Enter the Sync URL and Token from Limitless first.".into(),
            ));
        }

        let client = TursoClient::new(&settings.url, &settings.token)?;
        match self.sync_with_client(&client) {
            Ok(result) => {
                let summary = format!(
                    "Students ↑{} ↓{} · Fees ↑{} ↓{} · Receipts ↑{} ↓{}",
                    result.students_pushed,
                    result.students_pulled,
                    result.fee_items_pushed,
                    result.fee_items_pulled,
                    result.fee_payments_pushed,
                    result.fee_payments_pulled
                );
                let _ = self.set_setting("sync_last_at", &result.synced_at);
                let _ = self.set_setting("sync_last_error", "");
                let _ = self.set_setting("sync_last_summary", &summary);
                Ok(result)
            }
            Err(e) => {
                let _ = self.set_setting("sync_last_error", &e.to_string());
                Err(e)
            }
        }
    }

    fn sync_with_client(&self, client: &TursoClient) -> Result<SyncResult, DbError> {
        client.ensure_schema()?;

        let mut result = SyncResult {
            students_pushed: 0,
            students_pulled: 0,
            fee_items_pushed: 0,
            fee_items_pulled: 0,
            fee_payments_pushed: 0,
            fee_payments_pulled: 0,
            synced_at: Utc::now().to_rfc3339(),
        };

        // Pull remote → merge into local (last-write-wins on updated_at).
        result.students_pulled = self.pull_students(client)?;
        result.fee_items_pulled = self.pull_fee_items(client)?;
        result.fee_payments_pulled = self.pull_fee_payments(client)?;

        // Push local → upsert remote.
        result.students_pushed = self.push_students(client)?;
        result.fee_items_pushed = self.push_fee_items(client)?;
        result.fee_payments_pushed = self.push_fee_payments(client)?;

        Ok(result)
    }

    fn pull_students(&self, client: &TursoClient) -> Result<u32, DbError> {
        let rows = client.query(
            "SELECT id, admission_number, first_name, last_name, gender, date_of_birth, class_level, guardian_name, guardian_phone, enrolled_at, status, updated_at FROM sync_students",
        )?;
        let mut count = 0u32;
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        for row in rows {
            let id = cell_str(&row, 0);
            let remote_updated = cell_str(&row, 11);
            let local_updated: Option<String> = conn
                .query_row(
                    "SELECT COALESCE(updated_at, enrolled_at) FROM students WHERE id = ?1",
                    params![id],
                    |r| r.get(0),
                )
                .ok();
            if local_updated
                .as_ref()
                .map(|u| u.as_str() >= remote_updated.as_str())
                .unwrap_or(false)
            {
                continue;
            }
            conn.execute(
                "INSERT INTO students (id, admission_number, first_name, last_name, gender, date_of_birth, class_level, guardian_name, guardian_phone, enrolled_at, status, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
                 ON CONFLICT(id) DO UPDATE SET
                   admission_number=excluded.admission_number,
                   first_name=excluded.first_name,
                   last_name=excluded.last_name,
                   gender=excluded.gender,
                   date_of_birth=excluded.date_of_birth,
                   class_level=excluded.class_level,
                   guardian_name=excluded.guardian_name,
                   guardian_phone=excluded.guardian_phone,
                   enrolled_at=excluded.enrolled_at,
                   status=excluded.status,
                   updated_at=excluded.updated_at",
                params![
                    id,
                    cell_str(&row, 1),
                    cell_str(&row, 2),
                    cell_str(&row, 3),
                    cell_str(&row, 4),
                    cell_opt(&row, 5),
                    cell_str(&row, 6),
                    cell_opt(&row, 7),
                    cell_opt(&row, 8),
                    cell_str(&row, 9),
                    cell_str(&row, 10).if_empty("enrolled"),
                    remote_updated,
                ],
            )?;
            count += 1;
        }
        Ok(count)
    }

    fn push_students(&self, client: &TursoClient) -> Result<u32, DbError> {
        let local_rows = {
            let conn = self
                .conn
                .lock()
                .map_err(|_| DbError::Message("lock poisoned".into()))?;
            let mut stmt = conn.prepare(
                "SELECT id, admission_number, first_name, last_name, gender, date_of_birth, class_level, guardian_name, guardian_phone, enrolled_at, COALESCE(status,'enrolled'), COALESCE(updated_at, enrolled_at) FROM students",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, Option<String>>(5)?,
                    row.get::<_, String>(6)?,
                    row.get::<_, Option<String>>(7)?,
                    row.get::<_, Option<String>>(8)?,
                    row.get::<_, String>(9)?,
                    row.get::<_, String>(10)?,
                    row.get::<_, String>(11)?,
                ))
            })?;
            rows.flatten().collect::<Vec<_>>()
        };
        let mut count = 0u32;
        for row in local_rows {
            client.execute(
                "INSERT INTO sync_students (id, admission_number, first_name, last_name, gender, date_of_birth, class_level, guardian_name, guardian_phone, enrolled_at, status, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
                 ON CONFLICT(id) DO UPDATE SET
                   admission_number=excluded.admission_number,
                   first_name=excluded.first_name,
                   last_name=excluded.last_name,
                   gender=excluded.gender,
                   date_of_birth=excluded.date_of_birth,
                   class_level=excluded.class_level,
                   guardian_name=excluded.guardian_name,
                   guardian_phone=excluded.guardian_phone,
                   enrolled_at=excluded.enrolled_at,
                   status=excluded.status,
                   updated_at=excluded.updated_at
                 WHERE excluded.updated_at >= sync_students.updated_at",
                vec![
                    Arg::Text(row.0),
                    Arg::Text(row.1),
                    Arg::Text(row.2),
                    Arg::Text(row.3),
                    Arg::Text(row.4),
                    Arg::OptText(row.5),
                    Arg::Text(row.6),
                    Arg::OptText(row.7),
                    Arg::OptText(row.8),
                    Arg::Text(row.9),
                    Arg::Text(row.10),
                    Arg::Text(row.11),
                ],
            )?;
            count += 1;
        }
        Ok(count)
    }

    fn pull_fee_items(&self, client: &TursoClient) -> Result<u32, DbError> {
        let rows = client.query(
            "SELECT id, name, amount_ghs, academic_year, term, class_level, created_at, updated_at FROM sync_fee_items",
        )?;
        let mut count = 0u32;
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        for row in rows {
            let id = cell_str(&row, 0);
            let remote_updated = cell_str(&row, 7);
            let local_updated: Option<String> = conn
                .query_row(
                    "SELECT COALESCE(updated_at, created_at) FROM fee_items WHERE id = ?1",
                    params![id],
                    |r| r.get(0),
                )
                .ok();
            if local_updated
                .as_ref()
                .map(|u| u.as_str() >= remote_updated.as_str())
                .unwrap_or(false)
            {
                continue;
            }
            conn.execute(
                "INSERT INTO fee_items (id, name, amount_ghs, academic_year, term, class_level, created_at, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8)
                 ON CONFLICT(id) DO UPDATE SET
                   name=excluded.name,
                   amount_ghs=excluded.amount_ghs,
                   academic_year=excluded.academic_year,
                   term=excluded.term,
                   class_level=excluded.class_level,
                   created_at=excluded.created_at,
                   updated_at=excluded.updated_at",
                params![
                    id,
                    cell_str(&row, 1),
                    cell_f64(&row, 2),
                    cell_str(&row, 3),
                    cell_str(&row, 4),
                    cell_opt(&row, 5),
                    cell_str(&row, 6),
                    remote_updated,
                ],
            )?;
            count += 1;
        }
        Ok(count)
    }

    fn push_fee_items(&self, client: &TursoClient) -> Result<u32, DbError> {
        let local_rows = {
            let conn = self
                .conn
                .lock()
                .map_err(|_| DbError::Message("lock poisoned".into()))?;
            let mut stmt = conn.prepare(
                "SELECT id, name, amount_ghs, academic_year, term, class_level, created_at, COALESCE(updated_at, created_at) FROM fee_items",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, f64>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, Option<String>>(5)?,
                    row.get::<_, String>(6)?,
                    row.get::<_, String>(7)?,
                ))
            })?;
            rows.flatten().collect::<Vec<_>>()
        };
        let mut count = 0u32;
        for row in local_rows {
            client.execute(
                "INSERT INTO sync_fee_items (id, name, amount_ghs, academic_year, term, class_level, created_at, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8)
                 ON CONFLICT(id) DO UPDATE SET
                   name=excluded.name,
                   amount_ghs=excluded.amount_ghs,
                   academic_year=excluded.academic_year,
                   term=excluded.term,
                   class_level=excluded.class_level,
                   created_at=excluded.created_at,
                   updated_at=excluded.updated_at
                 WHERE excluded.updated_at >= sync_fee_items.updated_at",
                vec![
                    Arg::Text(row.0),
                    Arg::Text(row.1),
                    Arg::Float(row.2),
                    Arg::Text(row.3),
                    Arg::Text(row.4),
                    Arg::OptText(row.5),
                    Arg::Text(row.6),
                    Arg::Text(row.7),
                ],
            )?;
            count += 1;
        }
        Ok(count)
    }

    fn pull_fee_payments(&self, client: &TursoClient) -> Result<u32, DbError> {
        let rows = client.query(
            "SELECT id, receipt_number, student_id, fee_item_id, amount_ghs, method, reference, notes, paid_at, updated_at FROM sync_fee_payments",
        )?;
        let mut count = 0u32;
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        for row in rows {
            let id = cell_str(&row, 0);
            let remote_updated = cell_str(&row, 9);
            let local_updated: Option<String> = conn
                .query_row(
                    "SELECT COALESCE(updated_at, paid_at) FROM fee_payments WHERE id = ?1",
                    params![id],
                    |r| r.get(0),
                )
                .ok();
            if local_updated
                .as_ref()
                .map(|u| u.as_str() >= remote_updated.as_str())
                .unwrap_or(false)
            {
                continue;
            }
            conn.execute(
                "INSERT INTO fee_payments (id, receipt_number, student_id, fee_item_id, amount_ghs, method, reference, notes, paid_at, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)
                 ON CONFLICT(id) DO UPDATE SET
                   receipt_number=excluded.receipt_number,
                   student_id=excluded.student_id,
                   fee_item_id=excluded.fee_item_id,
                   amount_ghs=excluded.amount_ghs,
                   method=excluded.method,
                   reference=excluded.reference,
                   notes=excluded.notes,
                   paid_at=excluded.paid_at,
                   updated_at=excluded.updated_at",
                params![
                    id,
                    cell_str(&row, 1),
                    cell_str(&row, 2),
                    cell_str(&row, 3),
                    cell_f64(&row, 4),
                    cell_str(&row, 5),
                    cell_opt(&row, 6),
                    cell_opt(&row, 7),
                    cell_str(&row, 8),
                    remote_updated,
                ],
            )?;
            count += 1;
        }
        Ok(count)
    }

    fn push_fee_payments(&self, client: &TursoClient) -> Result<u32, DbError> {
        let local_rows = {
            let conn = self
                .conn
                .lock()
                .map_err(|_| DbError::Message("lock poisoned".into()))?;
            let mut stmt = conn.prepare(
                "SELECT id, receipt_number, student_id, fee_item_id, amount_ghs, method, reference, notes, paid_at, COALESCE(updated_at, paid_at) FROM fee_payments",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, f64>(4)?,
                    row.get::<_, String>(5)?,
                    row.get::<_, Option<String>>(6)?,
                    row.get::<_, Option<String>>(7)?,
                    row.get::<_, String>(8)?,
                    row.get::<_, String>(9)?,
                ))
            })?;
            rows.flatten().collect::<Vec<_>>()
        };
        let mut count = 0u32;
        for row in local_rows {
            client.execute(
                "INSERT INTO sync_fee_payments (id, receipt_number, student_id, fee_item_id, amount_ghs, method, reference, notes, paid_at, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)
                 ON CONFLICT(id) DO UPDATE SET
                   receipt_number=excluded.receipt_number,
                   student_id=excluded.student_id,
                   fee_item_id=excluded.fee_item_id,
                   amount_ghs=excluded.amount_ghs,
                   method=excluded.method,
                   reference=excluded.reference,
                   notes=excluded.notes,
                   paid_at=excluded.paid_at,
                   updated_at=excluded.updated_at
                 WHERE excluded.updated_at >= sync_fee_payments.updated_at",
                vec![
                    Arg::Text(row.0),
                    Arg::Text(row.1),
                    Arg::Text(row.2),
                    Arg::Text(row.3),
                    Arg::Float(row.4),
                    Arg::Text(row.5),
                    Arg::OptText(row.6),
                    Arg::OptText(row.7),
                    Arg::Text(row.8),
                    Arg::Text(row.9),
                ],
            )?;
            count += 1;
        }
        Ok(count)
    }
}

trait IfEmpty {
    fn if_empty(self, fallback: &str) -> String;
}

impl IfEmpty for String {
    fn if_empty(self, fallback: &str) -> String {
        if self.trim().is_empty() {
            fallback.to_string()
        } else {
            self
        }
    }
}

enum Arg {
    Text(String),
    OptText(Option<String>),
    Float(f64),
}

impl Arg {
    fn to_json(&self) -> Value {
        match self {
            Arg::Text(s) => json!({"type": "text", "value": s}),
            Arg::OptText(None) => json!({"type": "null"}),
            Arg::OptText(Some(s)) => json!({"type": "text", "value": s}),
            Arg::Float(n) => json!({"type": "float", "value": n}),
        }
    }
}

struct TursoClient {
    pipeline_url: String,
    token: String,
    http: reqwest::blocking::Client,
}

impl TursoClient {
    fn new(url: &str, token: &str) -> Result<Self, DbError> {
        Ok(Self {
            pipeline_url: pipeline_url(url),
            token: token.trim().to_string(),
            http: reqwest::blocking::Client::builder()
                .timeout(std::time::Duration::from_secs(60))
                .build()
                .map_err(|e| DbError::Message(e.to_string()))?,
        })
    }

    fn ensure_schema(&self) -> Result<(), DbError> {
        self.execute(
            "CREATE TABLE IF NOT EXISTS sync_students (
                id TEXT PRIMARY KEY NOT NULL,
                admission_number TEXT NOT NULL,
                first_name TEXT NOT NULL,
                last_name TEXT NOT NULL,
                gender TEXT NOT NULL,
                date_of_birth TEXT,
                class_level TEXT NOT NULL,
                guardian_name TEXT,
                guardian_phone TEXT,
                enrolled_at TEXT NOT NULL,
                status TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )",
            vec![],
        )?;
        self.execute(
            "CREATE TABLE IF NOT EXISTS sync_fee_items (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                amount_ghs REAL NOT NULL,
                academic_year TEXT NOT NULL,
                term TEXT NOT NULL,
                class_level TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )",
            vec![],
        )?;
        self.execute(
            "CREATE TABLE IF NOT EXISTS sync_fee_payments (
                id TEXT PRIMARY KEY NOT NULL,
                receipt_number TEXT NOT NULL,
                student_id TEXT NOT NULL,
                fee_item_id TEXT NOT NULL,
                amount_ghs REAL NOT NULL,
                method TEXT NOT NULL,
                reference TEXT,
                notes TEXT,
                paid_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )",
            vec![],
        )?;
        Ok(())
    }

    fn execute(&self, sql: &str, args: Vec<Arg>) -> Result<(), DbError> {
        let _ = self.pipeline(sql, args, false)?;
        Ok(())
    }

    fn query(&self, sql: &str) -> Result<Vec<Vec<Value>>, DbError> {
        self.pipeline(sql, vec![], true)
    }

    fn pipeline(&self, sql: &str, args: Vec<Arg>, expect_rows: bool) -> Result<Vec<Vec<Value>>, DbError> {
        let arg_json: Vec<Value> = args.iter().map(Arg::to_json).collect();
        let body = json!({
            "requests": [{
                "type": "execute",
                "stmt": {
                    "sql": sql,
                    "args": arg_json
                }
            }, {
                "type": "close"
            }]
        });
        let resp = self
            .http
            .post(&self.pipeline_url)
            .bearer_auth(&self.token)
            .header("Content-Type", "application/json")
            .json(&body)
            .send()
            .map_err(|e| DbError::Message(format!("Could not reach sync server: {e}")))?;
        let status = resp.status();
        let text = resp
            .text()
            .map_err(|e| DbError::Message(e.to_string()))?;
        if !status.is_success() {
            return Err(DbError::Message(format!(
                "Sync server error ({status}): {}",
                text.chars().take(240).collect::<String>()
            )));
        }
        let parsed: Value = serde_json::from_str(&text)
            .map_err(|e| DbError::Message(format!("Bad sync response: {e}")))?;
        if let Some(results) = parsed.get("results").and_then(|r| r.as_array()) {
            if let Some(first) = results.first() {
                if first.get("type").and_then(|t| t.as_str()) == Some("error") {
                    let msg = first
                        .pointer("/error/message")
                        .and_then(|m| m.as_str())
                        .unwrap_or("sync query failed");
                    return Err(DbError::Message(msg.into()));
                }
                if expect_rows {
                    let rows = first
                        .pointer("/response/result/rows")
                        .and_then(|r| r.as_array())
                        .cloned()
                        .unwrap_or_default();
                    return Ok(rows
                        .into_iter()
                        .map(|row| {
                            row.as_array()
                                .cloned()
                                .unwrap_or_default()
                        })
                        .collect());
                }
            }
        }
        Ok(vec![])
    }
}

fn pipeline_url(url: &str) -> String {
    let u = url.trim().trim_end_matches('/');
    if let Some(rest) = u.strip_prefix("libsql://") {
        format!("https://{rest}/v2/pipeline")
    } else if u.ends_with("/v2/pipeline") {
        u.to_string()
    } else if u.starts_with("https://") || u.starts_with("http://") {
        format!("{u}/v2/pipeline")
    } else {
        format!("https://{u}/v2/pipeline")
    }
}

fn cell_str(row: &[Value], idx: usize) -> String {
    row.get(idx)
        .map(hrana_value_to_string)
        .unwrap_or_default()
}

fn cell_opt(row: &[Value], idx: usize) -> Option<String> {
    let s = cell_str(row, idx);
    if s.is_empty() {
        None
    } else {
        Some(s)
    }
}

fn cell_f64(row: &[Value], idx: usize) -> f64 {
    row.get(idx)
        .map(hrana_value_to_f64)
        .unwrap_or(0.0)
}

fn hrana_value_to_string(v: &Value) -> String {
    match v.get("type").and_then(|t| t.as_str()) {
        Some("null") | None if v.get("type").is_some() => String::new(),
        Some("text") | Some("blob") => v
            .get("value")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .to_string(),
        Some("integer") => v
            .get("value")
            .and_then(|x| x.as_str())
            .unwrap_or("0")
            .to_string(),
        Some("float") => v
            .get("value")
            .and_then(|x| x.as_f64())
            .map(|n| n.to_string())
            .unwrap_or_default(),
        _ => v
            .as_str()
            .unwrap_or("")
            .to_string(),
    }
}

fn hrana_value_to_f64(v: &Value) -> f64 {
    match v.get("type").and_then(|t| t.as_str()) {
        Some("float") => v.get("value").and_then(|x| x.as_f64()).unwrap_or(0.0),
        Some("integer") => v
            .get("value")
            .and_then(|x| x.as_str())
            .and_then(|s| s.parse().ok())
            .unwrap_or(0.0),
        Some("text") => v
            .get("value")
            .and_then(|x| x.as_str())
            .and_then(|s| s.parse().ok())
            .unwrap_or(0.0),
        _ => 0.0,
    }
}
