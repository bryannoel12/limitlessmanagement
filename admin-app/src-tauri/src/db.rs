use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use base64::{engine::general_purpose::STANDARD, Engine};
use chrono::{DateTime, Utc};
use limitless_core::{
    build_payload, IssuedLicense, KeyPair, PaymentMethod, PaymentRecord, SchoolRecord, SubscriptionPlan,
};
use rusqlite::{params, Connection};
use thiserror::Error;
use uuid::Uuid;

#[derive(Debug, Error)]
pub enum DbError {
    #[error("{0}")]
    Message(String),
}

impl From<rusqlite::Error> for DbError {
    fn from(value: rusqlite::Error) -> Self {
        Self::Message(value.to_string())
    }
}

pub struct AdminDb {
    conn: Mutex<Connection>,
    data_dir: PathBuf,
}

impl AdminDb {
    pub fn open(data_dir: &Path) -> Result<Self, DbError> {
        fs::create_dir_all(data_dir)?;
        let db_path = data_dir.join("admin.db");
        let conn = Connection::open(db_path)?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS schools (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                contact_name TEXT NOT NULL,
                phone TEXT NOT NULL,
                email TEXT,
                location TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS payments (
                id TEXT PRIMARY KEY NOT NULL,
                school_id TEXT NOT NULL REFERENCES schools(id),
                plan TEXT NOT NULL,
                academic_year TEXT NOT NULL,
                amount_ghs REAL NOT NULL,
                method TEXT NOT NULL,
                reference TEXT,
                notes TEXT,
                paid_at TEXT NOT NULL,
                license_code TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS licenses (
                id TEXT PRIMARY KEY NOT NULL,
                school_id TEXT NOT NULL REFERENCES schools(id),
                school_name TEXT NOT NULL,
                plan TEXT NOT NULL,
                academic_year TEXT NOT NULL,
                license_code TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                payment_id TEXT NOT NULL REFERENCES payments(id),
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY NOT NULL,
                value TEXT NOT NULL
            );
            ",
        )?;
        Ok(Self {
            conn: Mutex::new(conn),
            data_dir: data_dir.to_path_buf(),
        })
    }

    fn signing_key(&self) -> Result<KeyPair, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let bytes: Option<String> = conn.query_row(
            "SELECT value FROM settings WHERE key = 'signing_key'",
            [],
            |row| row.get(0),
        ).ok();

        if let Some(encoded) = bytes {
            let raw = STANDARD
                .decode(encoded)
                .map_err(|e| DbError::Message(e.to_string()))?;
            let arr: [u8; 32] = raw
                .try_into()
                .map_err(|_| DbError::Message("invalid signing key".into()))?;
            return KeyPair::from_signing_key_bytes(&arr)
                .map_err(|e| DbError::Message(e.to_string()));
        }

        drop(conn);

        if let Some(pair) = self.try_load_dev_key()? {
            self.persist_signing_key(&pair)?;
            return Ok(pair);
        }

        self.bootstrap_keys()
    }

    fn try_load_dev_key(&self) -> Result<Option<KeyPair>, DbError> {
        let dev_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../keys/private.key");
        if !dev_path.exists() {
            return Ok(None);
        }
        let bytes = fs::read(dev_path).map_err(|e| DbError::Message(e.to_string()))?;
        let arr: [u8; 32] = bytes
            .try_into()
            .map_err(|_| DbError::Message("dev private.key must be 32 bytes".into()))?;
        KeyPair::from_signing_key_bytes(&arr)
            .map(Some)
            .map_err(|e| DbError::Message(e.to_string()))
    }

