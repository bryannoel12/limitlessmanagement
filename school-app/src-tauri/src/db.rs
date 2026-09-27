use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use chrono::{DateTime, Utc};
use limitless_core::{license_status, verify_license, LicensePayload, LicenseStatus, Student};
use rusqlite::{params, Connection, DatabaseName};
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

impl From<std::io::Error> for DbError {
    fn from(value: std::io::Error) -> Self {
        Self::Message(value.to_string())
    }
}

pub struct SchoolDb {
    pub(crate) conn: Mutex<Connection>,
    data_dir: PathBuf,
}

impl SchoolDb {
    pub fn open(data_dir: &Path) -> Result<Self, DbError> {
        fs::create_dir_all(data_dir)?;
        let db_path = data_dir.join("school.db");
        let conn = Connection::open(&db_path)?;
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
            data_dir: data_dir.to_path_buf(),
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

    pub fn license_code(&self) -> Result<Option<String>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let result: Result<String, _> = conn.query_row(
            "SELECT license_code FROM license WHERE id = 1",
            [],
            |row| row.get(0),
        );
        match result {
            Ok(code) => Ok(Some(code)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(e.into()),
        }
    }

    pub fn export_license_file(&self) -> Result<String, DbError> {
        let code = self
            .license_code()?
            .ok_or_else(|| DbError::Message("No license on this computer yet.".into()))?;
        let school = self
            .get_license()?
            .map(|p| p.school_name)
            .unwrap_or_else(|| "school".into());
        let safe: String = school
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
            .collect();
        let dest = self.export_dir("License").join(format!("{safe}.lm1"));
        fs::write(&dest, format!("{code}\n"))?;
        Ok(dest.to_string_lossy().into_owned())
    }

    fn export_dir(&self, folder: &str) -> PathBuf {
        let dir = dirs::document_dir()
            .or_else(dirs::home_dir)
            .unwrap_or_else(|| self.data_dir.clone())
            .join("Limitless Management")
            .join(folder);
        let _ = fs::create_dir_all(&dir);
        dir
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
            "SELECT id, admission_number, first_name, last_name, gender, date_of_birth, class_level, guardian_name, guardian_phone, enrolled_at, COALESCE(status, 'enrolled')
             FROM students WHERE COALESCE(status, 'enrolled') = 'enrolled' ORDER BY last_name, first_name",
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
                status: row.get(10)?,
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
            status: "enrolled".to_string(),
        };

        let enrolled = student.enrolled_at.to_rfc3339();
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO students (id, admission_number, first_name, last_name, gender, date_of_birth, class_level, guardian_name, guardian_phone, enrolled_at, status, updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,'enrolled',?11)",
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
                enrolled,
                enrolled,
            ],
        )?;
        Ok(student)
    }

    pub fn update_student(
        &self,
        id: Uuid,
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
                "Subscription expired or not activated. Renew to edit records.".into(),
            ));
        }
        let now = Utc::now().to_rfc3339();
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "UPDATE students SET admission_number=?1, first_name=?2, last_name=?3, gender=?4, date_of_birth=?5, class_level=?6, guardian_name=?7, guardian_phone=?8, updated_at=?9 WHERE id=?10",
            params![
                admission_number,
                first_name,
                last_name,
                gender,
                date_of_birth,
                class_level,
                guardian_name,
                guardian_phone,
                now,
                id.to_string(),
            ],
        )?;
        drop(conn);
        self.list_students()?
            .into_iter()
            .find(|s| s.id == id)
            .ok_or_else(|| DbError::Message("student not found".into()))
    }

    pub fn transfer_student(&self, id: Uuid, to_class: &str) -> Result<(), DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to transfer students.".into(),
            ));
        }
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let n = conn.execute(
            "UPDATE students SET class_level = ?1 WHERE id = ?2",
            params![to_class, id.to_string()],
        )?;
        if n == 0 {
            return Err(DbError::Message("student not found".into()));
        }
        Ok(())
    }

    fn backups_dir(&self) -> PathBuf {
        self.export_dir("Backups")
    }

    pub fn create_backup(&self) -> Result<String, DbError> {
        let dir = self.backups_dir();
        fs::create_dir_all(&dir)?;
        let stamp = Utc::now().format("%Y%m%d-%H%M%S");
        let dest = dir.join(format!("school-{stamp}.db"));
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.backup(DatabaseName::Main, &dest, None)?;
        Ok(dest.to_string_lossy().into_owned())
    }

    pub fn restore_backup(&self, path: &str) -> Result<(), DbError> {
        let src = Path::new(path);
        if !src.exists() {
            return Err(DbError::Message("Backup file not found.".into()));
        }
        let mut conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.restore(DatabaseName::Main, src, None::<fn(rusqlite::backup::Progress)>)?;
        Ok(())
    }

    pub fn list_backups(&self) -> Result<Vec<String>, DbError> {
        let dir = self.backups_dir();
        if !dir.exists() {
            return Ok(Vec::new());
        }
        let mut files: Vec<String> = fs::read_dir(&dir)?
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .filter(|p| p.extension().and_then(|x| x.to_str()) == Some("db"))
            .map(|p| p.to_string_lossy().into_owned())
            .collect();
        files.sort();
        files.reverse();
        Ok(files)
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
