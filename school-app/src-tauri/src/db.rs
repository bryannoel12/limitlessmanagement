use std::fs;
use std::path::Path;
use std::sync::Mutex;

use chrono::{DateTime, Utc};
use limitless_core::{license_status, verify_license, LicensePayload, LicenseStatus, Student};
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

pub struct SchoolDb {
    conn: Mutex<Connection>,
}

impl SchoolDb {
    pub fn open(data_dir: &Path) -> Result<Self, DbError> {
        fs::create_dir_all(data_dir)?;
        let db_path = data_dir.join("school.db");
        let conn = Connection::open(db_path)?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS license (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                license_code TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                activated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS students (
                id TEXT PRIMARY KEY NOT NULL,
                admission_number TEXT NOT NULL UNIQUE,
                first_name TEXT NOT NULL,
                last_name TEXT NOT NULL,
                gender TEXT NOT NULL,
                date_of_birth TEXT,
                class_level TEXT NOT NULL,
                guardian_name TEXT,
                guardian_phone TEXT,
                enrolled_at TEXT NOT NULL
            );
            ",
        )?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn get_license(&self) -> Result<Option<LicensePayload>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let result: Result<(String, String), _> = conn.query_row(
            "SELECT license_code, payload_json FROM license WHERE id = 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        );
        match result {
            Ok((_, payload_json)) => {
                let payload: LicensePayload = serde_json::from_str(&payload_json)
                    .map_err(|e| DbError::Message(e.to_string()))?;
                Ok(Some(payload))
            }
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(e.into()),
        }
    }

    pub fn save_license(&self, code: &str, payload: &LicensePayload) -> Result<(), DbError> {
        let payload_json = serde_json::to_string(payload)
            .map_err(|e| DbError::Message(e.to_string()))?;
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT OR REPLACE INTO license (id, license_code, payload_json, activated_at) VALUES (1, ?1, ?2, ?3)",
            params![code, payload_json, Utc::now().to_rfc3339()],
        )?;
        Ok(())
    }

    pub fn license_status(&self) -> Result<Option<LicenseStatus>, DbError> {
        Ok(self.get_license()?.map(|p| license_status(&p)))
    }

    pub fn is_read_only(&self) -> Result<bool, DbError> {
        Ok(self
            .license_status()?
            .map(|s| s.read_only)
            .unwrap_or(true))
    }

    pub fn list_students(&self) -> Result<Vec<Student>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT id, admission_number, first_name, last_name, gender, date_of_birth, class_level, guardian_name, guardian_phone, enrolled_at FROM students ORDER BY last_name, first_name",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(Student {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                admission_number: row.get(1)?,
                first_name: row.get(2)?,
                last_name: row.get(3)?,
                gender: row.get(4)?,
                date_of_birth: row.get(5)?,
                class_level: row.get(6)?,
                guardian_name: row.get(7)?,
                guardian_phone: row.get(8)?,
                enrolled_at: parse_dt(&row.get::<_, String>(9)?),
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn add_student(
        &self,
        admission_number: &str,
        first_name: &str,
        last_name: &str,
        gender: &str,
        date_of_birth: Option<&str>,
        class_level: &str,
        guardian_name: Option<&str>,
        guardian_phone: Option<&str>,
    ) -> Result<Student, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to add records.".into(),
            ));
        }

        let student = Student {
            id: Uuid::new_v4(),
            admission_number: admission_number.to_string(),
            first_name: first_name.to_string(),
            last_name: last_name.to_string(),
            gender: gender.to_string(),
            date_of_birth: date_of_birth.map(str::to_string),
            class_level: class_level.to_string(),
            guardian_name: guardian_name.map(str::to_string),
            guardian_phone: guardian_phone.map(str::to_string),
            enrolled_at: Utc::now(),
        };

        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO students (id, admission_number, first_name, last_name, gender, date_of_birth, class_level, guardian_name, guardian_phone, enrolled_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            params![
                student.id.to_string(),
                student.admission_number,
                student.first_name,
                student.last_name,
                student.gender,
                student.date_of_birth,
                student.class_level,
                student.guardian_name,
                student.guardian_phone,
                student.enrolled_at.to_rfc3339(),
            ],
        )?;
        Ok(student)
    }
}

pub(crate) fn parse_dt(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s)
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now())
}

pub fn verify_and_parse(code: &str, public_key: &[u8; 32]) -> Result<LicensePayload, String> {
    verify_license(code, public_key).map_err(|e| e.to_string())
}