    fn persist_signing_key(&self, pair: &KeyPair) -> Result<(), DbError> {
        let encoded = STANDARD.encode(pair.signing_key_bytes());
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('signing_key', ?1)",
            params![encoded],
        )?;
        Ok(())
    }

    fn bootstrap_keys(&self) -> Result<KeyPair, DbError> {
        let pair = KeyPair::generate();
        self.persist_signing_key(&pair)?;

        let keys_dir = self.data_dir.join("keys");
        fs::create_dir_all(&keys_dir)?;
        fs::write(keys_dir.join("public.key"), pair.verifying_key_bytes())?;
        fs::write(keys_dir.join("private.key"), pair.signing_key_bytes())?;

        Ok(pair)
    }

    pub fn export_public_key(&self) -> Result<String, DbError> {
        let keys_dir = self.data_dir.join("keys");
        let path = keys_dir.join("public.key");
        if !path.exists() {
            let _ = self.signing_key()?;
        }
        let bytes = fs::read(&path).map_err(|e| DbError::Message(e.to_string()))?;
        Ok(STANDARD.encode(bytes))
    }

    pub fn list_schools(&self) -> Result<Vec<SchoolRecord>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT id, name, contact_name, phone, email, location, created_at FROM schools ORDER BY name",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(SchoolRecord {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                name: row.get(1)?,
                contact_name: row.get(2)?,
                phone: row.get(3)?,
                email: row.get(4)?,
                location: row.get(5)?,
                created_at: parse_dt(&row.get::<_, String>(6)?),
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn create_school(
        &self,
        name: &str,
        contact_name: &str,
        phone: &str,
        email: Option<&str>,
        location: Option<&str>,
    ) -> Result<SchoolRecord, DbError> {
        let school = SchoolRecord {
            id: Uuid::new_v4(),
            name: name.to_string(),
            contact_name: contact_name.to_string(),
            phone: phone.to_string(),
            email: email.map(str::to_string),
            location: location.map(str::to_string),
            created_at: Utc::now(),
        };
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO schools (id, name, contact_name, phone, email, location, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7)",
            params![
                school.id.to_string(),
                school.name,
                school.contact_name,
                school.phone,
                school.email,
                school.location,
                school.created_at.to_rfc3339(),
            ],
        )?;
        Ok(school)
    }

    pub fn record_payment(
        &self,
        school_id: Uuid,
        plan: SubscriptionPlan,
        academic_year: &str,
        amount_ghs: f64,
        method: PaymentMethod,
        reference: Option<&str>,
        notes: Option<&str>,
    ) -> Result<(PaymentRecord, IssuedLicense), DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let (school_name,): (String,) = conn.query_row(
            "SELECT name FROM schools WHERE id = ?1",
            params![school_id.to_string()],
            |row| Ok((row.get(0)?,)),
        ).map_err(|_| DbError::Message("school not found".into()))?;
        drop(conn);

        let keys = self.signing_key()?;
        let payload = build_payload(school_id, &school_name, plan, academic_year)
            .map_err(|e| DbError::Message(e.to_string()))?;
        let license_code = keys
            .sign_payload(&payload)
            .map_err(|e| DbError::Message(e.to_string()))?;

        let payment_id = Uuid::new_v4();
        let license_id = Uuid::new_v4();
        let now = Utc::now();

        let payment = PaymentRecord {
            id: payment_id,
            school_id,
            plan,
            academic_year: academic_year.to_string(),
            amount_ghs,
            method,
            reference: reference.map(str::to_string),
            notes: notes.map(str::to_string),
            paid_at: now,
            license_code: license_code.clone(),
        };

        let license = IssuedLicense {
            id: license_id,
            school_id,
            school_name: school_name.clone(),
            plan,
            academic_year: academic_year.to_string(),
            license_code,
            expires_at: payload.expires_at,
            payment_id,
            created_at: now,
        };

        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO payments (id, school_id, plan, academic_year, amount_ghs, method, reference, notes, paid_at, license_code) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            params![
                payment.id.to_string(),
                payment.school_id.to_string(),
                plan_to_str(plan),
                payment.academic_year,
                payment.amount_ghs,
                method_to_str(method),
                payment.reference,
                payment.notes,
                payment.paid_at.to_rfc3339(),
                payment.license_code,
            ],
        )?;
        conn.execute(
            "INSERT INTO licenses (id, school_id, school_name, plan, academic_year, license_code, expires_at, payment_id, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
            params![
                license.id.to_string(),
                license.school_id.to_string(),
                license.school_name,
                plan_to_str(plan),
                license.academic_year,
                license.license_code,
                license.expires_at.to_rfc3339(),
                license.payment_id.to_string(),
                license.created_at.to_rfc3339(),
            ],
        )?;

        Ok((payment, license))
    }

    pub fn list_payments(&self) -> Result<Vec<PaymentRecord>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT id, school_id, plan, academic_year, amount_ghs, method, reference, notes, paid_at, license_code FROM payments ORDER BY paid_at DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(PaymentRecord {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                school_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                plan: str_to_plan(&row.get::<_, String>(2)?),
                academic_year: row.get(3)?,
                amount_ghs: row.get(4)?,
                method: str_to_method(&row.get::<_, String>(5)?),
                reference: row.get(6)?,
                notes: row.get(7)?,
                paid_at: parse_dt(&row.get::<_, String>(8)?),
                license_code: row.get(9)?,
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn list_licenses(&self) -> Result<Vec<IssuedLicense>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT id, school_id, school_name, plan, academic_year, license_code, expires_at, payment_id, created_at FROM licenses ORDER BY created_at DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(IssuedLicense {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                school_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                school_name: row.get(2)?,
                plan: str_to_plan(&row.get::<_, String>(3)?),
                academic_year: row.get(4)?,
                license_code: row.get(5)?,
                expires_at: parse_dt(&row.get::<_, String>(6)?),
                payment_id: Uuid::parse_str(&row.get::<_, String>(7)?).unwrap(),
                created_at: parse_dt(&row.get::<_, String>(8)?),
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn dashboard_stats(&self) -> Result<DashboardStats, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let total_schools: i64 =
            conn.query_row("SELECT COUNT(*) FROM schools", [], |row| row.get(0))?;
        let total_payments: i64 =
            conn.query_row("SELECT COUNT(*) FROM payments", [], |row| row.get(0))?;
        let total_revenue: f64 = conn
            .query_row("SELECT COALESCE(SUM(amount_ghs), 0) FROM payments", [], |row| {
                row.get(0)
            })
            .unwrap_or(0.0);
        let active_licenses: i64 = conn.query_row(
            "SELECT COUNT(*) FROM licenses WHERE expires_at >= ?1",
            params![Utc::now().to_rfc3339()],
            |row| row.get(0),
        )?;
        Ok(DashboardStats {
            total_schools,
            total_payments,
            total_revenue,
            active_licenses,
        })
    }
}

#[derive(serde::Serialize)]
pub struct DashboardStats {
    pub total_schools: i64,
    pub total_payments: i64,
    pub total_revenue: f64,
    pub active_licenses: i64,
}

fn parse_dt(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s)
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now())
}

