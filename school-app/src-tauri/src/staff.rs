use chrono::{Duration, NaiveDate, Utc};
use limitless_core::{
    AttendanceRecord, AttendanceRow, ClassRegister, StaffMember, Student, TimetableSlot,
};
use rusqlite::params;
use uuid::Uuid;

use crate::db::{parse_dt, DbError, SchoolDb};

impl SchoolDb {
    pub fn migrate_staff(&self) -> Result<(), DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS staff (
                id TEXT PRIMARY KEY NOT NULL,
                staff_number TEXT NOT NULL UNIQUE,
                first_name TEXT NOT NULL,
                last_name TEXT NOT NULL,
                gender TEXT NOT NULL,
                phone TEXT,
                role TEXT NOT NULL,
                class_level TEXT,
                hired_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS timetable_slots (
                id TEXT PRIMARY KEY NOT NULL,
                class_level TEXT NOT NULL,
                academic_year TEXT NOT NULL,
                day_of_week INTEGER NOT NULL,
                period INTEGER NOT NULL,
                subject_name TEXT NOT NULL,
                staff_id TEXT,
                UNIQUE(class_level, academic_year, day_of_week, period)
            );

            CREATE TABLE IF NOT EXISTS attendance (
                id TEXT PRIMARY KEY NOT NULL,
                student_id TEXT NOT NULL,
                class_level TEXT NOT NULL,
                attendance_date TEXT NOT NULL,
                status TEXT NOT NULL,
                UNIQUE(student_id, attendance_date)
            );
            ",
        )?;
        Ok(())
    }

    pub fn list_staff(&self) -> Result<Vec<StaffMember>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT id, staff_number, first_name, last_name, gender, phone, role, class_level, hired_at
             FROM staff ORDER BY last_name, first_name",
        )?;
        let rows = stmt.query_map([], map_staff)?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn add_staff(
        &self,
        staff_number: &str,
        first_name: &str,
        last_name: &str,
        gender: &str,
        phone: Option<&str>,
        role: &str,
        class_level: Option<&str>,
    ) -> Result<StaffMember, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to add records.".into(),
            ));
        }

        let staff = StaffMember {
            id: Uuid::new_v4(),
            staff_number: staff_number.to_string(),
            first_name: first_name.to_string(),
            last_name: last_name.to_string(),
            gender: gender.to_string(),
            phone: phone.map(str::to_string),
            role: role.to_string(),
            class_level: class_level.map(str::to_string),
            hired_at: Utc::now(),
        };

        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO staff (id, staff_number, first_name, last_name, gender, phone, role, class_level, hired_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
            params![
                staff.id.to_string(),
                staff.staff_number,
                staff.first_name,
                staff.last_name,
                staff.gender,
                staff.phone,
                staff.role,
                staff.class_level,
                staff.hired_at.to_rfc3339(),
            ],
        )?;
        Ok(staff)
    }

    pub fn update_staff(
        &self,
        id: Uuid,
        staff_number: &str,
        first_name: &str,
        last_name: &str,
        gender: &str,
        phone: Option<&str>,
        role: &str,
        class_level: Option<&str>,
    ) -> Result<StaffMember, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to edit records.".into(),
            ));
        }
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "UPDATE staff SET staff_number=?1, first_name=?2, last_name=?3, gender=?4, phone=?5, role=?6, class_level=?7 WHERE id=?8",
            params![
                staff_number,
                first_name,
                last_name,
                gender,
                phone,
                role,
                class_level,
                id.to_string(),
            ],
        )?;
        drop(conn);
        self.list_staff()?
            .into_iter()
            .find(|s| s.id == id)
            .ok_or_else(|| DbError::Message("staff not found".into()))
    }

    pub fn list_timetable(
        &self,
        class_level: &str,
        academic_year: &str,
    ) -> Result<Vec<TimetableSlot>, DbError> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT t.id, t.class_level, t.academic_year, t.day_of_week, t.period, t.subject_name,
                    t.staff_id, s.first_name, s.last_name
             FROM timetable_slots t
             LEFT JOIN staff s ON s.id = t.staff_id
             WHERE t.class_level = ?1 AND t.academic_year = ?2
             ORDER BY t.day_of_week, t.period",
        )?;
        let rows = stmt.query_map(params![class_level, academic_year], |row| {
            let staff_id: Option<String> = row.get(6)?;
            let first: Option<String> = row.get(7)?;
            let last: Option<String> = row.get(8)?;
            let staff_name = match (first, last) {
                (Some(f), Some(l)) => Some(format!("{f} {l}")),
                _ => None,
            };
            Ok(TimetableSlot {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                class_level: row.get(1)?,
                academic_year: row.get(2)?,
                day_of_week: row.get(3)?,
                period: row.get(4)?,
                subject_name: row.get(5)?,
                staff_id: staff_id.and_then(|id| Uuid::parse_str(&id).ok()),
                staff_name,
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn save_timetable_slot(
        &self,
        class_level: &str,
        academic_year: &str,
        day_of_week: i32,
        period: i32,
        subject_name: &str,
        staff_id: Option<&str>,
    ) -> Result<TimetableSlot, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to edit the timetable.".into(),
            ));
        }

        let id = Uuid::new_v4();
        let staff_uuid = staff_id
            .filter(|s| !s.is_empty())
            .and_then(|s| Uuid::parse_str(s).ok());

        {
            let conn = self
                .conn
                .lock()
                .map_err(|_| DbError::Message("lock poisoned".into()))?;
            conn.execute(
                "INSERT INTO timetable_slots (id, class_level, academic_year, day_of_week, period, subject_name, staff_id)
                 VALUES (?1,?2,?3,?4,?5,?6,?7)
                 ON CONFLICT(class_level, academic_year, day_of_week, period) DO UPDATE SET
                   subject_name = excluded.subject_name,
                   staff_id = excluded.staff_id",
                params![
                    id.to_string(),
                    class_level,
                    academic_year,
                    day_of_week,
                    period,
                    subject_name,
                    staff_uuid.map(|u| u.to_string()),
                ],
            )?;
        }

        self.list_timetable(class_level, academic_year)?
            .into_iter()
            .find(|s| s.day_of_week == day_of_week && s.period == period)
            .ok_or_else(|| DbError::Message("failed to save timetable slot".into()))
    }

    pub fn clear_timetable_slot(
        &self,
        class_level: &str,
        academic_year: &str,
        day_of_week: i32,
        period: i32,
    ) -> Result<(), DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to edit the timetable.".into(),
            ));
        }
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "DELETE FROM timetable_slots WHERE class_level = ?1 AND academic_year = ?2 AND day_of_week = ?3 AND period = ?4",
            params![class_level, academic_year, day_of_week, period],
        )?;
        Ok(())
    }

    pub fn students_in_class(&self, class_level: &str) -> Result<Vec<Student>, DbError> {
        Ok(self
            .list_students()?
            .into_iter()
            .filter(|s| s.class_level == class_level)
            .collect())
    }

    pub fn save_attendance(
        &self,
        student_id: Uuid,
        class_level: &str,
        attendance_date: &str,
        status: &str,
    ) -> Result<AttendanceRecord, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to mark attendance.".into(),
            ));
        }

        let record = AttendanceRecord {
            id: Uuid::new_v4(),
            student_id,
            class_level: class_level.to_string(),
            attendance_date: attendance_date.to_string(),
            status: status.to_string(),
        };

        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO attendance (id, student_id, class_level, attendance_date, status)
             VALUES (?1,?2,?3,?4,?5)
             ON CONFLICT(student_id, attendance_date) DO UPDATE SET
               status = excluded.status,
               class_level = excluded.class_level",
            params![
                record.id.to_string(),
                record.student_id.to_string(),
                record.class_level,
                record.attendance_date,
                record.status,
            ],
        )?;
        Ok(record)
    }

    pub fn week_attendance(
        &self,
        class_level: &str,
        week_start: &str,
    ) -> Result<Vec<AttendanceRow>, DbError> {
        let monday = NaiveDate::parse_from_str(week_start, "%Y-%m-%d")
            .map_err(|e| DbError::Message(e.to_string()))?;
        let dates: Vec<String> = (0..5)
            .map(|i| (monday + Duration::days(i)).format("%Y-%m-%d").to_string())
            .collect();

        let students = self.students_in_class(class_level)?;
        let conn = self
            .conn
            .lock()
            .map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT student_id, attendance_date, status FROM attendance
             WHERE class_level = ?1 AND attendance_date >= ?2 AND attendance_date <= ?3",
        )?;
        let rows = stmt.query_map(
            params![class_level, dates[0].clone(), dates[4].clone()],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                ))
            },
        )?;

        let mut map: std::collections::HashMap<(String, String), String> =
            std::collections::HashMap::new();
        for row in rows.flatten() {
            map.insert((row.0, row.1), row.2);
        }

        let mut result = Vec::new();
        for student in students {
            let statuses: Vec<Option<String>> = dates
                .iter()
                .map(|d| map.get(&(student.id.to_string(), d.clone())).cloned())
                .collect();
            let present_count = statuses
                .iter()
                .filter(|s| matches!(s.as_deref(), Some("present") | Some("late")))
                .count() as u32;
            let absent_count = statuses
                .iter()
                .filter(|s| matches!(s.as_deref(), Some("absent")))
                .count() as u32;
            result.push(AttendanceRow {
                student_id: student.id,
                admission_number: student.admission_number,
                student_name: format!("{} {}", student.first_name, student.last_name),
                gender: student.gender,
                monday: statuses[0].clone(),
                tuesday: statuses[1].clone(),
                wednesday: statuses[2].clone(),
                thursday: statuses[3].clone(),
                friday: statuses[4].clone(),
                present_count,
                absent_count,
            });
        }
        Ok(result)
    }

    pub fn class_register(
        &self,
        class_level: &str,
        academic_year: &str,
    ) -> Result<ClassRegister, DbError> {
        let students = self.students_in_class(class_level)?;
        let males = students.iter().filter(|s| s.gender.eq_ignore_ascii_case("male")).count() as u32;
        let females = students
            .iter()
            .filter(|s| s.gender.eq_ignore_ascii_case("female"))
            .count() as u32;
        Ok(ClassRegister {
            class_level: class_level.to_string(),
            academic_year: academic_year.to_string(),
            total: students.len() as u32,
            males,
            females,
            students,
        })
    }
}

fn map_staff(row: &rusqlite::Row<'_>) -> rusqlite::Result<StaffMember> {
    Ok(StaffMember {
        id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
        staff_number: row.get(1)?,
        first_name: row.get(2)?,
        last_name: row.get(3)?,
        gender: row.get(4)?,
        phone: row.get(5)?,
        role: row.get(6)?,
        class_level: row.get(7)?,
        hired_at: parse_dt(&row.get::<_, String>(8)?),
    })
}
