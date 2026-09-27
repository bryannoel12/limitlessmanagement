use chrono::Utc;
use hex::encode;
use limitless_core::{
    hash_secret, is_argon_hash, next_class_level, validate_pin, verify_secret, AppUser, PromotionRecord,
    RecoveryPayload,
};
use rusqlite::params;
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::db::{parse_dt, DbError, SchoolDb};

impl SchoolDb {
    pub fn migrate_users(&self) -> Result<(), DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let _ = conn.execute(
            "ALTER TABLE students ADD COLUMN status TEXT NOT NULL DEFAULT 'enrolled'",
            [],
        );
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY NOT NULL,
                username TEXT NOT NULL UNIQUE,
                pin_hash TEXT NOT NULL,
                display_name TEXT NOT NULL,
                role TEXT NOT NULL,
                class_level TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS promotions (
                id TEXT PRIMARY KEY NOT NULL,
                student_id TEXT NOT NULL,
                from_class TEXT NOT NULL,
                to_class TEXT NOT NULL,
                academic_year TEXT NOT NULL,
                promoted_at TEXT NOT NULL
            );
            ",
        )?;
        Ok(())
    }

    pub fn user_count(&self) -> Result<u32, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let n: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
        Ok(n as u32)
    }

    pub fn list_users(&self) -> Result<Vec<AppUser>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT id, username, display_name, role, class_level FROM users ORDER BY display_name",
        )?;
        let rows = stmt.query_map([], map_user)?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn create_user(
        &self,
        username: &str,
        pin: &str,
        display_name: &str,
        role: &str,
        class_level: Option<&str>,
    ) -> Result<AppUser, DbError> {
        validate_pin(pin).map_err(|e| DbError::Message(e.to_string()))?;
        let username = username.trim().to_lowercase();
        if username.is_empty() {
            return Err(DbError::Message("Username is required.".into()));
        }
        let user = AppUser {
            id: Uuid::new_v4(),
            username: username.clone(),
            display_name: display_name.trim().to_string(),
            role: role.to_string(),
            class_level: class_level
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string),
        };
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO users (id, username, pin_hash, display_name, role, class_level, created_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7)",
            params![
                user.id.to_string(),
                user.username,
                hash_secret(pin).map_err(|e| DbError::Message(e.to_string()))?,
                user.display_name,
                user.role,
                user.class_level,
                Utc::now().to_rfc3339(),
            ],
        )?;
        Ok(user)
    }

    pub fn login(&self, username: &str, pin: &str) -> Result<AppUser, DbError> {
        let username = username.trim().to_lowercase();
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let row = conn.query_row(
            "SELECT id, username, display_name, role, class_level, pin_hash FROM users WHERE username = ?1",
            params![username],
            |r| {
                Ok((
                    map_user(r)?,
                    r.get::<_, String>(5)?,
                ))
            },
        );
        match row {
            Ok((user, pin_hash)) => {
                let ok = if is_argon_hash(&pin_hash) {
                    verify_secret(pin, &pin_hash)
                } else {
                    pin_hash == legacy_hash_pin(&username, pin)
                };
                if !ok {
                    return Err(DbError::Message("Wrong username or PIN.".into()));
                }
                drop(conn);
                if !is_argon_hash(&pin_hash) {
                    if let Ok(upgraded) = hash_secret(pin) {
                        let _ = self.upgrade_pin_hash(user.id, &upgraded);
                    }
                }
                Ok(user)
            }
            Err(rusqlite::Error::QueryReturnedNoRows) => {
                Err(DbError::Message("Wrong username or PIN.".into()))
            }
            Err(e) => Err(e.into()),
        }
    }

    fn upgrade_pin_hash(&self, user_id: uuid::Uuid, hash: &str) -> Result<(), DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "UPDATE users SET pin_hash = ?1 WHERE id = ?2",
            params![hash, user_id.to_string()],
        )?;
        Ok(())
    }

    pub fn change_pin(&self, user_id: Uuid, old_pin: &str, new_pin: &str) -> Result<(), DbError> {
        validate_pin(new_pin).map_err(|e| DbError::Message(e.to_string()))?;
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let (username, pin_hash): (String, String) = conn.query_row(
            "SELECT username, pin_hash FROM users WHERE id = ?1",
            params![user_id.to_string()],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;
        let ok = if is_argon_hash(&pin_hash) {
            verify_secret(old_pin, &pin_hash)
        } else {
            pin_hash == legacy_hash_pin(&username, old_pin)
        };
        if !ok {
            return Err(DbError::Message("Current PIN is incorrect.".into()));
        }
        let next = hash_secret(new_pin).map_err(|e| DbError::Message(e.to_string()))?;
        conn.execute(
            "UPDATE users SET pin_hash = ?1 WHERE id = ?2",
            params![next, user_id.to_string()],
        )?;
        Ok(())
    }

    pub fn reset_user_pin(&self, user_id: Uuid, actor_id: Uuid, new_pin: &str) -> Result<(), DbError> {
        if user_id == actor_id {
            return Err(DbError::Message("Use Change PIN for your own login.".into()));
        }
        validate_pin(new_pin).map_err(|e| DbError::Message(e.to_string()))?;
        let next = hash_secret(new_pin).map_err(|e| DbError::Message(e.to_string()))?;
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let n = conn.execute(
            "UPDATE users SET pin_hash = ?1 WHERE id = ?2",
            params![next, user_id.to_string()],
        )?;
        if n == 0 {
            return Err(DbError::Message("User not found.".into()));
        }
        Ok(())
    }

    pub fn delete_user(&self, user_id: Uuid, actor_id: Uuid) -> Result<(), DbError> {
        if user_id == actor_id {
            return Err(DbError::Message("You cannot delete your own login.".into()));
        }
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let role: String = conn.query_row(
            "SELECT role FROM users WHERE id = ?1",
            params![user_id.to_string()],
            |row| row.get(0),
        )?;
        if role == "headteacher" {
            let heads: i64 = conn.query_row(
                "SELECT COUNT(*) FROM users WHERE role = 'headteacher'",
                [],
                |row| row.get(0),
            )?;
            if heads <= 1 {
                return Err(DbError::Message("Keep at least one headteacher account.".into()));
            }
        }
        let n = conn.execute("DELETE FROM users WHERE id = ?1", params![user_id.to_string()])?;
        if n == 0 {
            return Err(DbError::Message("User not found.".into()));
        }
        Ok(())
    }

    pub fn promote_class(
        &self,
        from_class: &str,
        academic_year: &str,
        student_ids: &[Uuid],
    ) -> Result<Vec<PromotionRecord>, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to promote students.".into(),
            ));
        }
        let to_class = next_class_level(from_class)
            .map(|s| s.to_string())
            .unwrap_or_else(|| "Graduated".to_string());
        let graduated = to_class == "Graduated";
        let students = self.students_in_class(from_class)?;
        let mut records = Vec::new();

        for student in students {
            if !student_ids.contains(&student.id) {
                continue;
            }
            {
                let conn = self
                    .conn
                    .lock()
                    .map_err(|_| DbError::Message("lock poisoned".into()))?;
                if graduated {
                    conn.execute(
                        "UPDATE students SET class_level = 'Graduated', status = 'graduated' WHERE id = ?1",
                        params![student.id.to_string()],
                    )?;
                } else {
                    conn.execute(
                        "UPDATE students SET class_level = ?1 WHERE id = ?2",
                        params![to_class, student.id.to_string()],
                    )?;
                }
                let record = PromotionRecord {
                    id: Uuid::new_v4(),
                    student_id: student.id,
                    student_name: format!("{} {}", student.first_name, student.last_name),
                    from_class: from_class.to_string(),
                    to_class: to_class.clone(),
                    academic_year: academic_year.to_string(),
                    promoted_at: Utc::now(),
                };
                conn.execute(
                    "INSERT INTO promotions (id, student_id, from_class, to_class, academic_year, promoted_at)
                     VALUES (?1,?2,?3,?4,?5,?6)",
                    params![
                        record.id.to_string(),
                        record.student_id.to_string(),
                        record.from_class,
                        record.to_class,
                        record.academic_year,
                        record.promoted_at.to_rfc3339(),
                    ],
                )?;
                records.push(record);
            }
        }
        Ok(records)
    }

    pub fn list_promotions(&self, academic_year: &str) -> Result<Vec<PromotionRecord>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT p.id, p.student_id, s.first_name, s.last_name, p.from_class, p.to_class, p.academic_year, p.promoted_at
             FROM promotions p
             LEFT JOIN students s ON s.id = p.student_id
             WHERE p.academic_year = ?1
             ORDER BY p.promoted_at DESC",
        )?;
        let rows = stmt.query_map(params![academic_year], |row| {
            let first: Option<String> = row.get(2)?;
            let last: Option<String> = row.get(3)?;
            Ok(PromotionRecord {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                student_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                student_name: format!(
                    "{} {}",
                    first.unwrap_or_default(),
                    last.unwrap_or_default()
                )
                .trim()
                .to_string(),
                from_class: row.get(4)?,
                to_class: row.get(5)?,
                academic_year: row.get(6)?,
                promoted_at: parse_dt(&row.get::<_, String>(7)?),
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn recover_headteacher_access(
        &self,
        payload: &RecoveryPayload,
        username: &str,
        pin: &str,
        display_name: &str,
    ) -> Result<AppUser, DbError> {
        let license = self
            .get_license()?
            .ok_or_else(|| DbError::Message("Activate the school subscription before using a recovery code.".into()))?;

        if payload.school_id != license.school_id || payload.school_name != license.school_name {
            return Err(DbError::Message("This recovery code belongs to a different school.".into()));
        }

        if payload.purpose != "headteacher_recovery" {
            return Err(DbError::Message("This recovery code cannot create a headteacher login.".into()));
        }

        self.create_user(username, pin, display_name, "headteacher", None)
    }
}

fn map_user(row: &rusqlite::Row<'_>) -> rusqlite::Result<AppUser> {
    Ok(AppUser {
        id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
        username: row.get(1)?,
        display_name: row.get(2)?,
        role: row.get(3)?,
        class_level: row.get(4)?,
    })
}

fn legacy_hash_pin(username: &str, pin: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"limitless-management-pin-v1|");
    hasher.update(username.as_bytes());
    hasher.update(b"|");
    hasher.update(pin.as_bytes());
    encode(hasher.finalize())
}