fn plan_to_str(plan: SubscriptionPlan) -> &'static str {
    match plan {
        SubscriptionPlan::Term1 => "term1",
        SubscriptionPlan::Term2 => "term2",
        SubscriptionPlan::Term3 => "term3",
        SubscriptionPlan::Yearly => "yearly",
    }
}

fn str_to_plan(s: &str) -> SubscriptionPlan {
    match s {
        "term2" => SubscriptionPlan::Term2,
        "term3" => SubscriptionPlan::Term3,
        "yearly" => SubscriptionPlan::Yearly,
        _ => SubscriptionPlan::Term1,
    }
}

fn method_to_str(method: PaymentMethod) -> &'static str {
    match method {
        PaymentMethod::MtnMomo => "mtn_momo",
        PaymentMethod::VodafoneCash => "vodafone_cash",
        PaymentMethod::AirteltigoMoney => "airteltigo_money",
        PaymentMethod::BankTransfer => "bank_transfer",
        PaymentMethod::Cash => "cash",
        PaymentMethod::Other => "other",
    }
}

fn str_to_method(s: &str) -> PaymentMethod {
    match s {
        "vodafone_cash" => PaymentMethod::VodafoneCash,
        "airteltigo_money" => PaymentMethod::AirteltigoMoney,
        "bank_transfer" => PaymentMethod::BankTransfer,
        "cash" => PaymentMethod::Cash,
        "other" => PaymentMethod::Other,
        _ => PaymentMethod::MtnMomo,
    }
}
