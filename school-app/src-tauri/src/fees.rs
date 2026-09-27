use chrono::Utc;
use limitless_core::{
    current_academic_year, FeeItem, FeePayment, FeePaymentDetail, PaymentMethod, StudentFeeBalance,
};
use rusqlite::params;
use uuid::Uuid;

use crate::db::{parse_dt, DbError, SchoolDb};

impl SchoolDb {
    pub fn migrate_fees(&self) -> Result<(), DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS fee_items (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                amount_ghs REAL NOT NULL,
                academic_year TEXT NOT NULL,
                term TEXT NOT NULL,
                class_level TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS fee_payments (
                id TEXT PRIMARY KEY NOT NULL,
                receipt_number TEXT NOT NULL UNIQUE,
                student_id TEXT NOT NULL,
                fee_item_id TEXT NOT NULL,
                amount_ghs REAL NOT NULL,
                method TEXT NOT NULL,
                reference TEXT,
                notes TEXT,
                paid_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY NOT NULL,
                value TEXT NOT NULL
            );
            ",
        )?;
        Ok(())
    }

    fn next_receipt_number(&self) -> Result<String, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let year = Utc::now().format("%Y").to_string();
        let key = format!("receipt_counter_{year}");
        let current: i64 = conn
            .query_row(
                "SELECT value FROM settings WHERE key = ?1",
                params![key],
                |row| row.get::<_, String>(0),
            )
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(0);
        let next = current + 1;
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
            params![key, next.to_string()],
        )?;
        Ok(format!("RCP-{year}-{next:04}"))
    }

    pub fn list_fee_items(
        &self,
        academic_year: Option<&str>,
        term: Option<&str>,
    ) -> Result<Vec<FeeItem>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut sql = String::from(
            "SELECT id, name, amount_ghs, academic_year, term, class_level, created_at FROM fee_items WHERE 1=1",
        );
        let mut param_values: Vec<String> = Vec::new();
        if let Some(y) = academic_year {
            sql.push_str(" AND academic_year = ?");
            param_values.push(y.to_string());
        }
        if let Some(t) = term {
            sql.push_str(" AND term = ?");
            param_values.push(t.to_string());
        }
        sql.push_str(" ORDER BY name");

        let mut stmt = conn.prepare(&sql)?;
        let rows = match param_values.len() {
            0 => stmt.query_map([], map_fee_item)?,
            1 => stmt.query_map(params![param_values[0]], map_fee_item)?,
            _ => stmt.query_map(params![param_values[0], param_values[1]], map_fee_item)?,
        };
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn add_fee_item(
        &self,
        name: &str,
        amount_ghs: f64,
        academic_year: &str,
        term: &str,
        class_level: Option<&str>,
    ) -> Result<FeeItem, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to add records.".into(),
            ));
        }

        let created = Utc::now();
        let item = FeeItem {
            id: Uuid::new_v4(),
            name: name.to_string(),
            amount_ghs,
            academic_year: academic_year.to_string(),
            term: term.to_string(),
            class_level: class_level.map(str::to_string),
            created_at: created,
        };

        let stamp = created.to_rfc3339();
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO fee_items (id, name, amount_ghs, academic_year, term, class_level, created_at, updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
            params![
                item.id.to_string(),
                item.name,
                item.amount_ghs,
                item.academic_year,
                item.term,
                item.class_level,
                stamp,
                stamp,
            ],
        )?;
        Ok(item)
    }

    pub fn delete_fee_item(&self, id: Uuid) -> Result<(), DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to change fees.".into(),
            ));
        }
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let paid: i64 = conn.query_row(
            "SELECT COUNT(*) FROM fee_payments WHERE fee_item_id = ?1",
            params![id.to_string()],
            |row| row.get(0),
        )?;
        if paid > 0 {
            return Err(DbError::Message(
                "This fee already has receipts. Leave it in place so history stays accurate.".into(),
            ));
        }
        let n = conn.execute("DELETE FROM fee_items WHERE id = ?1", params![id.to_string()])?;
        if n == 0 {
            return Err(DbError::Message("Fee item not found.".into()));
        }
        Ok(())
    }

    pub fn record_fee_payment(
        &self,
        student_id: Uuid,
        fee_item_id: Uuid,
        amount_ghs: f64,
        method: PaymentMethod,
        reference: Option<&str>,
        notes: Option<&str>,
    ) -> Result<FeePayment, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to record payments.".into(),
            ));
        }

        let receipt_number = self.next_receipt_number()?;
        let paid_at = Utc::now();
        let payment = FeePayment {
            id: Uuid::new_v4(),
            receipt_number,
            student_id,
            fee_item_id,
            amount_ghs,
            method,
            reference: reference.map(str::to_string),
            notes: notes.map(str::to_string),
            paid_at,
        };

        let stamp = paid_at.to_rfc3339();
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO fee_payments (id, receipt_number, student_id, fee_item_id, amount_ghs, method, reference, notes, paid_at, updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            params![
                payment.id.to_string(),
                payment.receipt_number,
                payment.student_id.to_string(),
                payment.fee_item_id.to_string(),
                payment.amount_ghs,
                method_to_str(payment.method.clone()),
                payment.reference,
                payment.notes,
                stamp,
                stamp,
            ],
        )?;
        Ok(payment)
    }

    pub fn list_fee_payments(&self) -> Result<Vec<FeePaymentDetail>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT p.id, p.receipt_number, p.student_id, p.fee_item_id, p.amount_ghs, p.method, p.reference, p.notes, p.paid_at,
                    s.first_name, s.last_name, s.admission_number, f.name
             FROM fee_payments p
             JOIN students s ON s.id = p.student_id
             JOIN fee_items f ON f.id = p.fee_item_id
             ORDER BY p.paid_at DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(FeePaymentDetail {
                payment: FeePayment {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                    receipt_number: row.get(1)?,
                    student_id: Uuid::parse_str(&row.get::<_, String>(2)?).unwrap(),
                    fee_item_id: Uuid::parse_str(&row.get::<_, String>(3)?).unwrap(),
                    amount_ghs: row.get(4)?,
                    method: str_to_method(&row.get::<_, String>(5)?),
                    reference: row.get(6)?,
                    notes: row.get(7)?,
                    paid_at: parse_dt(&row.get::<_, String>(8)?),
                },
                student_name: format!("{} {}", row.get::<_, String>(9)?, row.get::<_, String>(10)?),
                admission_number: row.get(11)?,
                fee_name: row.get(12)?,
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn fee_balances(
        &self,
        academic_year: &str,
        term: &str,
    ) -> Result<Vec<StudentFeeBalance>, DbError> {
        let students = self.list_students()?;
        let fee_items = self.list_fee_items(Some(academic_year), Some(term))?;
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;

        let mut stmt = conn.prepare(
            "SELECT COALESCE(SUM(p.amount_ghs), 0)
             FROM fee_payments p
             JOIN fee_items f ON f.id = p.fee_item_id
             WHERE p.student_id = ?1 AND f.academic_year = ?2 AND f.term = ?3",
        )?;

        let mut balances = Vec::new();
        for student in students {
            let applicable: f64 = fee_items
                .iter()
                .filter(|f| {
                    f.class_level
                        .as_ref()
                        .map(|c| c == &student.class_level)
                        .unwrap_or(true)
                })
                .map(|f| f.amount_ghs)
                .sum();

            let total_paid: f64 = stmt.query_row(
                params![student.id.to_string(), academic_year, term],
                |row| row.get(0),
            )?;

            balances.push(StudentFeeBalance {
                student_id: student.id,
                admission_number: student.admission_number.clone(),
                student_name: format!("{} {}", student.first_name, student.last_name),
                class_level: student.class_level.clone(),
                total_due: applicable,
                total_paid,
                balance: applicable - total_paid,
            });
        }

        balances.sort_by(|a, b| b.balance.partial_cmp(&a.balance).unwrap_or(std::cmp::Ordering::Equal));
        Ok(balances)
    }

    pub fn default_academic_year(&self) -> String {
        self.get_license()
            .ok()
            .flatten()
            .map(|l| l.academic_year)
            .unwrap_or_else(current_academic_year)
    }

    pub fn get_setting(&self, key: &str) -> Result<Option<String>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let result = conn.query_row(
            "SELECT value FROM settings WHERE key = ?1",
            params![key],
            |row| row.get::<_, String>(0),
        );
        match result {
            Ok(v) => Ok(Some(v)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(e.into()),
        }
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
            params![key, value],
        )?;
        Ok(())
    }
}

fn map_fee_item(row: &rusqlite::Row<'_>) -> rusqlite::Result<FeeItem> {
    Ok(FeeItem {
        id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
        name: row.get(1)?,
        amount_ghs: row.get(2)?,
        academic_year: row.get(3)?,
        term: row.get(4)?,
        class_level: row.get(5)?,
        created_at: parse_dt(&row.get::<_, String>(6)?),
    })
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
